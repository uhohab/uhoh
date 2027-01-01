import { type Context, Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import type { Language } from "../lib/languages.ts";
import { isNewLogin, SESSION_LASTS, UNUSED_LASTS } from "../lib/session.ts";
import { check, is } from "./check.ts";
import { CODE_LASTS } from "./codes.ts";
import { saveLanguage } from "./contacts.ts";
import type { App, Asked, Env, Login, Manager } from "./env.ts";
import { log, logCrash, who } from "./log.ts";
import { hash, newToken, secretHash } from "./secrets.ts";
import { activeLogin, sql } from "./sql.ts";
import { newChallenge, timeUsed } from "./webauthn.ts";

// Logging in, with a passkey and nothing else. There are no passwords to steal or to reuse, and whoever gets into a
// manager's mailbox can't log in with that. join.ts is where a manager gets the first one.
//
// The cookies are out of reach for scripts and for other sites.
const COOKIE = "session";
const cookie = { prefix: "host", httpOnly: true, sameSite: "Strict" } as const;
const sessionOf = (c: Context) => {
  const token = getCookie(c, COOKIE, cookie.prefix);
  return token && hash(token);
};
export const clearSessionCookie = (c: Context) => deleteCookie(c, COOKIE, cookie);
const MOST_LOGINS = 10; // for each manager. Then the one that has been unused the longest ends

// What counts as the same place. With IPv6 a home often has all the addresses that start with the same 56 bits, and
// could take a new one for each try: https://www.ripe.net/publications/docs/ripe-690/
function placeOf(address: string) {
  if (!address.includes(":")) return address; // IPv4
  const [start, end] = address.split("::").map((part) => part.split(":"));
  const groups = end
    ? [...start, ...Array<string>(8 - start.length - end.length).fill("0"), ...end]
    : start;
  return [...groups.slice(0, 3), groups[3].padStart(4, "0").slice(0, 2)].join(":");
}

// Too many tries from the same place. Cloudflare counts for a minute, and never gets the address from us.
export const limited = createMiddleware<{ Bindings: Env }>(async (c, next) => {
  const key = secretHash(c.env, placeOf(c.req.header("CF-Connecting-IP") ?? "unknown"));
  const { success } = await c.env.LOGIN_LIMIT.limit({ key });
  if (!success) {
    log.warn("excess_rate_limit_exceeded", { at: "login" });
    throw new HTTPException(429, { message: "Too many tries. Wait a minute." });
  }
  await next();
});

// The browser gets a random token before it does anything else here. A code, and what a device has to sign, work only
// in the browser that asked for them. So a stranger who asks for codes to someone else's address, or guesses, never
// spoils the one that the owner has got. `c.var.browser` is the hash of the token.
const BROWSER = "browser";
export const inBrowser = createMiddleware<App>(async (c, next) => {
  const saved = getCookie(c, BROWSER, cookie.prefix);
  const token = is.token.safeParse(saved).success ? saved! : newToken();
  setCookie(c, BROWSER, token, { ...cookie, maxAge: CODE_LASTS / 1000 });
  c.set("browser", hash(token));
  await next();
});

// Logs the manager in, with the passkey that has this ID. Our emails follow the `language` of the page.
export async function logIn(
  c: Asked,
  manager: Manager,
  { passkey, language }: { passkey: string; language: Language },
) {
  const token = newToken();
  const now = Date.now();
  await c.env.DB.batch([
    // Replacing the browser's cookie also ends its previous login.
    sql(c.env, "DELETE FROM sessions WHERE token_hash = ?", sessionOf(c) ?? ""),
    // Someone who is printing the first key may be away for a while. They have to come back to the same words, and
    // there is nothing to keep safe yet. So until there is a key, a login doesn't end because nobody uses it.
    sql(
      c.env,
      `INSERT INTO sessions (token_hash, manager, passkey, expires, unused_until)
       SELECT ?1, managers.id, passkeys.id, ?2,
         CASE WHEN organizations.public_key IS NULL THEN ?2 ELSE ?3 END
       FROM passkeys JOIN managers ON managers.id = passkeys.manager
         JOIN organizations ON organizations.id = managers.organization
       WHERE passkeys.id = ?4`,
      hash(token),
      now + SESSION_LASTS,
      now + UNUSED_LASTS,
      passkey,
    ),
    sql(
      c.env,
      `DELETE FROM sessions WHERE manager = ?1 AND token_hash NOT IN (
         SELECT token_hash FROM sessions WHERE manager = ?1
         ORDER BY token_hash = ?2 DESC, min(expires, unused_until) DESC LIMIT ?3
       )`,
      manager.id,
      hash(token),
      MOST_LOGINS,
    ),
  ]);
  setCookie(c, COOKIE, token, { ...cookie, maxAge: SESSION_LASTS / 1000 });
  log.info("authn_login_success", who(manager));
  c.executionCtx.waitUntil(saveLanguage(c.env, manager.id, language).catch(logCrash));
  return c.body(null, 204);
}

const login = new Hono<{ Bindings: Env }>();

// What a device has to sign, to log in or to make a passkey: see webauthn.ts.
login.post("/challenge", limited, inBrowser, (c) =>
  c.json({ challenge: newChallenge(c.env, c.var.browser) }),
);

// The passkey says who they are, so there is nothing to type. What was signed works once: the time that it was asked
// for is saved, and has to be later than the last one.
const used = { language: is.language, passkey: is.usedPasskey };
login.post("/session", limited, inBrowser, check("json", used), async (c) => {
  const { language, passkey } = c.req.valid("json");
  const manager = await sql(
    c.env,
    `SELECT managers.id, organization, public_key AS publicKey
     FROM passkeys JOIN managers ON managers.id = manager WHERE passkeys.id = ? AND manager = ?`,
    passkey.id,
    passkey.manager,
  ).first<Manager & { publicKey: string }>();
  const time = manager && timeUsed(c.env, c.var.browser, manager.publicKey, passkey);
  const isRight =
    time &&
    (await sql(
      c.env,
      "UPDATE passkeys SET used = ?1 WHERE id = ?2 AND used < ?1 RETURNING id",
      time,
      passkey.id,
    ).first());
  if (!isRight) {
    log.warn("authn_login_fail", who(manager));
    throw new HTTPException(401, { message: "That passkey doesn’t work", cause: "logged" });
  }
  return logIn(c, manager, { passkey: passkey.id, language });
});

// A retry from an old tab must leave a newer login alone, even for the same manager.
login.delete("/session", check("json", { manager: is.id, expires: is.expires }), async (c) => {
  const session = sessionOf(c);
  if (!session) return c.body(null, 204);
  const { manager, expires } = c.req.valid("json");
  const { meta } = await sql(
    c.env,
    "DELETE FROM sessions WHERE token_hash = ? AND manager = ? AND expires = ?",
    session,
    manager,
    expires,
  ).run();
  if (meta.changes) {
    clearSessionCookie(c);
    log.info("authn_logout", { manager });
  }
  return c.body(null, 204);
});

// Lets only managers through. `c.var.manager` then holds their `id` and their `organization`, which come from
// the login and never from the request, and the `passkey` they logged in with. A login lasts longer each time it is
// used, but never longer than `expires`.
export const requireManager = createMiddleware<App>(async (c, next) => {
  const session = sessionOf(c);
  const manager =
    session &&
    (await sql(
      c.env,
      `SELECT managers.id, organization, passkey, expires, unused_until AS unusedUntil ${activeLogin}`,
      session,
      Date.now(),
    ).first<Omit<Login, "session">>());
  if (!manager) throw new HTTPException(401, { message: "Log in first" });
  c.set("manager", { ...manager, session });
  // A cookie is shared by tabs. The page must still be acting for the organization it showed.
  const expected = c.req.header("X-Organization");
  if ((c.req.method !== "GET" || expected !== undefined) && expected !== manager.organization)
    throw new HTTPException(409, { message: "The organization changed" });

  const { success } = await c.env.MANAGER_LIMIT.limit({ key: manager.id });
  if (!success) {
    log.warn("excess_rate_limit_exceeded", { at: "manager", ...who(manager) });
    throw new HTTPException(429, { message: "Too many requests. Wait a minute." });
  }

  // Once a minute is enough, so not every request has to write.
  const unusedUntil = Date.now() + UNUSED_LASTS;
  if (manager.unusedUntil < unusedUntil - 60_000) {
    await sql(
      c.env,
      "UPDATE sessions SET unused_until = ? WHERE token_hash = ?",
      unusedUntil,
      session,
    ).run();
    c.var.manager.unusedUntil = unusedUntil;
  }
  await next();
});

// For what can lock the others out: see lib/session.ts. An old login that someone finds isn't enough for that.
export function requireNewLogin(c: Asked) {
  if (!isNewLogin(c.var.manager)) throw new HTTPException(403, { message: "Log in again" });
}

export default login;
