import { randomInt } from "node:crypto";
import { type Contact, emailHashOf, managerWith } from "./contacts.ts";
import type { Env } from "./env.ts";
import { log, who } from "./log.ts";
import { sendCode } from "./mail.ts";
import { hash, secretHash } from "./secrets.ts";
import { sql } from "./sql.ts";

// The codes that we email to whoever signs up or has an invite. Each one works once, and only in the browser that asked
// for it: `browser` is from login.ts. It shows that the address belongs to whoever types it, and nothing more. It never
// logs anyone in: that takes a passkey.
const MINUTE = 60_000;
export const CODE_LASTS = 10 * MINUTE; // and as long again to make the passkey, once it has been typed
const PAUSE = MINUTE; // before the same browser can get a new code for the same address, unless it typed the last one
const MOST_TRIES = 5;

// Cloudflare only sends so many emails a day, and each code gives a few guesses. So we count the codes that have been sent
// since last night. Those who sign up and those who have an invite are counted apart, so neither can keep the other out.
const MOST_TO_ONE = 20; // to one address: this many to sign up, as many with an invite, and as many new passkeys
const MOST_TO_SIGN_UP = 100; // in all: then nobody can sign up
const MOST_INVITED = 100; // in all: then nobody uses an invite or adds a passkey

// Someone can do both in the same browser, with the same address. Each has a row of its own, or the count would move
// from one to the other.
const rowOf = (browser: string, isInvited: unknown) =>
  isInvited ? hash(`${browser} invite`) : browser;

export async function canSignUp(env: Env) {
  const { sent } = (await sql(
    env,
    "SELECT total(sent) AS sent FROM login_codes WHERE terms_hash IS NOT NULL",
  ).first<{ sent: number }>())!;
  return sent < MOST_TO_SIGN_UP;
}

// An error, as a manager who has lost their passkey can't get back in until the night. The page doesn't say so.
export async function logIfNoneLeft(env: Env) {
  const { sent } = (await sql(
    env,
    "SELECT total(sent) AS sent FROM login_codes WHERE terms_hash IS NULL",
  ).first<{ sent: number }>())!;
  if (sent >= MOST_INVITED) log.error("excess_rate_limit_exceeded", { at: "invited" });
}

// `terms` is what they accepted to sign up. Without it they have an invite.
export async function makeCode(
  env: Env,
  browser: string,
  { terms, email, language }: Contact & { terms?: string },
) {
  const now = Date.now();
  const emailHash = await emailHashOf(env, email);
  const by = who(await managerWith(env, emailHash));
  // The totals are looked at here, together with the saving, so many requests at once don't get past them.
  const code = String(randomInt(100_000_000)).padStart(8, "0");
  const { meta } = await sql(
    env,
    `INSERT INTO login_codes (email_hash, browser_hash, code_hash, terms_hash, expires)
     SELECT ?1, ?2, ?3, ?4, ?5
     WHERE (SELECT total(sent) FROM login_codes WHERE (terms_hash IS NULL) = (?4 IS NULL)) < ?7
     AND (SELECT total(sent) FROM login_codes
       WHERE email_hash = ?1 AND (terms_hash IS NULL) = (?4 IS NULL)) < ?8
     ON CONFLICT (email_hash, browser_hash) DO UPDATE
     SET code_hash = ?3, terms_hash = ?4, manager = NULL, expires = ?5, tries = 0, sent = sent + 1
     WHERE expires < ?6 OR login_codes.manager IS NOT NULL`,
    emailHash,
    rowOf(browser, !terms),
    secretHash(env, `${email} ${code}`),
    terms ? hash(terms) : null,
    now + CODE_LASTS,
    now + CODE_LASTS - PAUSE,
    terms ? MOST_TO_SIGN_UP : MOST_INVITED,
    MOST_TO_ONE,
  ).run();
  if (!meta.changes) {
    log.warn("authn_code_refused", by);
    if (!terms) await logIfNoneLeft(env);
    return;
  }
  log.info("authn_code_sent", by);
  await sendCode(env, { email, language }, code);
}

// Null if the code is wrong. If it is right, the address is theirs. `manager` is then the id of who they are about to
// become: a new one, or the one they have already if it is their own `organization` that invites them. If the address
// is taken in any other way there is no id, as a mailbox alone must never open what is somebody's already.
//
// The try is counted in the same question as the code is looked at, so many tries at once don't help. The row stays
// until the night, so that it still counts.
export async function redeem(
  env: Env,
  browser: string,
  { email, code, organization }: { email: string; code: string; organization?: string },
) {
  const now = Date.now();
  const emailHash = await emailHashOf(env, email);
  const known = await managerWith(env, emailHash);
  const isTaken = known && known.organization !== organization;
  const manager = isTaken ? null : (known?.id ?? crypto.randomUUID());
  const row = await sql(
    env,
    `UPDATE login_codes SET tries = tries + 1,
       manager = iif(code_hash = ?1, ?2, NULL), expires = iif(code_hash = ?1, ?3, expires)
     WHERE email_hash = ?4 AND browser_hash = ?5 AND (terms_hash IS NULL) = ?6
     AND expires > ?7 AND tries < ?8 AND manager IS NULL
     RETURNING code_hash = ?1 AS isRight`,
    secretHash(env, `${email} ${code}`),
    manager,
    isTaken ? now : now + CODE_LASTS,
    emailHash,
    rowOf(browser, organization),
    Number(Boolean(organization)), // a code to sign up with is no use with an invite, or the other way around
    now,
    MOST_TRIES,
  ).first<{ isRight: number }>();
  if (row?.isRight) return { manager };
  log.warn("authn_code_fail", who(known));
  return null;
}

// A manager who adds a passkey gets an email, so each try counts as a code. Otherwise one of them could use up the
// day's emails, by adding and removing. The row has no browser and no code, only the count. Null if there are no more
// today: for this manager, or for anyone.
export const countPasskey = (env: Env, manager: string) =>
  sql(
    env,
    `INSERT INTO login_codes (email_hash, browser_hash, code_hash, expires)
     SELECT email_hash, '', '', 0 FROM managers
     WHERE id = ? AND (SELECT total(sent) FROM login_codes WHERE terms_hash IS NULL) < ?
     ON CONFLICT (email_hash, browser_hash) DO UPDATE SET sent = sent + 1 WHERE sent < ?
     RETURNING sent`,
    manager,
    MOST_INVITED,
    MOST_TO_ONE,
  ).first();

// What the right code gave: { manager, terms }. Once, and null after that, or if someone else has got the address
// meanwhile.
export const claim = async (
  env: Env,
  browser: string,
  { email, invite }: { email: string; invite?: string },
) =>
  sql(
    env,
    `UPDATE login_codes SET expires = ?1
     WHERE email_hash = ?2 AND browser_hash = ?3 AND expires > ?1 AND manager IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM managers WHERE email_hash = ?2 AND id <> manager)
     RETURNING manager, terms_hash AS terms`,
    Date.now(),
    await emailHashOf(env, email),
    rowOf(browser, invite),
  ).first<{ manager: string; terms: string | null }>();
