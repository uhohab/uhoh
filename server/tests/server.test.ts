// Tries to break the server and the lock. Run it with `npm test`.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test, type TestContext } from "node:test";
import type { D1PreparedStatement } from "@cloudflare/workers-types";
import { termsDate } from "../../lib/company.ts";
import { lockCustomer, nobody, openCustomer } from "../../lib/customers.ts";
import { keysFromPhrase, newPhrase } from "../../lib/phrase.ts";
import { contextOf, type Keys, keysFrom, open, seal, toBytes } from "../../lib/seal.ts";
import { SESSION_LASTS } from "../../lib/session.ts";
import { ID } from "../../lib/sticker.ts";
import { applyChanges, type Opened } from "../../manager/reports/changes.ts";
import { filterReports, type Filters, groupReports } from "../../manager/reports/filters.ts";
import { openReport, type Saved } from "../../manager/reports/openReport.ts";
import { type Page, readReports } from "../../manager/reports/pages.ts";
import type { Account } from "../../manager/useAccount.ts";
import sv from "../../messages/sv.json" with { type: "json" };
import { loadOrganization, sendReport } from "../../widget/send.ts";
import type { Content } from "../../widget/useReport.ts";
import type { Env } from "../env.ts";
import app from "../index.ts";
import { INVITE_LASTS } from "../managers.ts";
import { removeExpired } from "../nightly.ts";
import { mostWaiting } from "../phone.ts";
import { hash, lock, lockContextOf, newToken, secretHash, unlock } from "../secrets.ts";
import type { Terms } from "../terms.ts";
import {
  addPasskey,
  anna,
  ask,
  askForCode,
  bakery,
  bo,
  mailer,
  call,
  change,
  cookieFrom,
  emailsTo,
  env,
  finish,
  inviteFrom,
  join,
  listOf,
  logged,
  logIn,
  news,
  organizationOf,
  ourWords,
  removeReport,
  removeReports,
  sealedCustomer,
  SECRET,
  seenWith,
  send,
  sendNew,
  sent,
  server,
  sql,
  start,
  type Started,
  statusOf,
  typeCode,
  tryLogIn,
  waitFor,
  words,
  worker,
} from "./helpers.ts";
import { sender } from "./playMail.ts";

test("only the managers' key opens a report, and only in its place", async () => {
  const { id, status } = await send(anna);
  assert.equal(status, 204);
  const { sealed } = (await listOf(anna)).reports.find((report) => report.id === id)!;
  const { organization, keys } = anna;
  assert.deepEqual(await open(keys, sealed, contextOf.report(organization, id)), words);
  await assert.rejects(open(bo.keys, sealed, contextOf.report(organization, id)));
  await assert.rejects(open(keys, sealed, contextOf.report(organization, randomUUID())));
});

test("an unreadable report or history is read-only and has no invented date or status", async () => {
  const { id } = await send(anna);
  const original = (await listOf(anna)).reports.find((report) => report.id === id)!;
  const read = (fields: Partial<Saved>) =>
    openReport({ ...anna, unreadable: { danger: "?", place: "?" } }, { ...original, ...fields });
  assert.equal((await read({})).readOnly, false);
  assert.equal((await read({ sealed: "x" })).date, null);
  const damaged = await read({ state: "x", version: randomUUID() });
  assert.equal(damaged.fixed, null);
  assert.equal(damaged.danger, words.danger);
  assert.throws(() => applyChanges(damaged, { comment: "anything" }));
  assert.deepEqual(groupReports([damaged], "open", "en").inTab.open, [damaged]);
});

test("report search includes comments and keeps place counts for the whole tab", () => {
  const first = { ...words, id: 2, fixed: false, comments: [] } as unknown as Opened;
  const second = { ...first, id: 10, comments: [{ text: "Ask the electrician" }] } as Opened;
  const fixed = { ...first, id: 3, fixed: true };
  const { inTab, places } = groupReports([second, fixed, first], "open", "en");
  assert.deepEqual(filterReports(inTab.open, { query: "" } as Filters, "risk"), [first, second]);
  assert.deepEqual(filterReports(inTab.open, { query: " ELECTRICIAN " } as Filters, "risk"), [
    second,
  ]);
  assert.deepEqual(places, [[words.place, 2]]);
});

test("a report that is sent twice is saved once, and an old key is refused", async () => {
  const { id } = await send(anna);
  assert.equal((await send(anna, id)).status, 204);
  assert.equal((await send(bo, id)).status, 409); // not saved, so the phone must not say that it is
  const saved = await sql("SELECT organization FROM reports WHERE id = ?", id);
  assert.deepEqual(saved, [{ organization: anna.organization }]);
  assert.equal((await send({ ...anna, keys: bo.keys })).status, 404);
});

// The ID is no secret: it shows on every manager's screen. So it must not be enough for anything.
test("the ID gives nothing without the key in use: not the key, the notes, the count or a way to send", async () => {
  const { organization } = anna;
  const other = { organization, keys: await keysFromPhrase(newPhrase()) };
  const withoutKey = { method: "POST", data: { organization } };
  assert.equal(await statusOf("notes", withoutKey), 400);
  assert.equal((await seenWith(other)).status, 404);
  assert.equal((await seenWith({ organization, keys: bo.keys })).status, 404); // in use, but not here
  assert.equal((await send(other)).status, 404);
  assert.deepEqual(Object.keys(await (await seenWith(anna)).json()).sort(), ["deleted", "notes"]);
});

const addNotes = (organization: string, length: number) =>
  sql(
    "INSERT INTO reports(id,organization,sealed,sealed_note) SELECT value,?,'x','note-' || value FROM json_each(?)",
    organization,
    JSON.stringify(Array.from({ length }, () => randomUUID())),
  );

type Seen = { notes: string[]; deleted: number; next?: string };
test("the phone can read public notes in small pages without seeing report IDs", async () => {
  await addNotes(anna.organization, 101);
  const first = await (await seenWith(anna)).json<Seen>();
  assert.equal(first.notes.length, 100);
  assert.ok(first.notes.every((note) => note.startsWith("note-")));
  assert.deepEqual(Object.keys(first).sort(), ["deleted", "next", "notes"]);
  const second = await (await seenWith(anna, first.next)).json<Seen>();
  assert.equal(new Set([...first.notes, ...second.notes]).size, 101);
  assert.equal(second.next, undefined);

  // Where the page ended is the ID of a report. The phone can't read it, change it or use it with another sticker.
  assert.match(first.next!, /^B[\w-]{1400,}$/);
  await addNotes(bo.organization, 1);
  assert.equal((await seenWith(bo, first.next)).status, 400);
  assert.equal((await seenWith(anna, `B${"A".repeat(1_450)}`)).status, 400);
  assert.equal((await seenWith(anna, randomUUID())).status, 400);
  await sql("DELETE FROM reports WHERE sealed = 'x'");
});

// Anyone can sign up, fill their own list and read it over and over. The database does one thing at a time, so each read
// has to be small, or everyone else would have to wait.
test("a long list of notes takes no more to read than a short one", async () => {
  const { organization, keys } = anna;
  await addNotes(organization, 2_000);
  await addNotes(organization, 2_000);
  await sql("UPDATE reports SET sealed_note = NULL WHERE sealed = 'x' AND id > '8'"); // half of them
  const read: number[] = []; // how many rows each question looked at
  const bind = (question: string, values: unknown[]) => ({
    first: async () => {
      const { results, meta } = await env.DB.prepare(question)
        .bind(...values)
        .all();
      read.push(meta.rows_read);
      return results[0];
    },
  });
  const DB = {
    prepare: (question: string) => ({ bind: (...values: unknown[]) => bind(question, values) }),
  };

  let pages = 0;
  for (let after; pages === 0 || after; pages++) {
    const answer = await app.request(
      "https://uhoh.test/api/notes",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "Sec-Fetch-Site": "same-origin" },
        body: JSON.stringify({ organization, publicKey: keys.publicKey, after }),
      },
      { DB, SECRET, SITE: "https://uhoh.test" },
    );
    assert.equal(answer.status, 200);
    after = (await answer.json()).next;
  }
  assert.ok(pages > 15);
  assert.equal(read.length, pages);
  assert.ok(Math.max(...read) < 110, `${Math.max(...read)} rows`);
  await sql("DELETE FROM reports WHERE sealed = 'x'");
});

// Those that wait for the morning don't count either, or the time that it takes could also hint at how many there are.
test("the managers' list takes no more to read however many reports wait", async () => {
  const { organization, cookie } = anna;
  await sql(
    `INSERT INTO reports (id, organization, sealed, locked_day, written)
     SELECT value, ?, 'x', 'x', NULL FROM json_each(?)`,
    organization,
    JSON.stringify(Array.from({ length: 1_000 }, () => randomUUID())),
  );
  let read = 0;
  const DB = {
    prepare: (question: string) => env.DB.prepare(question),
    batch: async (questions: D1PreparedStatement[]) => {
      const answers = await env.DB.batch(questions);
      for (const { meta } of answers) read += meta.rows_read;
      return answers;
    },
  };
  const headers = { "Sec-Fetch-Site": "same-origin", Cookie: cookie };
  const MANAGER_LIMIT = { limit: async () => ({ success: true }) };
  const answer = await app.request(
    "https://uhoh.test/api/manager/reports",
    { headers },
    { DB, SECRET, MANAGER_LIMIT, SITE: "https://uhoh.test" },
  );
  assert.equal(answer.status, 200);
  assert.ok((await answer.json()).reports.every(({ sealed }: Saved) => sealed !== "x"));
  assert.ok(read > 0 && read < 20, `${read} rows`);
  await sql("DELETE FROM reports WHERE sealed = 'x'");
});

// The same goes for the limits. The database takes its time with every report that it looks up, and an organization can
// have thousands. A "covering index" has all that is asked for, so then it looks up none.
test("what is counted or added up for a limit never looks up each report", async () => {
  const { organization, keys, cookie } = anna;
  const { publicKey } = keys;
  const asked: [question: string, values: unknown[]][] = [];
  const limit = { limit: async () => ({ success: true }) };
  const settings = {
    DB: {
      prepare: (question: string) => ({
        bind: (...values: unknown[]) => {
          asked.push([question, values]);
          return env.DB.prepare(question).bind(...values);
        },
      }),
      batch: (questions: D1PreparedStatement[]) => env.DB.batch(questions),
    },
    SECRET,
    SITE: "https://uhoh.test",
    REPORT_LIMIT: limit,
    MANAGER_LIMIT: limit,
  };
  const put = async (path: string, data: object) => {
    const headers = {
      "Content-Type": "application/json",
      "Sec-Fetch-Site": "same-origin",
      "X-Organization": organization,
      Cookie: cookie,
    };
    const request = { method: "PUT", headers, body: JSON.stringify(data) };
    return (await app.request(`https://uhoh.test/api/${path}`, request, settings)).status;
  };

  const id = randomUUID();
  const sealed = await seal(publicKey, words, contextOf.report(organization, id));
  const report = { organization, id, publicKey, sealed, day: words.date, isUrgent: false };
  assert.equal(await put("report", report), 204);
  await sql("UPDATE reports SET locked_day = NULL, written = 0 WHERE id = ?", id);
  const state = await seal(publicKey, { fixed: false }, contextOf.state(organization, id));
  const comment = { state, note: null, fixed: false, version: null, publicKey };
  assert.equal(await put(`manager/reports/${id}`, comment), 204);

  type Plan = { detail: string };
  const plans = [];
  for (const [question, values] of asked)
    for (const { detail } of await sql<Plan>(`EXPLAIN QUERY PLAN ${question}`, ...values))
      if (/^(SEARCH|SCAN) (reports|other) .*organization=/.test(detail)) plans.push(detail);
  assert.equal(plans.length, 3, plans.join("\n")); // those that show, those that wait, and what is written
  for (const plan of plans) assert.match(plan, /COVERING INDEX/);
  await sql("DELETE FROM reports WHERE id = ?", id);
});

// The code that runs on the phone. Cloudflare logs the path of each request and when it came.
test("a phone that reports and reads the notes says nothing about it in the path, and sends no cookie", async (t) => {
  const { organization, keys } = anna;
  const sticker = { organization, publicKey: keys.publicKey, noteSecret: newToken() };
  const asked: string[] = [];
  const { fetch } = globalThis; // for the server's emails: see playMail.ts
  t.mock.method(globalThis, "fetch", (path: string, options: RequestInit) => {
    if (!path.startsWith("/api/")) return fetch(path, options);
    const { method, body, credentials } = options;
    asked.push(`${method} ${path}, ${credentials}`);
    return call(path.replace("/api/", ""), { method, data: JSON.parse(body as string) });
  });

  const id = randomUUID();
  const contentsWith = (when: string) =>
    Object.entries({ ...words, when }).map(([part, value]) => ({
      id: part,
      value,
      data: value,
    })) as Content[];
  await sendReport(sticker, id, contentsWith("morning"));
  const [{ sealed, day }] = await sql<{ sealed: string; day: string }>(
    "SELECT sealed, locked_day AS day FROM reports WHERE id = ?",
    id,
  );
  assert.deepEqual(await open(keys, sealed, contextOf.report(organization, id)), words);
  assert.equal(await unlock({ SECRET }, day, lockContextOf.day(id)), words.date);

  // The choice goes along too, and an urgent one hides no day.
  const urgent = randomUUID();
  await sendReport(sticker, urgent, contentsWith("now"));
  const [row] = await sql("SELECT locked_day AS day FROM reports WHERE id = ?", urgent);
  assert.equal(row.day, null);
  await sql("DELETE FROM reports WHERE id = ?", urgent);

  const readers = await keysFrom(toBytes(sticker.noteSecret));
  const line = { date: words.date, text: "New cable" };
  const note = await seal(readers.publicKey, line, contextOf.note(organization));
  await sql("UPDATE reports SET sealed_note = ? WHERE id = ?", note, id);
  await addNotes(organization, 100); // so there are two pages
  assert.deepEqual((await loadOrganization(sticker)).notes, [line]);
  await sql("DELETE FROM reports WHERE sealed = 'x' OR id = ?", id);

  const page = "POST /api/notes, omit";
  assert.deepEqual(asked, ["PUT /api/report, omit", "PUT /api/report, omit", page, page]);
});

test("a full list refuses new reports and says so, but not one that it has", async () => {
  const fillWith = (wait: boolean, most: number) =>
    sql(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?3 - (
         SELECT count(*) FROM reports WHERE organization = ?1 AND (written IS NULL) = ?2
       ))
       INSERT INTO reports (id, organization, sealed, written)
         SELECT printf('00000000-0000-4000-8000-%012d', i), ?1, 'x', iif(?2, NULL, 0) FROM n`,
      anna.organization,
      Number(wait),
      most,
    );
  const { id } = await send(anna);
  await fillWith(false, 5_000);
  await news.forget(anna);
  assert.equal((await send(anna)).status, 429);
  assert.equal((await send(anna, id)).status, 204);
  assert.equal(await news.of(anna), 0); // nothing was saved
  assert.equal((await send(bo)).status, 204);
  const { reports } = await listOf(anna);
  assert.equal(reports.length, 5_000);
  assert.equal(new Set(reports.map(({ id }) => id)).size, 5_000);
  assert.ok(reports.some((report) => report.id === id));
  await sql("DELETE FROM reports WHERE sealed = 'x'");
  assert.equal((await send(anna)).status, 204);
  assert.equal(await news.of(anna), 1);

  // Those that wait for the morning have room of their own. When that is full, one that can't wait still gets in.
  await fillWith(true, mostWaiting({ SECRET } as Env, anna.organization) - 1);
  assert.equal((await sendNew(anna)).status, 204);
  assert.equal((await sendNew(anna)).status, 429);
  assert.equal((await sendNew(anna, { isUrgent: true })).status, 204);
  await sql("DELETE FROM reports WHERE sealed = 'x' OR written IS NULL");
});

test("the manager reads small pages, even if a report on a previous page disappears", async () => {
  const { organization, cookie } = anna;
  assert.equal(await statusOf("manager/reports?after=bad", { cookie }), 400);
  const ids = Array.from({ length: 106 }, () => randomUUID());
  await sql(
    "INSERT INTO reports (id, organization, sealed) SELECT value, ?, 'x' FROM json_each(?)",
    organization,
    JSON.stringify(ids),
  );
  const expected = await sql(
    "SELECT id FROM reports WHERE organization = ? ORDER BY id",
    organization,
  );
  let pages = 0;
  const get = async (path: string) => {
    const page = await (await call(path, { cookie })).json<Page<Saved>>();
    assert.ok(page.reports.length <= 50);
    if (++pages === 1) {
      assert.equal(page.next, page.reports.at(-1)!.id);
      await sql(
        "DELETE FROM reports WHERE id = ?",
        page.reports.find(({ sealed }) => sealed === "x")!.id,
      );
    }
    return page;
  };
  let active = 0;
  const account = { organization, publicKey: anna.keys.publicKey };
  const list = await readReports(account, get, async ({ id }) => {
    assert.ok(++active <= 8);
    await Promise.resolve();
    active--;
    return { id };
  });
  assert.ok(pages >= 3);
  // A second pass represents an export. The same concurrent removal must stop the download.
  pages = 0;
  await assert.rejects(
    readReports(account, get, (one) => one, { exporting: true }),
    /reports changed/,
  );
  assert.deepEqual(list.reports, expected);
  assert.equal(list.deleted, (await (await seenWith(anna)).json<Seen>()).deleted);
  await sql("DELETE FROM reports WHERE sealed = 'x'");
});

test("a login or key change between pages stops the read", async () => {
  const account = { organization: anna.organization, publicKey: anna.keys.publicKey };
  for (const change of [{ organization: bo.organization }, { publicKey: bo.keys.publicKey }]) {
    const get = async (path: string) =>
      (path.includes("?after=")
        ? { ...account, ...change, reports: [], next: null }
        : { ...account, reports: [], next: randomUUID() }) as Page<never>;
    await assert.rejects(
      readReports(account, get, (one) => one),
      { status: 409 },
    );
  }
});

// Otherwise the ID alone would keep an organization's reports out, with nothing to show for it.
test("only a new report with the key in use counts against the limit, and only a saved one is news", async () => {
  const { id } = await send(bo);
  const { id: theirs } = await send(anna);
  await news.forget(bo);
  const statuses = async (sendOne: () => ReturnType<typeof send>) =>
    new Set(await Promise.all(Array.from({ length: 30 }, async () => (await sendOne()).status)));

  // More than the local limit: with another key, a report that is there already, and one that someone else has.
  assert.deepEqual(await statuses(() => send({ ...bo, keys: anna.keys })), new Set([404]));
  assert.deepEqual(await statuses(() => send(bo, id)), new Set([204]));
  assert.deepEqual(await statuses(() => send(bo, theirs)), new Set([409]));
  assert.equal(await news.of(bo), 0);
  assert.equal((await send(bo)).status, 204);
  assert.equal(await news.of(bo), 1);
});

test("nothing is given without a login, or to another organization", async () => {
  const { id } = await send(anna);
  const requests: Parameters<typeof call>[] = [
    ["manager/account"],
    ["manager/reports"],
    ["manager/managers"],
    ["manager/invites"],
    ["manager/invites", { method: "POST" }],
    ["manager/invites/x", { method: "DELETE" }],
    ["manager/logins"],
    ["manager/logins", { method: "DELETE" }],
    ["manager/passkeys"],
    ["manager/passkeys", { method: "POST" }],
    ["manager/passkeys/x", { method: "DELETE" }],
    ["manager/account", { method: "DELETE" }],
    ["manager/reports", { method: "DELETE" }],
  ];
  for (const [path, options] of requests) {
    assert.equal(await statusOf(path, options), 401, path);
    const cookie = `__Host-session=${newToken()}`;
    assert.equal(await statusOf(path, { ...options, cookie }), 401, path);
  }

  assert.equal(await change(bo, id, null), 409);
  assert.equal(await removeReport(bo, id, null), 409);
  assert.ok(!(await listOf(bo)).reports.some((report) => report.id === id));
});

test("an old tab cannot modify another organization when the login changes", async () => {
  const stale = { cookie: bo.cookie, organization: anna.organization };
  assert.equal(await statusOf("manager/account", { method: "DELETE", ...stale }), 409);
  assert.equal(await statusOf("manager/account", { method: "DELETE", cookie: bo.cookie }), 409);
  assert.equal(await statusOf("manager/invites", { method: "POST", ...stale }), 409);
  assert.equal(
    await statusOf("manager/customer", {
      method: "PUT",
      ...stale,
      data: { customer: await sealedCustomer },
    }),
    409,
  );
  const account = await (await call("manager/account", bo)).json<Account>();
  assert.ok(account.expires > Date.now());
  assert.equal(account.organization, bo.organization);
});

test("replacing a login revokes the old one, and a delayed logout leaves the new one alone", async (t) => {
  const first = await start("session@example.com");
  t.after(() => sql("DELETE FROM organizations WHERE id = ?", first.organization));
  const { manager, expires } = await (await call("manager/account", first)).json<Account>();
  const login = await tryLogIn(first.email, { cookie: first.cookie });
  assert.equal(login.status, 204);
  assert.equal(await statusOf("manager/account", first), 401);

  const cookie = cookieFrom(login, "session");
  const logout = (expires: number) =>
    call("session", { method: "DELETE", cookie, data: { manager, expires } });
  assert.equal((await logout(expires)).headers.get("set-cookie"), null);
  const current = await (await call("manager/account", { cookie })).json<Account>();
  assert.equal(current.manager, manager);
  assert.match((await logout(current.expires)).headers.get("set-cookie")!, /Max-Age=0/);
  assert.equal(await statusOf("manager/account", { cookie }), 401);
  assert.equal((await logout(current.expires)).status, 204);
});

// Someone may find a page that is still logged in, or get hold of an old cookie.
type Manager = { id: string; email: string; isYou: boolean };
type Invite = { id: string; by: string | null; made: number };
test("what can lock the others out takes a new login, and nothing else does", async (t) => {
  const eva = await start("eva@example.com");
  const { organization, cookie, keys } = eva;
  t.after(() => sql("DELETE FROM organizations WHERE id = ?", organization));
  const loggedInFor = (minutes: number, whose = organization) =>
    sql(
      `UPDATE sessions SET expires = ?
       WHERE manager IN (SELECT id FROM managers WHERE organization = ?)`,
      Date.now() + SESSION_LASTS - minutes * 60_000,
      whose,
    );
  await join("frida@example.com", await inviteFrom(eva));
  const list = await (await call("manager/managers", eva)).json<Manager[]>();
  const frida = list.find(({ isYou }) => !isYou)!;
  await inviteFrom(eva);
  const [invite] = await (await call("manager/invites", eva)).json<Invite[]>();

  const next = await keysFromPhrase(newPhrase());
  const sealedKeyring = await seal(next.publicKey, { old: [] }, contextOf.keyring(organization));
  const newKey = (replaces: string | null) => ({
    publicKey: next.publicKey,
    sealedKeyring,
    replaces,
  });
  const requests: [status: number, ...Parameters<typeof call>][] = [
    [201, "manager/invites", { method: "POST" }],
    [204, `manager/invites/${invite.id}`, { method: "DELETE" }],
    [204, `manager/managers/${frida.id}`, { method: "DELETE" }],
    [204, "manager/key", { method: "PUT", data: newKey(keys.publicKey) }],
    [204, "manager/account", { method: "DELETE" }],
  ];
  const all = async () => {
    const statuses = [];
    for (const [, path, options] of requests)
      statuses.push(await statusOf(path, { ...options, cookie, organization }));
    return statuses;
  };

  await loggedInFor(31);
  assert.deepEqual(
    await all(),
    requests.map(() => 403),
  );
  // Leaving out the key that is in use is no way around it.
  const around = { method: "PUT", cookie, organization, data: newKey(null) };
  assert.equal(await statusOf("manager/key", around), 409);
  assert.equal((await (await call("manager/managers", eva)).json<Manager[]>()).length, 2);
  const { id } = await send(eva);
  assert.equal(await change(eva, id, null), 204);

  await loggedInFor(29);
  assert.deepEqual(
    await all(),
    requests.map(([status]) => status),
  );

  // The first key locks nobody out, and printing it may take a while.
  const first = await join("gun@example.com");
  const own = await organizationOf(first);
  t.after(() => sql("DELETE FROM organizations WHERE id = ?", own));
  await loggedInFor(600, own);
  const data = newKey(null);
  assert.equal(
    await statusOf("manager/key", { method: "PUT", cookie: first, organization: own, data }),
    204,
  );
});

test("two managers can't undo each other's changes", async () => {
  const { id } = await send(anna);
  assert.equal(await change(anna, id, null), 204);
  assert.equal(await change(anna, id, null), 409);
  const { version } = (await listOf(anna)).reports.find((report) => report.id === id)!;
  assert.equal(await change(anna, id, version, true), 204);
  assert.equal(await removeReport(anna, id, version), 409);
  assert.equal((await (await seenWith(anna)).json<Seen>()).deleted, 0);
});

// Phones show the public notes as what has been fixed.
test("a report that isn't fixed can't have a public note", async () => {
  const { organization, keys, cookie } = anna;
  const { id } = await send(anna);
  const data = {
    state: await seal(keys.publicKey, { fixed: false }, contextOf.state(organization, id)),
    note: await seal(keys.publicKey, { text: "New cable" }, contextOf.note(organization)),
    version: null,
    publicKey: keys.publicKey,
  };
  const put = (fixed: boolean) =>
    statusOf(`manager/reports/${id}`, {
      method: "PUT",
      cookie,
      organization,
      data: { ...data, fixed },
    });
  const notes = async () => (await (await seenWith(anna)).json<Seen>()).notes.length;
  const before = await notes();
  assert.equal(await put(false), 400);
  assert.equal(await notes(), before);
  assert.equal(await put(true), 204);
  assert.equal(await notes(), before + 1);
});

// Otherwise anyone who can log in could drop the old keys unseen, as the public key is all it takes to make a keyring.
// Or move a manager to another organization that the same twelve words open.
test("a key in use keeps its keyring, a replaced key never comes back, and nobody gets another's key", async () => {
  const { organization, cookie } = bo;
  const put = async ({ publicKey }: Keys, replaces: string | null) => {
    const sealedKeyring = await seal(publicKey, { old: [] }, contextOf.keyring(organization));
    const data = { publicKey, sealedKeyring, replaces };
    return {
      sealedKeyring,
      status: await statusOf("manager/key", { method: "PUT", organization, cookie, data }),
    };
  };
  const keyringNow = async () =>
    (await (await call("manager/account", { cookie })).json<Account>()).sealedKeyring;

  for (const replaces of [bo.keys.publicKey, null])
    assert.equal((await put(bo.keys, replaces)).status, 204);
  assert.equal((await put(anna.keys, bo.keys.publicKey)).status, 409);
  assert.equal(await keyringNow(), bo.sealedKeyring);

  // To a new key and straight back would be the same swap. Bo has the new key from here on.
  const { id } = await send(bo);
  const [old, next] = [bo.keys, await keysFromPhrase(newPhrase())];
  const { sealedKeyring, status } = await put(next, old.publicKey);
  assert.equal(status, 204);
  assert.equal((await put(old, next.publicKey)).status, 409);
  assert.equal(await change(bo, id, null), 409);
  assert.equal(await removeReport(bo, id, null), 409);
  Object.assign(bo, { keys: next, sealedKeyring });
  assert.equal(await keyringNow(), sealedKeyring);
  assert.deepEqual(
    [(await send({ ...bo, keys: old })).status, (await send(bo)).status],
    [404, 204],
  );
  // A phone with the old sticker is told so when it scans, before anyone writes a report.
  assert.deepEqual(
    [(await seenWith({ ...bo, keys: old })).status, (await seenWith(bo)).status],
    [404, 200],
  );
});

test("a deleted report is gone, and counted once", async () => {
  const { id } = await send(bo);
  assert.equal(await removeReport(bo, id, null), 204);
  assert.equal(await removeReport(bo, id, null), 409);
  const seen = await (await seenWith(bo)).json<Seen>();
  assert.equal(seen.deleted, 1);
});

// Someone with the sticker can fill the list with junk, and nobody can delete thousands of reports one by one.
test("many reports go at once, but never one that has changed, is hidden or belongs to someone else", async () => {
  const deleted = async (whose: Started) => (await (await seenWith(whose)).json<Seen>()).deleted;
  const before = [await deleted(anna), await deleted(bo)];
  const versionOf = async (id: string) =>
    (await sql<Pick<Saved, "version">>("SELECT version FROM reports WHERE id = ?", id))[0]?.version;
  await addNotes(anna.organization, 98);
  const junk = await sql<Pick<Saved, "id" | "version">>(
    "SELECT id, version FROM reports WHERE sealed = 'x'",
  );
  const [{ id: real }, { id: changed }, { id: theirs }, { id: hidden }] = [
    await send(anna),
    await send(anna),
    await send(bo),
    await sendNew(anna),
  ];
  await change(anna, changed, null);

  const chosen = [...junk, { id: changed, version: null }, { id: changed, version: null }];
  assert.equal(await removeReports(anna, [...chosen, { id: real, version: null }]), 400); // too many
  assert.equal(await removeReports(anna, []), 400);
  assert.equal(await removeReports(anna, chosen), 409); // the junk goes all the same
  assert.equal(await deleted(anna), before[0] + 98);
  assert.equal((await sql("SELECT 1 FROM reports WHERE sealed = 'x'")).length, 0);

  const others = [theirs, hidden].map((id) => ({ id, version: null }));
  assert.equal(await removeReports(anna, others), 409);
  for (const id of [real, changed, theirs, hidden]) assert.notEqual(await versionOf(id), undefined);
  const rest = [
    { id: real, version: null },
    { id: changed, version: await versionOf(changed) },
  ];
  assert.equal(await removeReports(anna, rest), 204);
  assert.deepEqual([await deleted(anna), await deleted(bo)], [before[0] + 100, before[1]]);
  await sql("DELETE FROM reports WHERE id IN (?, ?)", theirs, hidden);
});

test("anyone can sign up, but only once, and only with their own address", async () => {
  assert.match(anna.organization, ID);
  assert.notEqual(anna.organization, bo.organization);
  const count = async () => (await sql("SELECT id FROM organizations")).length;
  const before = await count();
  assert.equal((await typeCode(anna.email, await askForCode(anna.email))).status, 409);
  await askForCode("eva@example.com"); // the code goes to Eva, and so nobody else can use it
  assert.equal(await count(), before);

  // Ture does it on his phone and on his computer at the same time.
  const [ture, how] = ["ture@example.com", { customer: await sealedCustomer }];
  for (const browser of [ture, "his phone"]) {
    const code = await askForCode(ture, undefined, browser);
    assert.equal((await typeCode(ture, code, undefined, browser)).status, 200);
  }
  assert.equal((await finish(ture, how)).status, 204);
  assert.equal((await finish(ture, how, { browser: "his phone" })).status, 401);
  assert.equal(await count(), before + 1);
  await sql("DELETE FROM organizations WHERE id NOT IN (?, ?)", anna.organization, bo.organization);
});

test("nobody signs up without the terms that apply now, and what they accepted is saved", async () => {
  for (const terms of [undefined, true, "2020-01-01"]) {
    const data = { email: "fred@example.com", language: "en", terms };
    assert.equal(await statusOf("signup", { method: "POST", data }), 400);
  }
  const { terms } = await (await call("manager/account", { cookie: anna.cookie })).json<Account>();
  const email = "earlier@example.com";
  const code = await askForCode(email);
  await sql(
    "UPDATE login_codes SET terms_hash = ? WHERE email_hash = ?",
    hash("earlier"),
    secretHash({ SECRET }, email),
  );
  assert.equal((await typeCode(email, code)).status, 200);
  assert.equal((await finish(email, { customer: await sealedCustomer })).status, 401);
  assert.equal(terms!.version, termsDate);
  assert.match(terms!.date, /^\d{4}-\d\d-\d\d$/);
});

// What an organization has accepted of our terms, before they changed.
const earlier = { version: "2026-01-02", date: "2026-02-03" };
// Until the test is over, `whose` organization has accepted `terms`, or nothing.
async function playTerms(t: TestContext, { organization }: Started, terms: Terms | null) {
  const save = (locked: string | null) =>
    sql("UPDATE organizations SET locked_terms = ? WHERE id = ?", locked, organization);
  const [{ locked }] = await sql<{ locked: string | null }>(
    "SELECT locked_terms AS locked FROM organizations WHERE id = ?",
    organization,
  );
  t.after(() => save(locked));
  await save(terms && (await lock({ SECRET }, terms, lockContextOf.terms(organization))));
}

// GDPR wants the customer's yes to each change: see server/terms.ts.
test("new terms apply once a manager has said yes, and what they had before is kept", async (t) => {
  const { organization, cookie } = anna;
  const termsNow = async () =>
    (await (await call("manager/account", { cookie })).json<Account>()).terms;
  const accept = (terms: string, by = cookie) =>
    statusOf("manager/terms", { method: "PUT", organization, cookie: by, data: { terms } });

  await playTerms(t, anna, earlier);
  assert.equal(await accept(termsDate, "__Host-session=none"), 401);
  assert.equal(await accept(earlier.version), 400); // from a page that was open since before they changed
  assert.deepEqual(await termsNow(), earlier); // nothing changes without a yes
  server.clearLogs();
  assert.equal(await accept(termsDate), 204);
  const { date, ...rest } = (await termsNow())!;
  assert.deepEqual(rest, { version: termsDate, before: earlier });
  assert.match(date, /^\d{4}-\d\d-\d\d$/);
  assert.equal(await accept(termsDate), 204); // another manager, or the answer got lost
  assert.equal(logged("terms_accepted").length, 1);

  // One with nothing saved hasn't accepted any yet.
  await playTerms(t, anna, null);
  assert.equal(await termsNow(), null);
  assert.equal(await accept(termsDate), 204);
  assert.equal((await termsNow())!.version, termsDate);
});

test("a new organization has to say who it is, and only our words on paper open that", async () => {
  const email = "nils@example.com";
  assert.equal((await typeCode(email, await askForCode(email))).status, 200);
  assert.equal((await finish(email, { customer: "Bageriet, Anna Ek" })).status, 400);
  assert.equal((await finish(email, {})).status, 401);

  const customerOf = async ({ organization }: Started) =>
    (await sql("SELECT sealed_customer AS sealed FROM organizations WHERE id = ?", organization))[0]
      .sealed as string;
  const sealed = await customerOf(anna);
  assert.deepEqual(await openCustomer(await keysFromPhrase(ourWords), sealed), bakery);

  const change = { method: "PUT", data: { customer: await sealedCustomer } };
  assert.equal(await statusOf("manager/customer", change), 401);
  await sql("UPDATE organizations SET sealed_customer = NULL WHERE id = ?", bo.organization);
  assert.equal(await statusOf("manager/customer", { ...change, ...bo }), 204);
  assert.equal(await customerOf(bo), change.data.customer);
  assert.equal(await customerOf(anna), sealed);
  await assert.rejects(openCustomer(await keysFromPhrase(newPhrase()), sealed));

  // The longest answers that the fields take, in letters that take the most room.
  const long = Object.fromEntries(
    Object.keys(nobody).map((detail) => [detail, "語".repeat(200)]),
  ) as typeof nobody;
  const customer = await lockCustomer({ ...long, email: `${"a".repeat(242)}@example.com` });
  assert.equal(await statusOf("manager/customer", { ...change, ...bo, data: { customer } }), 204);
});

test("the stickers of an organization that we shut out stop working, but it keeps its reports", async () => {
  const { id } = await send(bo);
  const setClosed = (value: number) =>
    sql("UPDATE organizations SET is_closed = ? WHERE id = ?", value, bo.organization);
  await setClosed(1);
  assert.equal((await send(bo)).status, 404);
  assert.equal((await seenWith(bo)).status, 404);
  assert.ok((await listOf(bo)).reports.some((report) => report.id === id));
  await setClosed(0);
  assert.equal((await send(bo)).status, 204);
});

test("an organization that leaves takes everything with it, and nobody else's", async () => {
  const lisa = await start("lisa@example.com");
  const { id } = await send(lisa);
  await join("moa@example.com", await inviteFrom(lisa));
  await call("manager/invites", { method: "POST", ...lisa });
  const others = (await sql("SELECT id FROM managers")).length - 2;
  mailer.code = "E_INTERNAL_SERVER_ERROR";

  const deleted = await call("manager/account", { method: "DELETE", ...lisa });
  assert.equal(deleted.status, 204);
  assert.match(deleted.headers.get("set-cookie")!, /Max-Age=0/);
  assert.equal(await statusOf("manager/account", { cookie: lisa.cookie }), 401);
  const [departure] = await sql<{ expires: number }>(
    "SELECT expires FROM departures WHERE organization = ?",
    lisa.organization,
  );
  assert.ok(departure.expires > Date.now() + 29 * 86_400_000);
  assert.equal((await seenWith(lisa)).status, 404);
  assert.equal((await sql("SELECT 1 FROM reports WHERE id = ?", id)).length, 0);
  assert.equal((await sql("SELECT id FROM managers")).length, others);
  for (const table of ["reports", "managers", "invites"])
    assert.ok(
      !(await sql(`SELECT organization FROM ${table}`)).some(
        ({ organization }) => organization === lisa.organization,
      ),
    );
  for (const email of ["lisa@example.com", "moa@example.com"])
    await waitFor(() => emailsTo(email).find(({ subject }) => subject.includes("deleted")));
  mailer.code = null;
  await waitFor(
    () => emailsTo(lisa.email).filter(({ subject }) => subject.includes("deleted")).length === 2,
  );
  assert.equal(await statusOf("manager/account", { cookie: bo.cookie }), 200);
});

test("asking for codes all day keeps new ones out, but never the managers", async () => {
  await sql("DELETE FROM login_codes");
  await askForCode("greta@example.com");
  await sql("UPDATE login_codes SET expires = 1, sent = 20");
  assert.equal(await ask("greta@example.com"), 204);
  await askForCode("hans@example.com");
  assert.equal(emailsTo("greta@example.com").length, 1);

  // First nobody can sign up, and then nobody gets in with an invite either. A manager takes no code.
  await sql("UPDATE login_codes SET sent = 50");
  assert.equal(await ask("ines@example.com"), 429);
  const invite = await inviteFrom(bo);
  await askForCode("ines@example.com", invite);
  await sql("UPDATE login_codes SET sent = 100");
  assert.equal(await ask("jon@example.com", invite), 204);
  assert.equal(await statusOf("manager/account", { cookie: await logIn(bo.email) }), 200);
  assert.equal(emailsTo("jon@example.com").length, 0);

  // Many at once don't get past the limit either.
  await sql("DELETE FROM login_codes");
  await askForCode("hans@example.com");
  await sql("UPDATE login_codes SET sent = 98");
  const crowd = ["olle", "pia", "rut", "siv", "tor"].map((name) => `${name}@example.com`);
  await Promise.all(crowd.map((email) => ask(email)));
  await askForCode("jon@example.com", invite); // sent after theirs
  assert.equal(crowd.flatMap(emailsTo).length, 2);
  await sql("DELETE FROM login_codes");
});

test("nobody can pull someone who signs up or has an invite into another organization", async () => {
  const theirs = await inviteFrom(bo);
  const ulla = "ulla@example.com";
  const code = await askForCode(ulla, theirs); // a stranger asks, just before Ulla signs up
  assert.equal((await typeCode(ulla, code)).status, 401);

  // Vera has an invite from Anna. A stranger asks just before her, and she gets two emails. Only her own code works.
  const [vera, real] = ["vera@example.com", await inviteFrom(anna)];
  const strangers = await askForCode(vera, theirs, "stranger");
  assert.equal((await typeCode(vera, strangers, real)).status, 401);
  assert.equal(await organizationOf(await join(vera, real)), anna.organization);
  const isLeft = async (invite: string) =>
    (await sql("SELECT 1 FROM invites WHERE token_hash = ?", hash(invite))).length === 1;
  assert.deepEqual([await isLeft(theirs), await isLeft(real)], [true, false]);
  assert.equal(
    (await typeCode(anna.email, await askForCode(anna.email, theirs), theirs)).status,
    409,
  );
  assert.ok(await isLeft(theirs));

  const managers = await (
    await call("manager/managers", { cookie: anna.cookie })
  ).json<Manager[]>();
  const { id } = managers.find(({ email }) => email === vera)!;
  const remove = () => statusOf(`manager/managers/${id}`, { method: "DELETE", ...anna });
  assert.equal(await remove(), 204);
  const fresh = await inviteFrom(anna);
  assert.equal(await remove(), 404);
  assert.ok(await isLeft(fresh));
  await sql("DELETE FROM login_codes");
});

test("a code can't be guessed or used twice", async () => {
  const [gry, hugo] = ["gry@example.com", "hugo@example.com"];
  const code = await askForCode(gry);
  assert.equal((await typeCode(gry, code)).status, 200);
  assert.equal((await typeCode(gry, code)).status, 401);

  const next = await askForCode(hugo);
  for (let tries = 0; tries < 5; tries++)
    assert.equal((await typeCode(hugo, "99999999")).status, 401);
  assert.equal((await typeCode(hugo, next)).status, 401);
});

test("a removed manager is out at once, and an invite works once", async () => {
  const invite = await inviteFrom(anna);
  const cookie = await join("carl@example.com", invite);
  assert.equal(await organizationOf(cookie), anna.organization);
  assert.equal(await ask("dora@example.com", invite), 404);

  const list = await (await call("manager/managers", { cookie: anna.cookie })).json<Manager[]>();
  assert.deepEqual(list.map(({ email }) => email).sort(), ["anna@example.com", "carl@example.com"]);
  const [me, carl] = ["anna", "carl"].map((name) =>
    list.find(({ email }) => email.startsWith(name))!,
  );
  const remove = ({ id }: Manager) =>
    statusOf(`manager/managers/${id}`, { method: "DELETE", ...anna });
  const next = await inviteFrom({ cookie, organization: anna.organization });
  await sql("DELETE FROM login_codes");
  const code = await askForCode(carl.email, next); // sent just before he is removed
  assert.equal(await remove(me), 403);
  // Carl asks for invites while he is removed. None may be left: he could come back with one that was on its way.
  const invites = () =>
    Array.from({ length: 40 }, () =>
      call("manager/invites", { method: "POST", cookie, organization: anna.organization }),
    );
  const early = invites();
  const removed = remove(carl);
  await Promise.all([...early, ...invites()]);
  assert.equal(await removed, 204);
  const left = await sql("SELECT 1 FROM invites WHERE organization = ?", anna.organization);
  assert.equal(left.length, 0);
  assert.equal(await statusOf("manager/reports", { cookie }), 401);
  assert.equal((await tryLogIn(carl.email)).status, 401);
  assert.equal((await typeCode(carl.email, code, next)).status, 404);
});

// For a link that went to the wrong person.
test("managers see the open invites there, and can remove one before it is used", async (t) => {
  const nora = await start("nora@example.com");
  const { organization, email } = nora;
  t.after(() => sql("DELETE FROM organizations WHERE id = ?", organization));
  const liv = "liv@example.com";
  const colleague = { organization, cookie: await join(liv, await inviteFrom(nora)) };
  const invitesOf = async (whose: typeof colleague) =>
    (await call("manager/invites", whose)).json<Invite[]>();
  const remove = (invite: string, whose: typeof colleague) =>
    statusOf(`manager/invites/${hash(invite)}`, { method: "DELETE", ...whose });
  assert.deepEqual(await invitesOf(nora), []); // Liv has used hers

  const before = Date.now();
  const wrong = await inviteFrom(nora);
  const right = await inviteFrom(colleague);
  const after = Date.now();
  await sql(
    "INSERT INTO invites (token_hash, organization, expires) VALUES (?1, ?3, ?4), (?2, ?3, ?5)",
    hash("from us"),
    hash("too old"),
    organization,
    after + INVITE_LASTS + 1,
    after - 1,
  );
  const list = await invitesOf(colleague);
  assert.deepEqual(
    list.map(({ id, by }) => [id, by]),
    [
      [hash(wrong), email],
      [hash(right), liv],
      [hash("from us"), null],
    ],
  );
  for (const { made } of list.slice(0, 2)) assert.ok(made >= before && made <= after);

  // Any manager there can, and nobody else. Then it is no use to someone who has typed the code already.
  const dan = "dan@example.com";
  assert.equal((await typeCode(dan, await askForCode(dan, wrong), wrong)).status, 200);
  assert.equal(await remove(wrong, bo), 404);
  assert.equal(await remove(wrong, colleague), 204);
  assert.equal(await remove(wrong, colleague), 404);
  assert.equal((await finish(dan, { invite: wrong })).status, 401);
  assert.equal(await ask("eli@example.com", wrong), 404);

  assert.deepEqual(
    (await invitesOf(nora)).map(({ id }) => id),
    [hash(right), hash("from us")],
  );
  assert.equal(await organizationOf(await join("siri@example.com", right)), organization);
});

test("readable, odd and foreign requests are refused", async () => {
  const { organization } = anna;
  const { publicKey } = bo.keys;
  const data = {
    organization,
    id: randomUUID(),
    publicKey,
    sealed: "A".repeat(1474),
    day: words.date,
    isUrgent: false,
  };
  const put = (changes: object, headers?: Record<string, string>) =>
    statusOf("report", { method: "PUT", data: { ...data, ...changes }, headers });
  assert.equal(await put({}), 404); // in the right form, but with the key of someone else
  assert.equal(await put({ sealed: "Broken cable ".repeat(200) }), 400);
  assert.equal(await put({ name: "Anna" }), 400);
  assert.equal(await put({ id: "Anna" }), 400);
  assert.equal(await put({ organization: "Bageriet" }), 400);
  assert.equal(await put({ day: "Monday" }), 400);
  assert.equal(await put({ isUrgent: undefined }), 400);
  assert.equal(await put({ sealed: "A".repeat(300_000) }), 413);
  assert.equal(await put({}, { "Content-Type": "text/plain" }), 400);

  const headers = { "Sec-Fetch-Site": "cross-site", Origin: "https://evil.example" };
  assert.equal(await statusOf("session", { method: "DELETE", ...anna, headers }), 403);
  assert.equal(await statusOf("manager/reports", anna), 200);
});

test("without encryption nothing gets in or is sent on to https, except on your own computer", async (t) => {
  const { organization, keys } = anna;
  const id = randomUUID();
  const sealed = await seal(keys.publicKey, words, contextOf.report(organization, id));
  const data = {
    organization,
    id,
    publicKey: keys.publicKey,
    sealed,
    day: words.date,
    isUrgent: false,
  };
  const sending = { method: "PUT", data };
  for (const [what, options] of [
    ["health"],
    ["nothing"],
    ["manager/reports", anna],
    ["session", { method: "DELETE", ...anna }],
    ["report", sending],
  ] as Parameters<typeof call>[]) {
    const answer = await call(what, { ...options, scheme: "http" });
    assert.equal(answer.status, 403, what);
    assert.equal(answer.headers.get("Location"), null, what);
    assert.equal(answer.headers.get("X-Content-Type-Options"), "nosniff", what); // and the others
    assert.equal(await answer.text(), "Use https", what);
  }
  const isSaved = async () => (await sql("SELECT id FROM reports WHERE id = ?", id)).length === 1;
  assert.equal(await isSaved(), false);
  assert.equal(await statusOf("report", sending), 204);
  assert.equal(await isSaved(), true);
  assert.equal(await statusOf("manager/reports", anna), 200); // the login hasn't ended either

  t.mock.method(console, "warn", () => {});
  const statusOn = async (SITE: string) =>
    (await app.request("http://localhost:8787/api/health", {}, { DB: env.DB, SITE })).status;
  assert.equal(await statusOn("http://localhost:3000"), 200);
  assert.equal(await statusOn("https://uhoh.app"), 403); // SITE decides, and not what the request says
});

// The one that matters most. Every value has to be in a form that says nothing.
test("a stolen database holds nothing to read", async () => {
  const { id } = await send(anna);
  await change(anna, id, null, true);
  await sendNew(anna);
  await askForCode("gerd@example.com");
  await inviteFrom(anna);
  assert.equal(await addPasskey(anna.email, anna), 204);
  const written = {
    to: "vanja",
    email: "lo@example.com",
    language: "en",
    text: "Hi",
  };
  assert.equal(await statusOf("message", { method: "POST", data: written }), 204);

  const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
  const hashed = /^[\w-]{43}$/;
  const hashedOrEmpty = /^([\w-]{43})?$/; // where only new passkeys are counted
  const locked = (value: string) => (Buffer.from(value, "base64url").length - 81) % 1024 === 0;
  const passkey = /^[\w-]{22}$/;
  const allowed: Record<string, Record<string, RegExp | typeof locked>> = {
    organizations: {
      id: /^[0-9A-Z]{4}-[0-9A-Z]{4}$/,
      public_key: /^B[\w-]{86}$/,
      sealed_keyring: locked,
      old_keys: /^\[("B[\w-]{86}",?)*\]$/,
      deleted: /^\d+$/,
      has_news: /^[01]$/,
      reports_version: /^[a-f0-9]{32}$/,
      unfinished_until: /^\d{13}$/,
      locked_terms: locked,
      sealed_customer: locked,
      is_closed: /^[01]$/,
      told: /^\d{1,3}$/,
      alerted: /^\d{1,3}$/,
    },
    managers: {
      id: uuid,
      organization: /-/,
      email_hash: hashed,
      locked_contact: locked,
      has_notice: /^[01]$/,
    },
    invites: { token_hash: hashed, organization: /-/, expires: /^\d{13}$/, made_by: uuid },
    login_codes: {
      email_hash: hashed,
      browser_hash: hashedOrEmpty,
      code_hash: hashedOrEmpty,
      terms_hash: hashed,
      manager: uuid,
      tries: /^\d$/,
      sent: /^\d+$/,
      expires: /^(0|\d{13})$/,
    },
    departures: { organization: /-/, expires: /^\d{13}$/ },
    passkeys: {
      id: passkey,
      manager: uuid,
      public_key: /^[\w-]{122}$/,
      locked_made: locked,
      used: /^(0|\d{13})$/,
    },
    sessions: {
      token_hash: hashed,
      manager: uuid,
      passkey,
      expires: /^\d{13}$/,
      unused_until: /^\d{13}$/,
    },
    messages: { day: /^\d{4}-\d\d-\d\d$/, sent: /^\d{1,2}$/ },
    reports: {
      id: uuid,
      organization: /-/,
      sealed: locked,
      sealed_state: locked,
      sealed_note: locked,
      locked_expiry: locked,
      locked_day: locked,
      version: uuid,
      written: /^\d+$/,
    },
  };
  const tables = await sql(
    "SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT GLOB '_cf*' AND name NOT IN ('d1_migrations', 'sqlite_sequence')",
  );
  assert.deepEqual(tables.map(({ name }) => name).sort(), Object.keys(allowed).sort());
  for (const [table, forms] of Object.entries(allowed)) {
    const rows = await sql<Record<string, string | null>>(`SELECT * FROM ${table}`);
    assert.ok(rows.length, table);
    for (const row of rows)
      for (const [column, value] of Object.entries(row)) {
        const form = forms[column];
        const isFine =
          value === null || (form instanceof RegExp ? form.test(value) : form?.(value));
        assert.ok(isFine, `${table}.${column}: ${value}`);
      }
  }
});

test("the night removes what is old and nothing else, and logs no addresses", async () => {
  // Nobody is logged in to these two any more. Bo's has a key and so perhaps reports. Jan never got that far, but has a
  // day to come back with their passkey.
  const unfinished = await organizationOf(await join("jan@example.com"));
  await sql(
    `UPDATE sessions SET expires = 1 WHERE manager IN
     (SELECT id FROM managers WHERE organization IN (?, ?))`,
    bo.organization,
    unfinished,
  );
  const late = await organizationOf(await join("late@example.com"));
  await sql("UPDATE organizations SET unfinished_until = 1 WHERE id = ?", late);
  await send(anna);

  // Fixed reports: more than the night takes at a time. The year has passed for the first and the last of them, and
  // after those comes one whose day can't be read.
  const ids = Array.from({ length: 1_001 }, () => randomUUID()).sort();
  const old = [ids[0], ids.at(-1)];
  const fixed = await Promise.all(
    ids.map(async (id) => {
      const day = old.includes(id) ? "2020-01-01" : "2999-01-01";
      return [id, await lock({ SECRET }, day, lockContextOf.expiry(id)), randomUUID()];
    }),
  );
  fixed.push(["unreadable", "x", randomUUID()]);
  for (let from = 0; from < fixed.length; from += 250)
    await sql(
      `INSERT INTO reports (id, organization, sealed, locked_expiry, version)
       SELECT value ->> 0, ?, 'x', value ->> 1, value ->> 2 FROM json_each(?)`,
      anna.organization,
      JSON.stringify(fixed.slice(from, from + 250)),
    );
  const fixedLeft = async () => (await sql("SELECT id FROM reports WHERE sealed = 'x'")).length;

  server.clearLogs();
  mailer.code = "E_INTERNAL_SERVER_ERROR";
  await worker.scheduled({ cron: "17 4 * * *" }); // nobody gets the news, so it has to come the next night
  mailer.code = null;
  // The bad row stays for repair. It doesn't hold up other rows in the same page.
  assert.equal((await sql("SELECT 1 FROM sessions WHERE expires = 1")).length, 0);
  assert.equal(await fixedLeft(), 1_000);
  await sql("DELETE FROM reports WHERE id = 'unreadable'");
  const before = sent.length;
  await worker.scheduled({ cron: "17 4 * * *" });
  assert.equal(await fixedLeft(), 999);
  await sql("DELETE FROM reports WHERE sealed = 'x'");
  const news = sent.slice(before).find(({ to }) => to === anna.email)!;
  assert.equal(news.subject, "Nya rapporter i Uhoh"); // the language that Anna logged in with
  assert.equal((await sql("SELECT 1 FROM sessions WHERE expires = 1")).length, 0);
  assert.equal((await sql("SELECT 1 FROM organizations WHERE has_news = 1")).length, 0);
  assert.deepEqual(
    (await sql("SELECT id FROM organizations")).map(({ id }) => id).sort(),
    [anna.organization, bo.organization, unfinished].sort(),
  );
  assert.ok((await listOf(anna)).reports.length > 0);

  const lines = server.getLogs().map(({ message }) => message);
  const ours = lines.filter((line) => line.startsWith("{"));
  assert.ok(ours.some((line) => line.includes("sys_crash")));
  assert.ok(ours.some((line) => line.includes("nightly_partial")));
  assert.ok(ours.some((line) => line.includes("nightly_done")));
  assert.ok(!ours.some((line) => line.includes("@")));
});

test("the night keeps a report that was reopened after the expiry check began", async () => {
  const { id } = await send(anna);
  assert.equal(await change(anna, id, null, true), 204);
  const past = await lock({ SECRET }, "2020-01-01", lockContextOf.expiry(id));
  await sql("UPDATE reports SET locked_expiry = ? WHERE id = ?", past, id);
  const page = await sql<Parameters<typeof removeExpired>[1][number]>(
    "SELECT id, version, locked_expiry AS locked FROM reports WHERE id = ?",
    id,
  );
  assert.equal(await change(anna, id, page[0].version, false), 204);
  await removeExpired({ DB: env.DB, SECRET } as Env, page);
  const [kept] = await sql("SELECT version FROM reports WHERE id = ?", id);
  assert.ok(kept);
  assert.notEqual(kept.version, page[0].version);
});

test("a report that comes during an email gets its own email the next night", async () => {
  const night = () => worker.scheduled({ cron: "17 4 * * *" });
  await send(anna);
  const before = emailsTo(anna.email).length;
  const { promise, resolve } = Promise.withResolvers<void>();
  mailer.wait = promise;
  const sending = night();
  try {
    await waitFor(() => emailsTo(anna.email)[before]);
    assert.equal((await sendNew(anna)).status, 204);
  } finally {
    mailer.wait = null;
    resolve();
    await sending;
  }
  assert.equal(emailsTo(anna.email).length, before + 1);
  await night();
  assert.equal(emailsTo(anna.email).length, before + 2);
  await night();
  assert.equal(emailsTo(anna.email).length, before + 2);
});

test("one unreadable contact leaves news pending without blocking other managers", async (t) => {
  const { organization } = anna;
  const [{ id, contact }] = await sql(
    "SELECT id, locked_contact AS contact FROM managers WHERE organization = ?",
    organization,
  );
  for (const whose of [anna, bo]) await playTerms(t, whose, earlier); // so there is something to tell
  await send(anna);
  await send(bo);
  await sql("UPDATE managers SET locked_contact = 'x' WHERE id = ?", id);
  await sql("UPDATE managers SET has_notice = 1");
  await worker.scheduled({ cron: "17 4 * * *" });
  assert.equal(await news.of(bo), 0);
  assert.deepEqual(await sql("SELECT id FROM managers WHERE has_notice = 1"), [{ id }]);
  await sql("UPDATE managers SET has_notice = 0");
  await sql("UPDATE managers SET locked_contact = ? WHERE id = ?", contact, id);
  assert.equal(await news.of(anna), 1);
});

test("new terms go once to those who haven't accepted them, and again the next night if it fails", async (t) => {
  const night = () => worker.scheduled({ cron: "17 4 * * *" });
  const before = sent.length;
  const notices = () =>
    sent.slice(before).filter(({ subject }) => /Nytt avtal|New agreement/.test(subject));
  await playTerms(t, anna, earlier); // and Bo's organization has accepted them
  await sql("UPDATE managers SET has_notice = 1");
  server.clearLogs();
  mailer.code = "E_INTERNAL_SERVER_ERROR";
  await night();
  mailer.code = null;
  await night();
  await night();
  assert.deepEqual(
    notices().map(({ to }) => to),
    [anna.email, anna.email],
  );
  const { text } = notices()[1];
  for (const words of [sv.NewTerms.news, "uhoh.test/terms", "uhoh.test/manager"])
    assert.ok(text.includes(words), words);
  assert.deepEqual(
    logged("terms_waiting").map(({ organizations }) => organizations),
    [1, 1],
  );
});

test("emails say nothing about reports, and one that fails is logged without the address", async () => {
  for (const { from, html, text } of sent) {
    assert.deepEqual(from, { name: "Uhoh", email: sender });
    assert.equal(html, undefined); // where a picture could tell who opens it
    assert.doesNotMatch(text, /https?:|cable|kitchen/i);
  }

  await sql("DELETE FROM login_codes");
  server.clearLogs();
  mailer.code = "E_RECIPIENT_SUPPRESSED"; // and a message with the address: see mailer.ts
  await askForCode(anna.email);
  const failed = await waitFor(() =>
    server.getLogs().find(({ message }) => message.includes("mail_fail")),
  ).finally(() => (mailer.code = null));
  assert.deepEqual(JSON.parse(failed.message), {
    event: "mail_fail",
    code: "E_RECIPIENT_SUPPRESSED",
  });
});

// Real reports are refused then too, so it is worth an alert, like a full list. A new organization, so that nothing has
// counted against its minute yet. 130, so that some are refused even if a new minute starts meanwhile.
test("the local rate limiter refuses excess reports and logs an error for each", async () => {
  const ylva = await start("ylva@example.com");
  const { organization } = ylva;
  const minute = () => Math.floor(Date.now() / 60_000);
  const first = minute();
  server.clearLogs();
  const statuses = await Promise.all(
    Array.from({ length: 130 }, async () => (await send(ylva)).status),
  );
  const refused = statuses.filter((status) => status === 429).length;
  const saved = (await listOf(ylva)).reports.length;
  assert.equal(saved, 130 - refused);
  // Each counts once or twice, up to 60 a minute. When all come at once, some count and are refused all the same.
  assert.ok(saved > 10 && saved < 60 * (minute() - first + 1), `${saved} saved`);
  const lines = server.getLogs().filter(({ message }) => message.includes("rate_limit"));
  assert.deepEqual(
    lines.map(({ level, message }) => [level, JSON.parse(message)]),
    Array(refused).fill([
      "error",
      { event: "excess_rate_limit_exceeded", at: "reports", organization },
    ]),
  );

  // One that can't wait is counted apart, or it would show a manager that others have sent some that wait.
  assert.equal((await sendNew(ylva, { isUrgent: true })).status, 204);
});
