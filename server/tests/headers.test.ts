// The headers that tell browsers what they may do with what we send. Cloudflare adds the ones in public/_headers to the
// files, and the server adds its own under /api. So this starts both, with public/ in place of the site that is built.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createTestHarness } from "wrangler";

const server = createTestHarness({
  workers: [
    {
      config: {
        name: "uhoh-headers",
        main: "server/index.ts",
        compatibility_date: "2026-12-01",
        compatibility_flags: ["nodejs_compat"],
        assets: { directory: "public", binding: "ASSETS", run_worker_first: ["/api/*"] },
      },
      vars: { SITE: "http://uhoh.test" }, // server.fetch() has no encryption, as on your own computer
    },
  ],
});
before(() => server.listen());
after(() => server.close());

// A refusal has to have them too, so /api is asked for something that takes a login.
const YEAR = 31_536_000;
for (const [path, status] of [
  ["/hero.svg", 200],
  ["/api/manager/account", 401],
  ["/api/nothing", 404],
] as const)
  test(`${path} has the headers that keep it safe`, async () => {
    const answer = await server.fetch(path);
    await answer.body?.cancel();
    assert.equal(answer.status, status);
    const header = (name: string) => answer.headers.get(name) ?? "";

    const [, seconds] = header("Strict-Transport-Security").match(
      /^max-age=(\d+); includeSubDomains$/,
    )!;
    assert.ok(Number(seconds) >= YEAR);
    const policy = header("Content-Security-Policy").split("; ");
    for (const rule of ["object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'"])
      assert.ok(policy.includes(rule), rule);
    assert.ok(policy.some((rule) => /^default-src '(self|none)'$/.test(rule)));
    assert.equal(header("X-Content-Type-Options"), "nosniff");
    assert.equal(header("Referrer-Policy"), "no-referrer");
  });

test("a drawing says which letters it is written with", async () => {
  const answer = await server.fetch("/hero.svg");
  await answer.body?.cancel();
  assert.equal(answer.headers.get("Content-Type"), "image/svg+xml; charset=utf-8");
});
