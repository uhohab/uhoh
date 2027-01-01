import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { SESSION_LASTS, UNUSED_LASTS } from "../lib/session.ts";
import type { App } from "./env.ts";
import { log, who } from "./log.ts";
import { requireNewLogin } from "./login.ts";
import { activeLogin, sql } from "./sql.ts";

// Where a manager is logged in right now. They only see their own, and never which device it is: we don't save that.
const logins = new Hono<App>();

// `began` and `used` are when they logged in and when someone last did something there, to the minute or so.
logins.get("/logins", async (c) => {
  const { id, session } = c.var.manager;
  const { results } = await sql(
    c.env,
    `SELECT token_hash = ? AS isThis, expires, unused_until AS unusedUntil FROM sessions
     WHERE manager = ? AND min(expires, unused_until) > ? ORDER BY isThis DESC, unusedUntil DESC`,
    session,
    id,
    Date.now(),
  ).all<{ isThis: number; expires: number; unusedUntil: number }>();
  return c.json(
    results.map(({ isThis, expires, unusedUntil }) => ({
      isThis: Boolean(isThis),
      began: expires - SESSION_LASTS,
      used: unusedUntil - UNUSED_LASTS,
    })),
  );
});

// Ends all but this one. For a computer where someone forgot to log out, or when someone else may have got in. It takes
// a new login, or whoever found an old one could throw out its owner.
logins.delete("/logins", async (c) => {
  requireNewLogin(c);
  const { session } = c.var.manager;
  const now = Date.now();
  const [ended, after] = await c.env.DB.batch([
    sql(
      c.env,
      `DELETE FROM sessions WHERE token_hash <> ? AND manager = (SELECT managers.id ${activeLogin})`,
      session,
      session,
      now,
    ),
    sql(c.env, `SELECT 1 ${activeLogin}`, session, now),
  ]);
  if (!after.results.length) throw new HTTPException(401, { message: "Log in first" });
  log.info("authn_logout_others", { ...who(c.var.manager), ended: ended.meta.changes });
  return c.body(null, 204);
});

export default logins;
