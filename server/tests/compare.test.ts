import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer, type RequestListener, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const script = fileURLToPath(new URL("../../scripts/compare-site.ts", import.meta.url));

// What our _headers say about every file, and then about some.
const HEADERS = `# A note
/*
  Content-Security-Policy: default-src 'self'; img-src 'self' data:
  Referrer-Policy: no-referrer

/*.svg
  Content-Type: image/svg+xml
`;
const RULES = {
  "Content-Security-Policy": "default-src 'self'; img-src 'self' data:",
  "Referrer-Policy": "no-referrer",
};

// A site with one page, and an address for whatever `answer` says.
async function build(t: TestContext) {
  const cwd = await mkdtemp(join(tmpdir(), "uhoh-compare-"));
  t.after(() => rm(cwd, { recursive: true }));
  await mkdir(join(cwd, "out/en"), { recursive: true });
  await writeFile(join(cwd, "out/en/report.html"), "report");
  await writeFile(join(cwd, "out/_headers"), HEADERS);
  return (...addresses: string[]) =>
    promisify(execFile)(process.execPath, [script, ...addresses], { cwd });
}
async function serve(t: TestContext, answer: RequestListener) {
  const server = createServer((request, response) => {
    for (const [name, value] of Object.entries(RULES)) response.setHeader(name, value);
    answer(request, response);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

test("the site must serve the right file directly, even without a language", async (t) => {
  // Every response has the right bytes. Only the status changes.
  let path = "/report";
  let status = 200;
  const address = await serve(t, (request, response) => {
    response.statusCode = request.url === path ? status : 200;
    if (response.statusCode === 302) response.setHeader("Location", "/elsewhere");
    response.end("report");
  });
  const run = await build(t);
  const compare = () => run(address, address);

  await compare();
  status = 302;
  await assert.rejects(compare, { code: 1, stderr: /without the language/ });
  path = "/";
  await assert.rejects(compare, { code: 1, stderr: /HTTP 302/ });
  path = "/en/report";
  status = 404;
  await assert.rejects(compare, { code: 1, stderr: /en\/report.html/ });
});

test("what tells the browser what a page may do must be there too, and nothing that sends it elsewhere", async (t) => {
  let alter: (response: ServerResponse) => void = () => {};
  const address = await serve(t, (request, response) => {
    alter(response);
    response.end("report");
  });
  const run = await build(t);

  await run(address, address);
  for (const [name, change] of [
    ["Content-Security-Policy", (response) => response.removeHeader("Content-Security-Policy")],
    ["Referrer-Policy", (response) => response.setHeader("Referrer-Policy", "unsafe-url")],
    ["Refresh", (response) => response.setHeader("Refresh", "0; url=https://example.com")],
  ] as [string, typeof alter][]) {
    alter = change;
    const stderr = new RegExp(`en/report.html: ${name}`);
    await assert.rejects(run(address, address), { code: 1, stderr });
  }
});

test("the address of the stickers must have the same files, and not lead straight to Cloudflare", async (t) => {
  let page = "report";
  let server = "someone in between";
  const site = await serve(t, (request, response) => {
    response.setHeader("Server", "cloudflare");
    response.end("report");
  });
  const stickers = await serve(t, (request, response) => {
    response.setHeader("Server", server);
    response.end(page);
  });
  const run = await build(t);
  const compare = () => run(site, stickers);

  const { stdout } = await compare();
  for (const address of [site, stickers]) assert.ok(stdout.includes(address));
  page = "another report";
  await assert.rejects(compare, { code: 1, stderr: new RegExp(`At ${stickers}, 2 of`) });
  page = "report";
  server = "cloudflare";
  await assert.rejects(compare, { code: 1, stderr: /straight to Cloudflare/ });
});

test("neither address may ask browsers to report errors, as that goes around bunny.net", async (t) => {
  const asked: (string | null)[] = [null, null];
  const addresses = await Promise.all(
    asked.map((_, index) =>
      serve(t, (request, response) => {
        if (asked[index]) response.setHeader(asked[index], "{}");
        response.end("report");
      }),
    ),
  );
  const run = await build(t);

  await run(...addresses);
  for (const [index, address] of addresses.entries())
    for (const header of ["NEL", "Report-To"]) {
      asked[index] = header;
      const stderr = new RegExp(`${address} asks browsers to report errors`);
      await assert.rejects(run(...addresses), { code: 1, stderr });
      asked[index] = null;
    }
});
