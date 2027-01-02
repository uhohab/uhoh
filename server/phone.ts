import { randomInt } from "node:crypto";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { check, is } from "./check.ts";
import { today } from "./day.ts";
import type { Env } from "./env.ts";
import { log, logCrash } from "./log.ts";
import { lock, lockContextOf, secretHash, unlock } from "./secrets.ts";
import { sql } from "./sql.ts";
import { tellUrgent } from "./urgent.ts";

// What everyone who scans the sticker can do, as long as we haven't shut their organization out. Nothing here looks at
// who they are: no login, no cookie and no address, not even to count reports.
//
// Everything they send is in the body, and never in the path. Cloudflare logs the path of each request and when it
// came, so an ID there would show when each report was sent. And the key works like a password here.
const phone = new Hono<{ Bindings: Env }>();

// Far more than anyone needs. It stops junk from filling the database for everyone, and from making a list too long to
// open. When it is full, real reports are refused too, so it is an error: we have to help them clean up.
//
// A manager has the sticker too, and can send junk just to see the answers. They must not show that somebody else has
// sent one that waits for the morning. So the ones that wait are counted apart: `written` is null for them. How many
// there is room for is a secret, or someone could count how many of their own get in. It stays the same all day, or
// they could try until they knew.
const MOST_REPORTS = 5_000;
export function mostWaiting(env: Env, organization: string, day = today()) {
  const random = Buffer.from(secretHash(env, `waiting ${organization} ${day}`), "base64url");
  return MOST_REPORTS - (random.readUInt32BE() % 1_000);
}
const numberOf = (which: string) => `(SELECT count(*) FROM reports INDEXED BY written_of
  WHERE organization = organizations.id AND written ${which})`;

const NOTES_PER_PAGE = 100;

const unknown = () => new HTTPException(404, { message: "Unknown code" });

// The public notes, which only the sticker opens, and how many reports were open, fixed and deleted last Monday: see
// nightly.ts. Never the reports.
//
// Only for whoever has the key in use, which is on the sticker, and never the key itself. Otherwise the ID alone would
// be enough to send reports, and it is no secret: it shows on every manager's screen.
//
// One question, so that no note is read for another key: the time that takes would show how many the ID has.
//
// `after` is where the page before ended. Counting from the start each time would take longer the more notes there are,
// and the database does one thing at a time: someone who asked over and over could make everyone wait. It is the ID of a
// report, so it is locked, and the phone only sends it back.
phone.post(
  "/notes",
  check("json", {
    organization: is.organization,
    publicKey: is.publicKey,
    after: is.after.optional(),
  }),
  async (c) => {
    const { organization, publicKey, after } = c.req.valid("json");
    const context = lockContextOf.page(organization);
    const last = after ? await unlock<string>(c.env, after, context).catch(() => null) : "";
    if (last === null) throw new HTTPException(400, { message: "Not valid" });
    // The outer row still gives the counts when the last note was removed between pages.
    const found = await sql(
      c.env,
      `SELECT seen_open AS open, seen_fixed AS fixed, seen_deleted AS deleted, (
         SELECT json_group_array(json_array(id, sealed_note)) FROM (
           SELECT id, sealed_note FROM reports INDEXED BY notes_of
           WHERE organization = organizations.id AND sealed_note IS NOT NULL AND id > ?
           ORDER BY id LIMIT ?
         )
       ) AS notes FROM organizations WHERE id = ? AND public_key = ? AND is_closed = 0`,
      last,
      NOTES_PER_PAGE + 1,
      organization,
      publicKey,
    ).first<{ open: number; fixed: number; deleted: number; notes: string }>();
    if (!found) throw unknown();
    const { open, fixed, deleted } = found;
    const rows: [id: string, note: string][] = JSON.parse(found.notes);
    const page = rows.slice(0, NOTES_PER_PAGE);
    const isLast = rows.length === page.length;
    const next = isLast ? undefined : await lock(c.env, page.at(-1)![0], context);
    return c.json({ counts: { open, fixed, deleted }, notes: page.map(([, note]) => note), next });
  },
);

// The phone makes the id. So if it sends the same report again because the answer got lost, there is still only
// one. A report locked with an old key is refused: it could be a key that nobody has any more.
//
// Check the key and the id before counting an attempt towards the rate limit at this Cloudflare location.
// Otherwise the organization ID alone would be enough to use it up. Simultaneous retries can still count
// more than once. We log a refusal as an error because it can keep real reports out too. One that waits counts once or
// twice, at random, and apart from the others: see MOST_REPORTS.
//
// If it `isUrgent` the managers see it at once, and get an email. Whoever sends it has chosen that, and has read that
// the time may give them away.
//
// Otherwise they see it the morning after `day`: see nightly.ts. That is the day in Sweden, the same as in the report. It
// never begins before the server's own: see lib/day.ts. So one that is later is wrong, and it can't hide the report.
phone.put(
  "/report",
  check("json", {
    organization: is.organization,
    id: is.id,
    publicKey: is.publicKey,
    sealed: is.report,
    day: is.day,
    isUrgent: is.yesOrNo,
  }),
  async (c) => {
    const { organization, id, publicKey, sealed, day, isUrgent } = c.req.valid("json");
    // Who has a report with this id: `holder`, or null. No row at all if the ID or the key isn't the one in use.
    const look = sql(
      c.env,
      `SELECT (SELECT organization FROM reports WHERE id = ?1) AS holder, reports_version AS revision
       FROM organizations WHERE id = ?2 AND public_key = ?3 AND is_closed = 0`,
      id,
      organization,
      publicKey,
    );
    type Found = { holder: string | null; revision: string | null };
    let found: Found | null | undefined = await look.first<Found>();
    const isNew = () => found && !found.holder;

    if (isNew()) {
      const key = `${organization} ${isUrgent ? "now" : "waits"}`;
      for (let times = isUrgent ? 1 : randomInt(1, 3); times > 0; times--) {
        const { success } = await c.env.REPORT_LIMIT.limit({ key });
        if (success) continue;
        log.error("excess_rate_limit_exceeded", { at: "reports", organization });
        throw new HTTPException(429, { message: "Too many reports. Wait a minute." });
      }
      const latest = today();
      const lockedDay = isUrgent
        ? null
        : await lock(c.env, day < latest ? day : latest, lockContextOf.day(id));
      const [saved, after] = await c.env.DB.batch([
        sql(
          c.env,
          `INSERT INTO reports (id, organization, sealed, locked_day, written)
           SELECT ?1, id, ?2, ?3, ?4 FROM organizations
           WHERE id = ?5 AND public_key = ?6 AND is_closed = 0 AND ${numberOf("IS NOT NULL")} < ?7
           AND (?3 IS NULL OR ${numberOf("IS NULL")} < ?8)
           ON CONFLICT DO NOTHING`,
          id,
          sealed,
          lockedDay,
          isUrgent ? 0 : null,
          organization,
          publicKey,
          MOST_REPORTS,
          mostWaiting(c.env, organization),
        ),
        look,
      ]);
      [found] = after.results as [Found?];
      if (isNew()) {
        log.error("excess_rate_limit_exceeded", { at: "full", organization });
        throw new HTTPException(429, { message: "No room for more reports" });
      }
      // Only for the one that was saved, and not when it is sent again.
      if (isUrgent && saved.meta.changes)
        c.executionCtx.waitUntil(tellUrgent(c.env, organization, found!.revision).catch(logCrash));
    }

    if (!found) throw unknown();
    // Another organization's. The phone's ids are random, so only someone who sends one on purpose gets here.
    if (found.holder !== organization)
      throw new HTTPException(409, { message: "That id is taken" });
    return c.body(null, 204); // it is saved, now or when it was sent before
  },
);

export default phone;
