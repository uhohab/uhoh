import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import pkg from "../../package.json" with { type: "json" };

const script = fileURLToPath(new URL("../../scripts/check-version.ts", import.meta.url));

test("other files can't be published with a version that the site already has", async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), "uhoh-version-"));
  t.after(() => rm(cwd, { recursive: true }));
  const page = (version: string, text: string) => `<p>${text}<br/>v${version}</p>`;
  await mkdir(join(cwd, "out"));
  await writeFile(join(cwd, "out/en.html"), page(pkg.version, "new"));
  await writeFile(join(cwd, "out/_headers"), "/*\n  Referrer-Policy: no-referrer\n");

  let live: string | undefined;
  const server = createServer((request, response) => {
    response.statusCode = live ? 200 : 404;
    response.setHeader("Referrer-Policy", "no-referrer");
    response.end(live);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const close = () => {
    server.close();
    server.closeAllConnections();
  };
  t.after(close);
  const address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const check = () => promisify(execFile)(process.execPath, [script, address], { cwd });

  live = page(pkg.version, "old");
  await assert.rejects(check, { code: 1, stderr: /en\.html[^]*Not published/ });
  live = page(pkg.version, "new"); // only the server has changed, or nothing
  await check();
  live = page("0.0.1", "old");
  await check();
  live = undefined; // the first time
  await check();
  close();
  await check();
});

test("publishing checks the version after the build, and before anything goes out", () => {
  const steps = pkg.scripts.deploy.split(" && ");
  const at = steps.indexOf("node scripts/check-version.ts");
  assert.ok(steps.indexOf("npm run build") < at);
  assert.ok(at > 0 && at < steps.findIndex((step) => step.startsWith("wrangler")));
});
