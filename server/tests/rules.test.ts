// docs/security.md says who may do what, what we save and when we get an email. This compares it with the server, the
// database and the log, so that it stays true: a new request or column needs a place there.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { termsDate } from "../../lib/company.ts";
import { keysFromPhrase, newPhrase } from "../../lib/phrase.ts";
import { contextOf, seal } from "../../lib/seal.ts";
import server from "../index.ts";
import { hash, newToken } from "../secrets.ts";
import {
  logged,
  sealedCustomer,
  send,
  server as running,
  sql,
  start,
  statusOf,
  worker,
} from "./helpers.ts";
import { newPasskey } from "./newPasskey.ts";

const text = readFileSync(new URL("../../docs/security.md", import.meta.url), "utf8");
const rows = [...text.matchAll(/^\| (.+) \|$/gm)].map(([, row]) => row.split(/ +\| /));
const requests = rows
  .map(([request, takes]) => ({ name: request.match(/^`([A-Z]+ \/\S*)`$/)?.[1], takes }))
  .filter(({ name }) => name) as { name: string; takes: string }[];
const levels = ["Sealed", "Locked", "Hashed", "Open"];
const columns = rows
  .filter(([, level]) => levels.includes(level))
  .flatMap(([, level, names]) => names.match(/\w+\.\w+/g)!.map((name) => ({ name, level })));

test("every request that the server takes is in security.md, and no others", () => {
  const taken = server.routes
    .filter(({ method, path }) => method !== "ALL" && path.startsWith("/api/"))
    .map(({ method, path }) => `${method} ${path.replace("/api", "")}`);
  assert.deepEqual(requests.map(({ name }) => name).sort(), [...new Set(taken)].sort());
});

// Cloudflare logs the path of each request, next to the address of whoever sent it.
test("only a manager's request has an ID in the path", () => {
  const withId = requests.filter(({ name }) => name.includes(":"));
  assert.ok(withId.length > 0);
  for (const { name } of withId) assert.match(name, / \/manager\//);
});

test("each request takes what security.md says: nothing, a login or a new login", async (t) => {
  const { organization, cookie, keys } = await start("eva@example.com");
  t.after(() => sql("DELETE FROM organizations WHERE id = ?", organization));
  const { publicKey } = await keysFromPhrase(newPhrase());
  const sealedKeyring = await seal(publicKey, { old: [] }, contextOf.keyring(organization));
  const seen = { version: null, publicKey: keys.publicKey };
  const state = await seal(keys.publicKey, {}, contextOf.state(organization, "one"));
  const data = {
    "PUT /manager/customer": { customer: await sealedCustomer },
    "PUT /manager/terms": { terms: termsDate },
    "PUT /manager/key": { publicKey, sealedKeyring, replaces: keys.publicKey },
    "POST /manager/passkeys": { passkey: newPasskey().made("") },
    "PUT /manager/reports/:id": { ...seen, state, note: null, fixed: false },
    "DELETE /manager/reports": {
      publicKey: keys.publicKey,
      reports: [{ version: null } as { id?: string }],
    },
  };
  await sql("UPDATE sessions SET expires = expires - ?", 31 * 60_000); // so none of them is new

  for (const { name, takes } of requests) {
    const [method, path] = name.split(" /");
    const { id } = path.includes("reports")
      ? await send({ organization, keys })
      : { id: path.includes("invites") ? hash(newToken()) : randomUUID() };
    if (name === "DELETE /manager/reports") data[name].reports[0].id = id;
    const ask = (cookie?: string) =>
      statusOf(path.replace(":id", id), {
        method,
        data: data[name as keyof typeof data],
        cookie,
        organization,
      });
    if (path.startsWith("manager/")) {
      assert.match(takes, /^A (new )?login(\.|$)/, name);
      assert.equal(await ask(), 401, name);
      assert.equal(await ask(`__Host-session=${newToken()}`), 401, name);
      const status = await ask(cookie);
      if (takes.startsWith("A new login")) assert.equal(status, 403, name);
      else assert.ok([200, 204].includes(status), `${name}: ${status}`);
    } else {
      assert.doesNotMatch(takes, /^A (new )?login/, name);
      if (takes === "Nothing") assert.equal(await ask(), 200, name);
    }
  }
});

test("every column in the database has a level in security.md, and is named after it", async () => {
  const saved = await sql(
    `SELECT saved.name || '.' || one.name AS name
     FROM sqlite_schema AS saved JOIN pragma_table_info(saved.name) AS one
     WHERE saved.type = 'table' AND saved.name NOT GLOB '_cf*'
     AND saved.name NOT IN ('d1_migrations', 'sqlite_sequence')`,
  );
  assert.deepEqual(columns.map(({ name }) => name).sort(), saved.map(({ name }) => name).sort());
  for (const { name, level } of columns) {
    const [, column] = name.split(".");
    const named = [/^sealed/, /^locked_/, /_hash$/, /./].findIndex((form) => form.test(column));
    assert.equal(level, levels[named], name);
  }
});

// Cloudflare searches the log for these two, and emails us. If one of them changes it finds nothing, and nobody notices
// that the emails have stopped.
test("a bad night gives an error and no nightly_done, and a good one the other way around", async (t) => {
  const { organization, keys } = await start("ida@example.com");
  t.after(() => sql("DELETE FROM organizations WHERE id = ?", organization));
  const { id } = await send({ organization, keys });
  const logOfNight = async (expiry: string | null) => {
    await sql("UPDATE reports SET locked_expiry = ? WHERE id = ?", expiry, id);
    running.clearLogs();
    await worker.scheduled({ cron: "17 4 * * *" });
    const hasError = logged().some(({ level }) => level === "error");
    return { hasError, isDone: logged("nightly_done").length === 1 };
  };
  assert.deepEqual(await logOfNight("unreadable"), { hasError: true, isDone: false });
  assert.deepEqual(await logOfNight(null), { hasError: false, isDone: true });
});
