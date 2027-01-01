// The stickers on the walls lead to an address without a language. They have to work for as long as they hang there.
import assert from "node:assert/strict";
import { test } from "node:test";
import pages from "../pages.ts";

// Stands in for Cloudflare's files: answers with the address that it was asked for.
const files = ["/sv", "/en", "/sv/report", "/en/report", "/sv/404", "/en/404"];
const ASSETS = {
  fetch: async (request: Request | URL) => {
    const { pathname } = new URL((request as Request).url ?? request);
    return new Response(pathname, { status: files.includes(pathname) ? 200 : 404 });
  },
};

const show = async (path: string, languages: string) => {
  const headers = { "Accept-Language": languages };
  const answer = await pages.request(path, { headers }, { ASSETS });
  assert.match(answer.headers.get("Vary")!, /Accept-Language/);
  return `${answer.status} ${await answer.text()}`;
};

test("an address without a language shows the page in the visitor's own, right where they are", async () => {
  assert.equal(await show("/report", "sv-SE,sv;q=0.9,en;q=0.8"), "200 /sv/report");
  assert.equal(await show("/report", "nb,sv;q=0.7,en;q=0.5"), "200 /sv/report");
  assert.equal(await show("/report", "en-US,en;q=0.9,sv;q=0.8"), "200 /en/report");
  assert.equal(await show("/report", "pl"), "200 /en/report");
  assert.equal(await show("/", "sv"), "200 /sv");
});

test("an address that doesn't exist says so, in the language of the address", async () => {
  assert.equal(await show("/sv/nothing", "en"), "404 /sv/404");
  assert.equal(await show("/nothing/at/all", "sv"), "404 /sv/404");
});
