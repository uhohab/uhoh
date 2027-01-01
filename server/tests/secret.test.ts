// Replaces the server's secret while the server runs. It has a server of its own, with two secrets: what was saved
// before was made with the old one.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { after, before, test } from "node:test";
import type { D1Database, D1Result } from "@cloudflare/workers-types";
import { createTestHarness, type WorkerHandle } from "wrangler";
import { termsDate } from "../../lib/company.ts";
import type { Account } from "../../manager/useAccount.ts";
import { lockContact, openContacts } from "../contacts.ts";
import type { Env, Secret } from "../env.ts";
import { deviceKeys, lock, lockContextOf, newToken, secretHash, unlock } from "../secrets.ts";
import { newPasskey } from "./newPasskey.ts";
import { sent, workersWith } from "./playMail.ts";

const OLD = { SECRET: newToken() } as Env;
const NEW = { SECRETS: ["SECRET_2"], SECRET_2: newToken() } as unknown as Env;
const BOTH: Required<Pick<Env, Secret | "SECRETS">> = {
  ...OLD,
  ...NEW,
  SECRETS: ["SECRET_2", "SECRET"],
};
const { SECRETS, ...secrets } = BOTH;

const server = createTestHarness({
  workers: workersWith({ vars: { SITE: "https://uhoh.test", SECRETS }, secrets }),
});
let worker: WorkerHandle<Env>;
let db: D1Database;

before(async () => {
  mkdirSync("out", { recursive: true });
  await server.listen();
  worker = server.getWorker<Env>();
  await worker.applyD1Migrations("DB");
  ({ DB: db } = await worker.getEnv());
});
after(() => server.close());

const sql = async (question: string, ...values: unknown[]) =>
  (
    await db
      .prepare(question)
      .bind(...values)
      .all<Record<string, string>>()
  ).results;
const call = (path: string, data: object | null, cookie = "") =>
  worker.fetch(`https://uhoh.test/api/${path}`, {
    method: data ? "POST" : "GET",
    headers: {
      "Sec-Fetch-Site": "same-origin",
      Cookie: cookie,
      ...(data && { "Content-Type": "application/json" }),
    },
    body: data && JSON.stringify(data),
  });
const night = async () => {
  server.clearLogs();
  await worker.scheduled({ cron: "17 4 * * *" });
  const lines = server.getLogs().filter(({ message }) => message.startsWith("{"));
  return lines.map(({ message }) => JSON.parse(message) as { event: string });
};

// A manager with a passkey, in an organization, as they were saved with the old secret.
const accepted = { version: "2026-12-29", date: "2026-12-29" };
async function save(email: string, organization: string) {
  const id = randomUUID();
  await sql(
    "INSERT INTO organizations (id, public_key, locked_terms) VALUES (?, ?, ?)",
    organization,
    `key of ${organization}`,
    await lock(OLD, accepted, lockContextOf.terms(organization)),
  );
  await sql(
    "INSERT INTO managers (id, organization, email_hash, locked_contact) VALUES (?, ?, ?, ?)",
    id,
    organization,
    secretHash(OLD, email),
    await lockContact(OLD, { email, language: "en" }, id),
  );
  const passkey = newPasskey();
  await sql(
    "INSERT INTO passkeys (id, manager, public_key, locked_made) VALUES (?, ?, ?, ?)",
    passkey.id,
    id,
    passkey.publicKey,
    await lock(OLD, 1_798_500_000_000, lockContextOf.passkey(passkey.id)),
  );
  return { id, passkey };
}

test("the server's secret can be replaced while everyone keeps working", async () => {
  const [anna, bo] = ["anna@example.com", "bo@example.com"];
  const hers = await save(anna, "AAAA-AAAA");
  await save(bo, "BBBB-BBBB");

  // More reports than are moved at a time. One was fixed so long ago that it goes the same night.
  const reports = await Promise.all(
    Array.from({ length: 501 }, async (_, i) => {
      const id = randomUUID();
      const day = i === 0 ? "2020-01-01" : i % 2 ? "2999-01-01" : null;
      return [id, await lock(OLD, day, lockContextOf.expiry(id))];
    }),
  );
  for (let from = 0; from < reports.length; from += 250)
    await sql(
      `INSERT INTO reports (id, organization, sealed, locked_expiry, version)
       SELECT value ->> 0, 'AAAA-AAAA', 'x', value ->> 1, 'v' FROM json_each(?)`,
      JSON.stringify(reports.slice(from, from + 250)),
    );

  // And one that the managers can't see yet: this must not show them that it is there.
  const hidden = randomUUID();
  await sql(
    `INSERT INTO reports (id, organization, sealed, locked_day, written)
     VALUES (?, 'BBBB-BBBB', 'x', ?, NULL)`,
    hidden,
    await lock(OLD, "2999-01-01", lockContextOf.day(hidden)),
  );

  // Anna logs in before the night, on the page in another language, and gets into her own organization.
  const asked = await call("challenge", {});
  const browser = asked.headers.getSetCookie()[0].split(";")[0];
  const { challenge } = (await asked.json()) as { challenge: string };
  const passkey = hers.passkey.used(challenge, hers.id);
  const login = await call("session", { language: "sv", passkey }, browser);
  assert.equal(login.status, 204);
  const cookie = login.headers
    .getSetCookie()
    .find((one) => one.startsWith("__Host-session="))!
    .split(";")[0];
  const account = (await (await call("manager/account", null, cookie)).json()) as Account;
  assert.equal(account.organization, "AAAA-AAAA");
  assert.deepEqual(account.terms, accepted);
  // What her browser has saved opens with either: see device.test.ts.
  assert.deepEqual(
    account.deviceKeys,
    [NEW, OLD].flatMap((env) => deviceKeys(env, hers.id)),
  );

  // Nobody can sign up with her address once more, although it was saved with the old secret.
  const signup = { email: anna, language: "en", terms: termsDate };
  assert.equal((await call("signup", signup, browser)).status, 204);
  const code = (await waitFor(() => sent[0])).text.match(/\d{8}/)![0];
  assert.equal((await call("code", { email: anna, code }, browser)).status, 409);
  assert.equal((await sql("SELECT 1 FROM managers")).length, 2);

  // A damaged record stays, and is counted until someone has repaired it.
  const { id: damaged } = await save("cilla@example.com", "CCCC-CCCC");
  await sql("UPDATE managers SET locked_contact = 'x' WHERE id = ?", damaged);
  // Anna's address was moved when she logged in.
  const first = await night();
  const moved = first.find(({ event }) => event === "secret_moved");
  assert.deepEqual(moved, { event: "secret_moved", moved: 501 + 3 + 1 + 3, left: 1 });
  assert.ok(first.some(({ event }) => event === "nightly_partial"));
  await sql("DELETE FROM organizations WHERE id = 'CCCC-CCCC'");
  const second = await night();
  assert.deepEqual(
    second.find(({ event }) => event === "secret_moved"),
    { event: "secret_moved", moved: 0, left: 0 },
  );

  // Now the new secret alone is enough, and the old one opens nothing.
  const managers = await sql("SELECT id, email_hash, locked_contact FROM managers");
  const contacts = await openContacts({ ...NEW, DB: db }, { results: managers } as D1Result);
  assert.deepEqual(contacts.map(({ email }) => email).sort(), [anna, bo]);
  assert.deepEqual(
    managers.map((row) => row.email_hash).sort(),
    [anna, bo].map((address) => secretHash(NEW, address)).sort(),
  );
  const [saved] = await sql("SELECT id, locked_made AS locked FROM passkeys");
  assert.equal(await unlock(NEW, saved.locked, lockContextOf.passkey(saved.id)), 1_798_500_000_000);
  const [{ day, revision }] = await sql(
    `SELECT locked_day AS day, reports_version AS revision
     FROM reports JOIN organizations ON organizations.id = organization WHERE reports.id = ?`,
    hidden,
  );
  assert.equal(await unlock(NEW, day, lockContextOf.day(hidden)), "2999-01-01");
  assert.equal(revision, null);
  const rows = await sql("SELECT id, locked_expiry AS locked FROM reports WHERE id <> ?", hidden);
  assert.equal(rows.length, 500);
  const days = await Promise.all(
    rows.map(({ id, locked }) => unlock(NEW, locked, lockContextOf.expiry(id))),
  );
  assert.equal(days.filter((day) => day === "2999-01-01").length, 250);
  assert.equal(days.filter((day) => day === null).length, 250);
  const [{ id, locked }] = rows;
  await assert.rejects(unlock(OLD, locked, lockContextOf.expiry(id)));
});

async function waitFor<Found>(find: () => Found) {
  for (let tries = 0; tries < 60; tries++) {
    const found = find();
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return assert.fail("Nothing came");
}
