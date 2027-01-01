// What would be lost for good, or go unnoticed, if someone changed it in the files for Cloudflare.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const read = async (path: string) => {
  const text = await readFile(new URL(path, import.meta.url), "utf8");
  return text.replace(/#.*$/gm, "").replace(/[ \t]+/g, " ");
};

test("the database is in the EU, and is the one the server uses", async () => {
  const database = await read("database.tf");
  assert.match(database, /^ jurisdiction = "eu"$/m);
  const [, name] = database.match(/^ name = "(.+)"$/m)!;
  assert.ok((await read("../wrangler.jsonc")).includes(`"database_name": "${name}"`));
});

// Otherwise it could be published without one of them, and then nobody gets in.
test("nothing can be published without each of the server's secrets", async () => {
  const settings = await read("../wrangler.jsonc");
  const names = (list: string) =>
    settings.match(new RegExp(`"${list}": \\[(.*?)\\]`))![1].match(/\w+/g)!;
  const required = names("required");
  for (const name of names("SECRETS")) assert.ok(required.includes(name), name);
});

test("nothing takes the domain or the database away by mistake", async () => {
  for (const file of ["database.tf", "domain.tf"])
    assert.match(await read(file), /^ prevent_destroy = !var\.down$/m, file);
  const down = (await read("main.tf")).split('variable "down"')[1];
  assert.match(down, /^ default = false$/m);
});

test("Cloudflare never keeps what our emails say, and tells us when it won't send one", async () => {
  const email = await read("email.tf");
  assert.match(email, /^ preview_enabled = false$/m);
  assert.match(email, /^ drop_suppressed_recipients = false$/m);
});

test("the monitors search for what the server writes", async () => {
  const alerts = await read("alerts.tf");
  const [, event] = alerts.match(/attributes\['event'\] = '(\w+)'/)!;
  assert.ok((await read("../server/nightly.ts")).includes(`log.info("${event}")`));
  const windows = [...alerts.matchAll(/INTERVAL '(\d+)' (\w)\w+"\n window = "(\w+)"/g)];
  assert.equal(windows.length, 2);
  for (const [, length, unit, window] of windows)
    assert.equal(window, `${length}${unit.toLowerCase()}`);
  const [, worker] = alerts.match(/scriptName = '([\w-]+)'/)!;
  assert.ok((await read("../wrangler.jsonc")).includes(`"name": "${worker}"`));
});
