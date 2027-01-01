import { type Context, Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { check, is } from "./check.ts";
import { today } from "./day.ts";
import type { App } from "./env.ts";
import { log, who } from "./log.ts";
import { lock, lockContextOf } from "./secrets.ts";
import { activeOrganization, sql } from "./sql.ts";

const KEEP_FIXED = 365; // days that a fixed report is kept after the last change
const PAGE_SIZE = 50; // under 3 MB even with the longest reports and comments allowed in check.ts
const MOST_AT_ONCE = 100; // to delete

// What the managers of one organization can write in all: comments and public notes, for 5,000 reports with 4 kB each.
// The reports themselves have a limit of their own, in phone.ts, so comments never keep new reports out. The whole
// database holds 10 GB.
const MOST_BYTES = 20_000_000;

// What managers do with the reports. The organization is part of every question to the database, so nobody can
// reach another organization's. A report with a `locked_day` is too new for them to see, so to them it isn't there: a
// new question needs that too.
//
// The database does one thing at a time, and anyone can sign up. So no request may be heavy, or one manager could make
// everyone else wait by sending it over and over.
const reports = new Hono<App>();

// Read one extra to see whether there is another page. The ids never change, so deleting a report on a page
// already read doesn't skip one on the next page.
type Row = { id: string; sealed: string; state: string | null; version: string | null };
reports.get("/reports", check("query", { after: is.id.optional() }), async (c) => {
  const { organization } = c.var.manager;
  const { after = "" } = c.req.valid("query");
  const [page, counted] = await c.env.DB.batch([
    sql(
      c.env,
      `SELECT id, sealed, sealed_state AS state, version FROM reports INDEXED BY shown_of
       WHERE organization = ? AND locked_day IS NULL AND id > ? ORDER BY id LIMIT ?`,
      organization,
      after,
      PAGE_SIZE + 1,
    ),
    sql(
      c.env,
      "SELECT deleted, public_key AS publicKey, reports_version AS revision FROM organizations WHERE id = ?",
      organization,
    ),
  ]);
  const reports = (page.results as Row[]).slice(0, PAGE_SIZE);
  const next = page.results.length > PAGE_SIZE ? reports.at(-1)!.id : null;
  return c.json({ organization, reports, next, ...(counted.results[0] as object) });
});

// Match both the report the editor saw and the key it will use. A key reset leaves report versions alone.
const expected = { version: is.id.nullable(), publicKey: is.publicKey };
const current = `id = ? AND locked_day IS NULL AND version IS ? AND organization = (
  SELECT id FROM organizations WHERE public_key = ? AND id = ${activeOrganization}
)`;
type Saving = { param: { id: string }; json: { version: string | null; publicKey: string } };
function currentValues(c: Context<App, string, { out: Saving }>) {
  const { version, publicKey } = c.req.valid("json");
  return [c.req.valid("param").id, version, publicKey, c.var.manager.session, Date.now()];
}

// The server can't see what has changed. It only has to know whether the report is fixed, to remove it a year
// later. `note` is the public note, or null when nobody should see one. Phones show it as something that has been
// fixed, so a report that isn't can't have one. `version` is the one that the manager saw: if another manager was
// faster, nothing is saved.
//
// When the organization has no room left, only what doesn't make a report bigger is saved. It is an error, as for the
// phones: we have to help them clean up.
reports.put(
  "/reports/:id",
  check("param", { id: is.id }),
  check("json", {
    state: is.state,
    note: is.note.nullable(),
    fixed: is.yesOrNo,
    ...expected,
  }),
  async (c) => {
    const { id } = c.req.valid("param");
    const { state, note, fixed } = c.req.valid("json");
    if (note && !fixed) throw new HTTPException(400, { message: "Not fixed" });
    const bytes = state.length + (note?.length ?? 0);
    const [{ meta }, after] = await c.env.DB.batch([
      sql(
        c.env,
        `UPDATE reports
         SET sealed_state = ?, sealed_note = ?, written = ?, locked_expiry = ?, version = ?
         WHERE ${current} AND (? <= written OR ? - written + (
           SELECT total(other.written) FROM reports AS other INDEXED BY written_of
           WHERE other.organization = reports.organization
         ) <= ?)`,
        state,
        note,
        bytes,
        await lock(c.env, fixed ? today(KEEP_FIXED) : null, lockContextOf.expiry(id)),
        crypto.randomUUID(),
        ...currentValues(c),
        bytes,
        bytes,
        MOST_BYTES,
      ),
      sql(c.env, `SELECT 1 FROM reports WHERE ${current}`, ...currentValues(c)),
    ]);
    if (!meta.changes) {
      if (!after.results.length)
        throw new HTTPException(409, { message: "The report has changed" });
      log.error("excess_rate_limit_exceeded", { at: "comments", ...who(c.var.manager) });
      throw new HTTPException(429, { message: "No room for more comments" });
    }
    log.info("report_changed", who(c.var.manager));
    return c.body(null, 204);
  },
);

// The reports go and the count goes up, both or neither. There can be many at once, as someone with the sticker can fill
// the list with junk. Those that another manager has changed meanwhile stay, and then the answer says so.
reports.delete(
  "/reports",
  check("json", {
    publicKey: is.publicKey,
    reports: z
      .array(z.strictObject({ id: is.id, version: is.id.nullable() }))
      .min(1)
      .max(MOST_AT_ONCE),
  }),
  async (c) => {
    const { publicKey, reports: chosen } = c.req.valid("json");
    const { organization, session } = c.var.manager;
    const found = `FROM reports WHERE locked_day IS NULL AND organization = (
        SELECT id FROM organizations WHERE public_key = ? AND id = ${activeOrganization}
      ) AND id IN (
        SELECT saved.id FROM json_each(?) AS one JOIN reports AS saved ON saved.id = one.value ->> 'id'
        WHERE saved.version IS one.value ->> 'version'
      )`;
    const values = [publicKey, session, Date.now(), JSON.stringify(chosen)];
    const [, removed] = await c.env.DB.batch([
      sql(
        c.env,
        `UPDATE organizations SET deleted = deleted + (SELECT count(*) ${found}) WHERE id = ?`,
        ...values,
        organization,
      ),
      sql(c.env, `DELETE ${found} RETURNING id`, ...values),
    ]);
    const count = removed.results.length; // not meta.changes, which also counts what the triggers do
    if (count) log.info("report_deleted", { ...who(c.var.manager), count });
    if (count < new Set(chosen.map(({ id }) => id)).size)
      throw new HTTPException(409, { message: "Some reports changed or are missing" });
    return c.body(null, 204);
  },
);

export default reports;
