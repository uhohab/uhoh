import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { tellAll } from "./changes.ts";
import { check, is } from "./check.ts";
import { contactsOf, openContacts } from "./contacts.ts";
import { DAY } from "./day.ts";
import type { App } from "./env.ts";
import { log, logCrash, who } from "./log.ts";
import { requireNewLogin } from "./login.ts";
import { hash, newToken } from "./secrets.ts";
import { activeLogin, activeOrganization, sql } from "./sql.ts";

export const INVITE_LASTS = 7 * DAY;

// Managers and open invites together, for each organization. Each manager gets an email when there is something new,
// and we can only send so many.
const MOST_PLACES = 50;

// Who the managers are. They all have the same rights.
const managers = new Hono<App>();

managers.get("/managers", async (c) => {
  const { id: me, organization } = c.var.manager;
  const list = await openContacts(c.env, await contactsOf(c.env, organization).all());
  return c.json(list.map(({ id, email }) => ({ id, email, isYou: id === me })));
});

// Ends their login too, and all open invites, as they may have one for themselves. Nobody can remove themselves, and
// whoever asks must still be a manager when it happens, so there is always someone left. All of them get an email.
managers.delete("/managers/:id", check("param", { id: is.id }), async (c) => {
  const { id } = c.req.valid("param");
  const { id: me, organization, session } = c.var.manager;
  if (id === me) throw new HTTPException(403, { message: "You can’t remove yourself" });
  requireNewLogin(c);
  // The manager_removed trigger cancels invites in this same statement.
  const [before, { meta }] = await c.env.DB.batch([
    contactsOf(c.env, organization),
    sql(
      c.env,
      `DELETE FROM managers WHERE id = ? AND organization = ${activeOrganization}`,
      id,
      session,
      Date.now(),
    ),
  ]);
  if (!meta.changes) throw new HTTPException(404, { message: "No such manager" });
  log.info("user_deleted", { ...who(c.var.manager), removed: id });
  c.executionCtx.waitUntil(tellAll(c.env, "removal", c.var.manager, id, before).catch(logCrash));
  return c.body(null, 204);
});

// The invites that nobody has used yet. We don't know whom they are for, only who made them: `by` is that manager's
// email address, or null if it was us.
type Invite = { id: string; expires: number; made_by: string | null };
managers.get("/invites", async (c) => {
  const { organization } = c.var.manager;
  const [people, open] = await c.env.DB.batch([
    contactsOf(c.env, organization),
    sql(
      c.env,
      `SELECT token_hash AS id, expires, made_by FROM invites
       WHERE organization = ? AND expires > ? ORDER BY expires`,
      organization,
      Date.now(),
    ),
  ]);
  const contacts = await openContacts(c.env, people);
  return c.json(
    (open.results as Invite[]).map(({ id, expires, made_by }) => ({
      id,
      by: contacts.find((contact) => contact.id === made_by)?.email ?? null,
      made: expires - INVITE_LASTS,
    })),
  );
});

// Whoever has the token can become a manager, once. It is saved only if the one who asks still is a manager at that
// moment. Otherwise someone who is being removed could keep an invite that was on its way, and come back with it. The
// others get an email when it is used, and it says who made it.
managers.post("/invites", async (c) => {
  requireNewLogin(c);
  const { session } = c.var.manager;
  const token = newToken();
  const id = hash(token);
  const now = Date.now();
  const [{ meta }, after] = await c.env.DB.batch([
    sql(
      c.env,
      `INSERT INTO invites (token_hash, organization, expires, made_by)
       SELECT ?, organization, ?, managers.id ${activeLogin}
       AND (SELECT count(*) FROM managers AS one WHERE one.organization = managers.organization)
         + (SELECT count(*) FROM invites
            WHERE invites.organization = managers.organization AND invites.expires > ?) < ?`,
      id,
      now + INVITE_LASTS,
      session,
      now,
      now,
      MOST_PLACES,
    ),
    sql(c.env, `SELECT 1 ${activeLogin}`, session, now),
  ]);
  if (!meta.changes) {
    if (!after.results.length) throw new HTTPException(401, { message: "Log in first" });
    log.warn("excess_rate_limit_exceeded", { at: "invites", ...who(c.var.manager) });
    throw new HTTPException(429, { message: "No room for more managers" });
  }
  log.info("invite_created", who(c.var.manager));
  return c.json({ id, token }, 201);
});

// For a link that went to the wrong person. It takes a new login, or whoever found an old one could keep someone from
// getting back in.
managers.delete("/invites/:id", check("param", { id: is.hash }), async (c) => {
  requireNewLogin(c);
  const { meta } = await sql(
    c.env,
    `DELETE FROM invites WHERE token_hash = ? AND organization = ${activeOrganization}`,
    c.req.valid("param").id,
    c.var.manager.session,
    Date.now(),
  ).run();
  if (!meta.changes) throw new HTTPException(404, { message: "No such invite" });
  log.info("invite_removed", who(c.var.manager));
  return c.body(null, 204);
});

export default managers;
