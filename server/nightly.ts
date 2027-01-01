import type { D1Result } from "@cloudflare/workers-types";
import { contactsOf, openContacts } from "./contacts.ts";
import { dayOf, today } from "./day.ts";
import type { Env } from "./env.ts";
import { log, logCrash } from "./log.ts";
import { sendNews, sendNotice } from "./mail.ts";
import { moveToNewest } from "./relock.ts";
import { lockContextOf, unlock } from "./secrets.ts";
import { sql } from "./sql.ts";
import { isCurrent, openTerms } from "./terms.ts";
import { CHALLENGE_LASTS } from "./webauthn.ts";

const AT_A_TIME = 1_000; // reports, as Cloudflare refuses an answer from the database that is too big
const LARGE = 1_000; // MB. The database holds 10,000, and when it is full nobody can report anything

// Runs early every morning: see "triggers" in wrangler.jsonc. If one part fails, the others are still done. New reports
// come first, before the emails about them. The fixed ones come late: that part takes longer the more of them there
// are, and if it is ever cut off, the logins and the emails are done already.
//
// `scheduledTime` is when it was set to run. So a test, or your own computer, can play the morning of another day.
export type Problem = (error?: unknown) => void;
export async function nightly(env: Env, scheduledTime: number) {
  let failed = false;
  const problem: Problem = (error) => {
    failed = true;
    if (error) logCrash(error as Error); // mail failures are already logged
  };
  const morning = dayOf(scheduledTime);
  const tasks = [
    showReports,
    removeOld,
    sendNotices,
    tellManagers,
    removeFixed,
    moveToNewest,
    measure,
  ];
  for (const task of tasks) await task(env, problem, morning).catch(problem);
  if (failed) log.warn("nightly_partial");
  else log.info("nightly_done");
}

// All reports from the days before this one show together, except those that couldn't wait and show already. If each
// showed when it came in, a manager who keeps looking could see when that was, and perhaps guess who sent it. This has to
// run when the day before is over in Sweden, and that is at four in the morning: see lib/day.ts.
const showReports = (env: Env, problem: Problem, morning: string) =>
  eachPage(env, "locked_day", async (reports) => {
    const ready: string[] = [];
    for (const { id, locked } of reports) {
      const day = await unlock<string>(env, locked, lockContextOf.day(id)).catch(problem);
      if (!day || day < morning) ready.push(id); // if nothing opens the day, the report would never show otherwise
    }
    await sql(
      env,
      "UPDATE reports SET locked_day = NULL, written = 0 WHERE id IN (SELECT value FROM json_each(?))",
      JSON.stringify(ready),
    ).run();
  });

// The reports that have something in `column`, which only the server's secret opens. So each one has to be looked at.
type Row = { id: string; version: string | null; locked: string };
async function eachPage(env: Env, column: string, look: (reports: Row[]) => Promise<void>) {
  let last = ""; // the last one that has been looked at: they come in the order of their ids
  let found: D1Result<Row>;
  do {
    found = await sql(
      env,
      `SELECT id, version, ${column} AS locked FROM reports
       WHERE ${column} IS NOT NULL AND id > ? ORDER BY id LIMIT ?`,
      last,
      AT_A_TIME,
    ).all<Row>();
    await look(found.results);
    last = found.results.at(-1)?.id as string;
  } while (found.results.length === AT_A_TIME);
}

// What we no longer need can't be stolen. The codes have to go every night: they count towards the day's limit. So do
// the counts of emails to all managers at once: see changes.ts and urgent.ts.
async function removeOld(env: Env) {
  const now = Date.now();
  await env.DB.batch([
    sql(env, "DELETE FROM login_codes WHERE expires < ?", now),
    sql(env, "DELETE FROM sessions WHERE min(expires, unused_until) < ?", now),
    sql(env, "DELETE FROM invites WHERE expires < ?", now),
    sql(env, "DELETE FROM departures WHERE expires <= ?", now),
    sql(env, "DELETE FROM messages WHERE day < ?", today()),
    sql(env, "UPDATE organizations SET told = 0, alerted = 0 WHERE told > 0 OR alerted > 0"),
    // It only stops what was signed just before it.
    sql(env, "UPDATE passkeys SET used = 0 WHERE used BETWEEN 1 AND ?", now - CHALLENGE_LASTS),
    // Someone signed up, and never got as far as a key. Without one there can't be any reports.
    sql(env, "DELETE FROM organizations WHERE public_key IS NULL AND unfinished_until <= ?", now),
  ]);
}

// One line each night shows how fast it grows. Above LARGE it is an error, so there is time to find out who fills it.
export async function measure(env: Env) {
  const { meta } = await sql(env, "SELECT 1").run();
  const megabytes = Math.ceil(meta.size_after / 1_000_000);
  log[megabytes > LARGE ? "error" : "info"]("database_size", { megabytes });
}

// Fixed reports that nobody has changed for a year.
const removeFixed = (env: Env, problem: Problem) =>
  eachPage(env, "locked_expiry", (reports) => removeExpired(env, reports, problem));

// A manager may have reopened or changed a report since we read this page. Only delete the version we checked.
export async function removeExpired(
  env: Env,
  reports: Row[],
  problem: (error: Error) => void = logCrash,
) {
  const expired: [string, string | null][] = [];
  for (const { id, version, locked } of reports) {
    const day = await unlock<string | null>(env, locked, lockContextOf.expiry(id)).catch(problem);
    if (day && day < today()) expired.push([id, version]);
  }
  if (!expired.length) return;
  await sql(
    env,
    `DELETE FROM reports WHERE (id, version) IN
     (SELECT value ->> 0, value ->> 1 FROM json_each(?))`,
    JSON.stringify(expired),
  ).run();
}

// That there are new terms to accept, to the managers that we have marked. Those where someone has done it already are
// left alone, so we can mark everyone once more to remind the rest. The log says how many organizations are left.
// Whoever it couldn't be sent to gets it the next night.
async function sendNotices(env: Env, problem: Problem) {
  const { results } = await sql(
    env,
    `SELECT id, locked_terms AS accepted FROM organizations
     WHERE id IN (SELECT organization FROM managers WHERE has_notice = 1)`,
  ).all<{ id: string; accepted: string | null }>();
  let left = 0;
  for (const { id, accepted } of results) {
    const terms = await openTerms(env, id, accepted).catch(problem);
    if (isCurrent(terms))
      await sql(env, "UPDATE managers SET has_notice = 0 WHERE organization = ?", id).run();
    else left++;
  }
  if (results.length) log.info("terms_waiting", { organizations: left });
  const pending = await sql(
    env,
    "SELECT id, locked_contact FROM managers WHERE has_notice = 1",
  ).all();
  for (const contact of await openContacts(env, pending, problem)) {
    if (await sendNotice(env, contact))
      await sql(env, "UPDATE managers SET has_notice = 0 WHERE id = ?", contact.id)
        .run()
        .catch(problem);
    else problem();
  }
}

// That new reports show. Where nobody could be reached, or if this stops halfway, they get it the next night.
async function tellManagers(env: Env, problem: Problem) {
  const { results } = await sql(env, "SELECT id FROM organizations WHERE has_news = 1").all<{
    id: string;
  }>();
  for (const { id } of results) {
    try {
      let isTold = false;
      const managers = await contactsOf(env, id).all();
      for (const contact of await openContacts(env, managers, problem)) {
        if (await sendNews(env, contact)) isTold = true;
        else problem();
      }
      if (isTold) await sql(env, "UPDATE organizations SET has_news = 0 WHERE id = ?", id).run();
    } catch (error) {
      problem(error);
    }
  }
}
