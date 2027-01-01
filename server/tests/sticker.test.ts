// Where the stickers lead decides who sees the internet address of the phone.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { site, stickerSite } from "../../lib/company.ts";
import { awayFromStickers, readSticker, stickerLink } from "../../lib/sticker.ts";

const sticker = {
  organization: "7K4M-92XF",
  publicKey: `B${"k".repeat(86)}`,
  noteSecret: "s".repeat(43),
};

test("real stickers lead to an address of their own, and those on your own computer to it", () => {
  for (const [origin, address] of [
    [site, stickerSite],
    ["http://localhost:3000", "http://localhost:3000"],
  ]) {
    const link = new URL(stickerLink(origin, sticker));
    assert.equal(link.origin + link.pathname, `${address}/report`);
    assert.deepEqual(readSticker(link.hash.slice(1)), sticker);
  }
});

test("phones never go straight to Cloudflare, which logs their addresses", () => {
  const settings = readFileSync(new URL("../../wrangler.jsonc", import.meta.url), "utf8");
  const taken = [...settings.matchAll(/"pattern": "([^"]+)"/g)].map(([, address]) => address);
  assert.deepEqual(taken, [new URL(site).host]);
  assert.notEqual(new URL(stickerSite).host, new URL(site).host);
});

test("whoever wants to log in moves from the stickers' address to the site", () => {
  const from = (address: string) => awayFromStickers(new URL(address));
  assert.equal(from(`${stickerSite}/en/signup`), `${site}/en/signup`);
  assert.equal(from(`${stickerSite}/manager#invite`), `${site}/manager#invite`);
  for (const address of [site, "http://localhost:3000"])
    assert.equal(from(`${address}/en/signup`), null);
});
