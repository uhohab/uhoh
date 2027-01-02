// The managers see new reports the next morning, all together. Until then nothing may tell them that there is one. Only
// those that can't wait show at once.
import type { D1PreparedStatement } from "@cloudflare/workers-types";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { today as todayInSweden } from "../../lib/day.ts";
import { today } from "../day.ts";
import { lockContact } from "../contacts.ts";
import type { Env } from "../env.ts";
import app from "../index.ts";
import { countReports } from "../nightly.ts";
import { mostWaiting } from "../phone.ts";
import { lock, lockContextOf, newToken } from "../secrets.ts";
import {
  anna,
  bo,
  call,
  change,
  emailsTo,
  env,
  listOf,
  logged,
  mailer,
  news,
  removeReport,
  SECRET,
  seenWith,
  sendNew,
  server,
  sql,
  type Started,
  waitFor,
  worker,
} from "./helpers.ts";

const nightTo = (day: string) =>
  worker.scheduled({ cron: "17 4 * * *", scheduledTime: new Date(`${day}T04:17:00Z`) });
const shownTo = async (whose: Started) => (await listOf(whose)).reports.map(({ id }) => id).sort();

// All that a manager can ask for, and what whoever has the sticker gets. The managers have that too.
const pages = app.routes
  .filter(({ method, path }) => method === "GET" && path.startsWith("/api/manager/"))
  .map(({ path }) => path.replace("/api/", ""));
const seenBy = async (manager: Started) => {
  const seen = [];
  for (const ask of [() => seenWith(manager), ...pages.map((page) => () => call(page, manager))]) {
    const answer = await ask();
    assert.equal(answer.status, 200);
    seen.push(await answer.text()); // at once: the test server can throw away an answer that waits
  }
  return seen;
};

test("nothing shows the managers that there is a new report before the next morning", async () => {
  assert.ok(pages.includes("manager/reports"));
  const before = await seenBy(anna);
  const emails = emailsTo(anna.email).length;
  const { id, status } = await sendNew(anna, { date: "2026-12-28" });
  assert.equal(status, 204);
  assert.deepEqual(await seenBy(anna), before);

  // Not even someone who knows its ID gets another answer than for one that isn't there.
  for (const one of [id, randomUUID()]) {
    assert.equal(await change(anna, one, null), 409);
    assert.equal(await removeReport(anna, one, null), 409);
  }
  await nightTo("2026-12-28");
  assert.deepEqual(await seenBy(anna), before);
  assert.equal(emailsTo(anna.email).length, emails);

  await nightTo("2026-12-29");
  assert.deepEqual(await shownTo(anna), [id]);
  assert.equal(emailsTo(anna.email).length, emails + 1);
  assert.equal(await change(anna, id, null), 204);
});

// A manager has the sticker too, and can send as many as there is room for. So the answer to one that shows at once may
// not depend on those that wait.
test("not even a list that is almost full shows that a report waits", async () => {
  const ids = Array.from({ length: 4_999 }, () => randomUUID());
  for (let from = 0; from < ids.length; from += 1_000)
    await sql(
      "INSERT INTO reports (id, organization, sealed) SELECT value, ?, 'x' FROM json_each(?)",
      bo.organization,
      JSON.stringify(ids.slice(from, from + 1_000)),
    );
  const tryOne = async () => {
    const { id, status } = await sendNew(bo, { isUrgent: true });
    if (status === 204) assert.equal(await removeReport(bo, id, null), 204);
    return status;
  };
  assert.equal(await tryOne(), 204);
  assert.equal((await sendNew(bo)).status, 204); // somebody else, who chose to wait
  assert.equal(await tryOne(), 204);
  await sql("DELETE FROM reports");

  // And someone who counts how many that wait they get in doesn't know how many there is room for.
  const eachDay = (whose: Started, secret = SECRET) =>
    Array.from({ length: 200 }, (_, i) =>
      mostWaiting({ SECRET: secret } as Env, whose.organization, today(i)),
    );
  const most = eachDay(bo);
  assert.ok(Math.min(...most) > 4_000 && Math.max(...most) <= 5_000);
  assert.ok(new Set(most).size > 150);
  assert.deepEqual(eachDay(bo), most);
  for (const others of [eachDay(anna), eachDay(bo, newToken())]) assert.notDeepEqual(others, most);
});

test("all from the same day show together, and one from the day after waits for its own morning", async () => {
  const ids = Array.from({ length: 1_001 }, () => randomUUID()).sort(); // more than the night takes at a time
  const reports = await Promise.all(
    ids.map(async (id) => [id, await lock({ SECRET }, "2026-12-28", lockContextOf.day(id))]),
  );
  for (let from = 0; from < reports.length; from += 250)
    await sql(
      `INSERT INTO reports (id, organization, sealed, locked_day, written)
       SELECT value ->> 0, ?, 'x', value ->> 1, NULL FROM json_each(?)`,
      bo.organization,
      JSON.stringify(reports.slice(from, from + 250)),
    );
  const { id } = await sendNew(bo, { date: "2026-12-29" });
  await nightTo("2026-12-29");
  assert.deepEqual(await shownTo(bo), ids);
  const waiting = await sql("SELECT id FROM reports WHERE written IS NULL"); // those have a limit of their own
  assert.deepEqual(waiting, [{ id }]);
  await nightTo("2026-12-30");
  assert.deepEqual(await shownTo(bo), [...ids, id].sort());
  await sql("DELETE FROM reports");
});

// Otherwise someone who reports while they are abroad could stand out, and so could whoever works at night. The work of
// the night has to come after a day is over, or it would show only some of its reports.
test("a report has the day in Sweden from four in the morning, wherever the phone is", (t) => {
  const { TZ } = process.env;
  t.after(() => (TZ === undefined ? delete process.env.TZ : (process.env.TZ = TZ)));
  for (const place of ["America/Los_Angeles", "Asia/Tokyo"]) {
    process.env.TZ = place;
    for (const [now, day] of [
      ["2026-12-29T02:59:00Z", "2026-12-28"],
      ["2026-12-29T03:01:00Z", "2026-12-29"],
      ["2026-12-29T04:17:00Z", "2026-12-29"], // when the night's work runs, and in the summer
      ["2026-07-29T01:59:00Z", "2026-07-28"],
      ["2026-07-29T02:01:00Z", "2026-07-29"],
      ["2026-07-29T04:17:00Z", "2026-07-29"],
    ]) {
      t.mock.timers.enable({ apis: ["Date"], now: Date.parse(now) });
      assert.equal(todayInSweden(), day, place);
      t.mock.timers.reset();
    }
  }
});

test("a phone with the wrong date can't hide its report, or make it show at once", async () => {
  const old = await sendNew(bo, { date: "1999-12-31" });
  const late = await sendNew(bo, { date: "2999-12-31" });
  assert.deepEqual([old.status, late.status], [204, 204]);
  assert.deepEqual(await shownTo(bo), []);
  await nightTo(today());
  assert.deepEqual(await shownTo(bo), [old.id]);
  await nightTo(today(1));
  assert.deepEqual(await shownTo(bo), [old.id, late.id].sort());
  await sql("DELETE FROM reports");
});

test("a report shows even if nothing opens its day, and the log says that something is wrong", async () => {
  const { id } = await sendNew(bo);
  await sql("UPDATE reports SET locked_day = 'x' WHERE id = ?", id);
  server.clearLogs();
  await nightTo("2026-12-28");
  assert.deepEqual(await shownTo(bo), [id]);
  assert.equal(logged("nightly_partial").length, 1);
});

test("one that can't wait shows at once, with an email, and gives nothing else away", async () => {
  const waiting = await sendNew(anna);
  const before = emailsTo(anna.email).length;
  const revisionOf = async () =>
    (await (await call("manager/reports", anna)).json<{ revision: string }>()).revision;
  const revision = await revisionOf();
  const { id, status } = await sendNew(anna, { isUrgent: true });
  assert.equal(status, 204);
  const shown = await shownTo(anna);
  assert.ok(shown.includes(id));
  assert.ok(!shown.includes(waiting.id));
  assert.notEqual(await revisionOf(), revision); // or a file that is being saved could miss it
  await waitFor(() => emailsTo(anna.email).length === before + 1);
  assert.match(emailsTo(anna.email).at(-1)!.subject, /(can’t wait|kan vänta)$/);
  await waitFor(async () => (await news.of(anna)) === 0);

  // The phone tries again if the answer got lost. That gives no second email, and neither does the night.
  assert.equal((await sendNew(anna, { id, isUrgent: true })).status, 204);
  await nightTo("2026-12-28");
  assert.equal(emailsTo(anna.email).length, before + 1);
  await sql("DELETE FROM reports");
  await news.forget(anna);
});

// The first email can take a while. If a second report came meanwhile, and nobody has heard of that one, the night has to
// tell them.
test("an email that is late doesn't hide that there is something newer", async () => {
  const before = emailsTo(bo.email).length;
  let arrive!: () => void;
  mailer.wait = new Promise<void>((resolve) => (arrive = resolve));
  await sendNew(bo, { isUrgent: true });
  await waitFor(() => emailsTo(bo.email).length === before + 1); // on its way
  await sql("UPDATE organizations SET alerted = 50 WHERE id = ?", bo.organization);
  server.clearLogs();
  await sendNew(bo, { isUrgent: true });
  await waitFor(() => logged("excess_rate_limit_exceeded").length === 1);
  arrive();
  mailer.wait = null;
  await new Promise((resolve) => setTimeout(resolve, 300)); // time enough to say that there is nothing new
  assert.equal(await news.of(bo), 1);
  await nightTo("2026-12-28");
  assert.equal(emailsTo(bo.email).length, before + 2);
  await sql("DELETE FROM reports");
});

test("with many managers there is still room for five reports a day", async (t) => {
  const count = 19; // and Bo
  await sql(
    `INSERT INTO managers (id, organization, email_hash, locked_contact)
     SELECT 'extra ' || value, ?, 'extra ' || value, 'x' FROM json_each(?)`,
    bo.organization,
    JSON.stringify(Array.from({ length: count }, (_, i) => i)),
  );
  t.after(() => sql("DELETE FROM managers WHERE id LIKE 'extra %'"));
  for (const manager of await sql<{ id: string }>(
    "SELECT id FROM managers WHERE id LIKE 'extra %'",
  ))
    await sql(
      "UPDATE managers SET locked_contact = ? WHERE id = ?",
      await lockContact(
        { SECRET } as Env,
        { email: `${manager.id.replace(" ", "")}@example.com`, language: "en" },
        manager.id,
      ),
      manager.id,
    );
  const before = emailsTo(bo.email).length;
  server.clearLogs();
  for (let sent = 1; sent <= 5; sent++) {
    await sendNew(bo, { isUrgent: true });
    await waitFor(() => emailsTo(bo.email).length === before + sent);
  }
  await sendNew(bo, { isUrgent: true });
  await waitFor(() => logged("excess_rate_limit_exceeded").length === 1);
  assert.equal(emailsTo(bo.email).length, before + 5);
  await sql("DELETE FROM reports");
  await sql("UPDATE organizations SET alerted = 0, has_news = 0 WHERE id = ?", bo.organization);
});

test("with too many in a day they still show, and the night tells about them", async () => {
  await sql("UPDATE organizations SET alerted = 50 WHERE id = ?", bo.organization);
  const before = emailsTo(bo.email).length;
  server.clearLogs();
  const { id } = await sendNew(bo, { isUrgent: true });
  assert.deepEqual(await shownTo(bo), [id]);
  await waitFor(() => logged("excess_rate_limit_exceeded").length === 1);
  const [{ level, at }] = logged("excess_rate_limit_exceeded");
  assert.deepEqual([level, at], ["error", "urgent"]);
  assert.equal(emailsTo(bo.email).length, before);
  await nightTo("2026-12-28");
  assert.equal(emailsTo(bo.email).length, before + 1);
  const [{ alerted }] = await sql(
    "SELECT alerted FROM organizations WHERE id = ?",
    bo.organization,
  );
  assert.equal(alerted, 0);
  await sql("DELETE FROM reports");
});

// Everyone who works there may have seen who scanned the sticker. If the counts followed each day, they would show that
// somebody reported something then.
test("everyone who scans sees how many are open, fixed and deleted, but only from the next Monday", async () => {
  await sql("DELETE FROM reports");
  await sql("UPDATE organizations SET deleted = 0, gone = 0");
  const counts = async (whose: Started) =>
    (await (await seenWith(whose)).json<{ counts: Record<string, number> }>()).counts;
  await nightTo("2026-12-21"); // a Monday
  const nothing = { open: 0, fixed: 0, deleted: 0 };
  assert.deepEqual(await counts(anna), nothing);

  const send = async (date: string, isUrgent = false) =>
    (await sendNew(anna, { date, isUrgent })).id;
  await send("2026-12-21");
  const [fixed, reopened, old, junk] = [
    await send("2026-12-21", true),
    await send("2026-12-21", true),
    await send("2026-12-21", true),
    await send("2026-12-21", true),
  ];
  const versionOf = async (id: string) =>
    (await listOf(anna)).reports.find((report) => report.id === id)!.version;
  for (const id of [fixed, reopened, old]) assert.equal(await change(anna, id, null, true), 204);
  assert.equal(await change(anna, reopened, await versionOf(reopened)), 204);
  assert.equal(await removeReport(anna, junk, null), 204);
  await sql(
    "UPDATE reports SET locked_expiry = ? WHERE id = ?",
    await lock({ SECRET }, "2020-01-01", lockContextOf.expiry(old)),
    old,
  );
  for (const day of ["22", "23", "27"]) {
    await nightTo(`2026-12-${day}`);
    assert.deepEqual(await counts(anna), nothing);
  }
  assert.equal((await listOf(anna)).reports.length, 3); // the old one is gone, and still counts as fixed
  await send("2026-12-28"); // waits for Tuesday

  await nightTo("2026-12-28");
  assert.deepEqual(await counts(anna), { open: 2, fixed: 2, deleted: 1 });
  assert.deepEqual(await counts(bo), nothing);
  await sql("DELETE FROM reports");
});

// The database does one thing at a time, so everyone else waits meanwhile.
test("twice as many organizations take about twice as much to count, and not four times", async () => {
  const ids = Array.from({ length: 800 }, (_, i) => `MANY-${String(i).padStart(4, "0")}`);
  const readFor = async (some: string[]) => {
    await sql("DELETE FROM organizations WHERE id LIKE 'MANY-%'");
    await sql(
      "INSERT INTO organizations (id) SELECT value FROM json_each(?)",
      JSON.stringify(some),
    );
    const reports = await Promise.all(
      some.map(async (organization) => {
        const id = randomUUID();
        return [id, organization, await lock({ SECRET }, "2999-01-01", lockContextOf.expiry(id))];
      }),
    );
    for (let from = 0; from < reports.length; from += 200)
      await sql(
        `INSERT INTO reports (id, organization, sealed, locked_expiry)
         SELECT value ->> 0, value ->> 1, 'x', value ->> 2 FROM json_each(?)`,
        JSON.stringify(reports.slice(from, from + 200)),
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
    await countReports({ DB, SECRET } as unknown as Env, () => {}, "2026-12-28");
    const counted = await sql(
      "SELECT DISTINCT seen_open, seen_fixed FROM organizations WHERE id LIKE 'MANY-%'",
    );
    assert.deepEqual(counted, [{ seen_open: 0, seen_fixed: 1 }]);
    return read;
  };
  const [few, many] = [await readFor(ids.slice(0, 400)), await readFor(ids)];
  await sql("DELETE FROM organizations WHERE id LIKE 'MANY-%'");
  assert.ok(few > 400 && many < few * 2.5, `${few} and ${many} rows`);
});
