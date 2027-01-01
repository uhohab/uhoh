import type { Env } from "./env.ts";

// A question to the database. The values always go in separately, so nothing that comes in can change the
// question itself.
export const sql = (env: Env, question: string, ...values: (string | number | null)[]) =>
  env.DB.prepare(question).bind(...values);

// Use the same check in the middleware and in each write. A manager can be removed or log out
// while a request is in flight. Bind the session hash and current time at the point of use.
export const activeLogin = `FROM sessions JOIN managers ON managers.id = sessions.manager
  WHERE sessions.token_hash = ? AND min(sessions.expires, sessions.unused_until) > ?`;
export const activeOrganization = `(SELECT managers.organization ${activeLogin})`;
