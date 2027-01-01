import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { MOST_PASSKEYS } from "../lib/session.ts";
import { check, is } from "./check.ts";
import { countPasskey, logIfNoneLeft } from "./codes.ts";
import type { Contact } from "./contacts.ts";
import type { App, Login } from "./env.ts";
import { log, logCrash, who } from "./log.ts";
import { inBrowser, requireNewLogin } from "./login.ts";
import { sendAdded } from "./mail.ts";
import { lock, lockContextOf, unlock } from "./secrets.ts";
import { activeLogin, sql } from "./sql.ts";
import { readNew } from "./webauthn.ts";

// What a manager can log in with. They only see their own, and never which device it is: we don't save that. One for
// each device means that a lost phone doesn't lock them out.
const passkeys = new Hono<App>();

passkeys.get("/passkeys", async (c) => {
  const { id: manager, passkey } = c.var.manager;
  const { results } = await sql(
    c.env,
    "SELECT id, locked_made AS locked FROM passkeys WHERE manager = ?",
    manager,
  ).all<{ id: string; locked: string }>();
  const list = await Promise.all(
    results.map(async ({ id, locked }) => ({
      id,
      made: await unlock<number>(c.env, locked, lockContextOf.passkey(id)),
      isThis: id === passkey,
    })),
  );
  return c.json(list.sort((a, b) => a.made - b.made));
});

function noRoom(manager: Login) {
  log.warn("excess_rate_limit_exceeded", { at: "passkeys", ...who(manager) });
  return new HTTPException(429, { message: "No room for more passkeys" });
}

// It takes a new login, or whoever found an old one could keep a way in. The manager gets an email about it, in case it
// was somebody else all the same.
passkeys.post("/passkeys", inBrowser, check("json", { passkey: is.newPasskey }), async (c) => {
  requireNewLogin(c);
  const passkey = readNew(c.env, c.var.browser, c.req.valid("json").passkey);
  if (!passkey) throw new HTTPException(400, { message: "Not valid" });
  const { id, session } = c.var.manager;
  if (!(await countPasskey(c.env, id))) {
    await logIfNoneLeft(c.env);
    throw noRoom(c.var.manager);
  }
  const now = Date.now();
  const [saved, after] = await c.env.DB.batch([
    sql(
      c.env,
      `INSERT INTO passkeys (id, manager, public_key, locked_made)
         SELECT ?, managers.id, ?, ? ${activeLogin}
         AND (SELECT count(*) FROM passkeys WHERE manager = managers.id) < ?
         ON CONFLICT DO NOTHING
         RETURNING (SELECT locked_contact FROM managers WHERE id = manager) AS contact`,
      passkey.id,
      passkey.publicKey,
      await lock(c.env, now, lockContextOf.passkey(passkey.id)),
      session,
      now,
      MOST_PASSKEYS,
    ),
    sql(c.env, `SELECT 1 ${activeLogin}`, session, now),
  ]);
  const [added] = saved.results as [{ contact: string }?];
  if (!added) {
    if (!after.results.length) throw new HTTPException(401, { message: "Log in first" });
    throw noRoom(c.var.manager);
  }
  log.info("passkey_added", who(c.var.manager));
  c.executionCtx.waitUntil(
    unlock<Contact>(c.env, added.contact, lockContextOf.contact(id))
      .then((contact) => sendAdded(c.env, contact))
      .catch(logCrash),
  );
  return c.body(null, 204);
});

// Ends the logins with it too. Nobody can remove the one that they are logged in with, so there is always one left that
// works.
passkeys.delete("/passkeys/:id", check("param", { id: is.passkey }), async (c) => {
  const { id } = c.req.valid("param");
  const { passkey, session } = c.var.manager;
  if (id === passkey) throw new HTTPException(403, { message: "You logged in with this one" });
  requireNewLogin(c);
  const { meta } = await sql(
    c.env,
    `DELETE FROM passkeys WHERE id = ? AND manager = (SELECT managers.id ${activeLogin})`,
    id,
    session,
    Date.now(),
  ).run();
  if (!meta.changes) throw new HTTPException(404, { message: "No such passkey" });
  log.info("passkey_removed", who(c.var.manager));
  return c.body(null, 204);
});

export default passkeys;
