// What keeps whoever reports anonymous at bunny.net. If any of it goes, everything still works, so nobody would notice.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { test } from "node:test";
import { site, stickerSite } from "../lib/company.ts";

const files = await Promise.all(
  ["bunny.tf", "main.tf"].map((name) => readFile(new URL(name, import.meta.url), "utf8")),
);
const [bunny, main] = files.map((text) => text.replace(/#.*$/gm, "").replace(/[ \t]+/g, " "));

test("bunny.net keeps no log, and the phones only go through the EU", () => {
  for (const log of ["log_enabled", "log_forward_enabled", "log_storage_enabled"])
    assert.match(bunny, new RegExp(`^ ${log} = false$`, "m"), log);
  assert.match(bunny, /^ filters = \["eu"\]$/m);
  assert.doesNotMatch(bunny, /pullzone_shield/); // it has a log of its own
});

test("bunny.net takes out the address of the phone and its browser", () => {
  const rule = bunny.slice(bunny.indexOf('"hide_the_phone"'));
  const said = Object.fromEntries(
    [...rule.matchAll(/^ "([\w-]+)" = (.+)$/gm)].map(([, name, value]) => [
      name,
      JSON.parse(value),
    ]),
  );
  assert.deepEqual(said, {
    "User-Agent": "Uhoh",
    "X-Real-IP": null,
    "X-Forwarded-For": null,
    Referer: null,
    "Sec-CH-UA": null,
    "Sec-CH-UA-Mobile": null,
    "Sec-CH-UA-Platform": null,
  });
  assert.match(rule, /^ enabled = true$/m);
  assert.match(rule, /^ patterns = \["\*"\]$/m);
});

test("nobody saves what bunny.net still says about the phone", async () => {
  const config = await readFile(new URL("../wrangler.jsonc", import.meta.url), "utf8");
  assert.match(config, /"invocation_logs": false/); // that log would have all headers
  assert.match(config, /"traces": \{ "enabled": false \}/);
  const server = new URL("../server/", import.meta.url);
  const files = (await readdir(server)).filter((name) => name.endsWith(".ts"));
  for (const name of files)
    assert.doesNotMatch(await readFile(new URL(name, server), "utf8"), /CDN-/i, name);
});

test("the stickers lead to bunny.net, and not through Cloudflare first", () => {
  const [, domain] = main.match(/variable "domain" \{[^}]*default = "(.+)"/)!;
  const [, name] = bunny.match(/stickers = "(.+)\$\{var\.domain\}"/)!;
  assert.equal(site, `https://${domain}`);
  assert.equal(stickerSite, `https://${name}${domain}`);
  const record = bunny.slice(bunny.indexOf('"cloudflare_dns_record" "stickers"'));
  assert.match(record.slice(0, record.indexOf("\n}")), /^ proxied = false$/m);
});
