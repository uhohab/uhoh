import { base32crockford } from "@scure/base";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { randomBytes } from "node:crypto";
import { termsDate } from "../lib/company.ts";
import { tellAll } from "./changes.ts";
import { check, is } from "./check.ts";
import { canSignUp, claim, makeCode, redeem } from "./codes.ts";
import { type Contact, lockContact } from "./contacts.ts";
import { DAY } from "./day.ts";
import type { Asked, Env } from "./env.ts";
import { log, logCrash, who } from "./log.ts";
import { inBrowser, limited, logIn } from "./login.ts";
import { hash, lock, lockContextOf, secretHash } from "./secrets.ts";
import { sql } from "./sql.ts";
import { acceptTerms } from "./terms.ts";
import { readNew } from "./webauthn.ts";

// The two ways to become a manager: by signing up or with an invite. First a code by email shows that the address is
// theirs, and then their device makes a passkey. So there is never a manager without one, or one that only a mailbox
// opens. An email address belongs to one organization, and neither of the ways moves it.
//
// An invite is also the way back for a manager who has lost their passkey. Someone who knows them has to let them in:
// another manager, or we, with `npm run invite`.
const join = new Hono();

const contact = { email: is.email, language: is.language }; // who we write to

// Reply the same way for registered and unknown addresses, and send a code to both. Only the one who has the mailbox
// gets to know. Catch background errors here because the request has already finished.
function requestCode(c: Asked, asked: Contact & { terms?: string }) {
  c.executionCtx.waitUntil(makeCode(c.env, c.var.browser, asked).catch(logCrash));
  return c.body(null, 204);
}

// For anyone who accepts the terms. The organization isn't made until they have a passkey.
join.post(
  "/signup",
  limited,
  inBrowser,
  check("json", { ...contact, terms: is.terms }),
  async (c) => {
    if (!(await canSignUp(c.env))) {
      log.error("excess_rate_limit_exceeded", { at: "signup" });
      throw new HTTPException(429, { message: "Too many new ones today. Try again tomorrow." });
    }
    return requestCode(c, c.req.valid("json"));
  },
);

// `invite` is the token in the link that the page was opened with. Whoever has it may know that it no longer works.
async function organizationFrom(env: Env, invite: string) {
  const row = await sql(
    env,
    "SELECT organization FROM invites WHERE token_hash = ? AND expires > ?",
    hash(invite),
    Date.now(),
  ).first<{ organization: string }>();
  if (!row) throw new HTTPException(404, { message: "The invite no longer works" });
  return row.organization;
}

join.post(
  "/invite",
  limited,
  inBrowser,
  check("json", { ...contact, invite: is.token }),
  async (c) => {
    await organizationFrom(c.env, c.req.valid("json").invite);
    return requestCode(c, c.req.valid("json"));
  },
);

// Gives the ID that goes into the passkey: the manager's, as it is or as it will be.
const typed = { email: is.email, code: is.code, invite: is.token.optional() };
join.post("/code", limited, inBrowser, check("json", typed), async (c) => {
  const { email, code, invite } = c.req.valid("json");
  const organization = invite && (await organizationFrom(c.env, invite));
  const right = await redeem(c.env, c.var.browser, { email, code, organization });
  if (!right) throw new HTTPException(401, { message: "Wrong code", cause: "logged" });
  if (!right.manager) throw new HTTPException(409, { message: "The address can log in already" });
  return c.json(right);
});

// `customer` is who a new organization is, which we can't read: see lib/customers.ts. The invite that counts is the one
// that comes here.
const joining = {
  ...contact,
  passkey: is.newPasskey,
  customer: is.customer.optional(),
  invite: is.token.optional(),
};
join.post("/join", limited, inBrowser, check("json", joining), async (c) => {
  const { passkey: made, customer, invite, ...address } = c.req.valid("json");
  const passkey = readNew(c.env, c.var.browser, made);
  if (!passkey) throw new HTTPException(400, { message: "Not valid" });
  const right = await claim(c.env, c.var.browser, { email: address.email, invite });
  const person = { id: right?.manager as string, passkey, ...address };
  let manager = null;
  if (right && invite) manager = await acceptInvite(c, person, hash(invite));
  // A deployment can change the terms meanwhile. Ask for acceptance again then.
  else if (customer && right?.terms === hash(termsDate))
    manager = await startOrganization(c.env, person, customer);
  if (!manager) throw new HTTPException(401, { message: "Start again" });
  return logIn(c, manager, { passkey: passkey.id, language: address.language });
});

// Such as 7K4M-92XF: see lib/sticker.ts. There are a million million of them. If one is taken all the same, nothing is
// saved, and the next try gets another.
const newId = () => base32crockford.encode(randomBytes(5)).replace(/^.{4}/, "$&-");

// To us a new organization is only a random ID. Nobody gets here without having accepted the terms, so that is saved
// too. `person` is who becomes its manager. Gives the manager.
type Person = Contact & { id: string; passkey: { id: string; publicKey: string } };
async function startOrganization(env: Env, person: Person, customer: string) {
  const { id, passkey } = person;
  const organization = newId();
  const now = Date.now();
  await env.DB.batch([
    sql(
      env,
      // Keep old IDs reserved as long as a restore can replay their deletion.
      `INSERT INTO organizations (id, locked_terms, sealed_customer, unfinished_until)
       SELECT ?1, ?2, ?3, ?4 WHERE NOT EXISTS (SELECT 1 FROM departures WHERE organization = ?1)`,
      organization,
      await acceptTerms(env, organization),
      customer,
      now + DAY,
    ),
    sql(
      env,
      "INSERT INTO managers (id, organization, email_hash, locked_contact) VALUES (?, ?, ?, ?)",
      id,
      organization,
      secretHash(env, person.email),
      await lockContact(env, person, id),
    ),
    sql(
      env,
      "INSERT INTO passkeys (id, manager, public_key, locked_made) VALUES (?, ?, ?, ?)",
      passkey.id,
      id,
      passkey.publicKey,
      await lock(env, now, lockContextOf.passkey(passkey.id)),
    ),
  ]);
  const manager = { id, organization };
  log.info("organization_created", who(manager));
  return manager;
}

// An invite works once. Someone new becomes a manager. Or else the new passkey replaces all that the manager had, so
// the lost ones stop working and the logins with them end. All managers get an email either way, in case it was
// somebody else who is in that mailbox. Gives null if the invite no longer works.
async function acceptInvite({ env, executionCtx }: Asked, person: Person, invite: string) {
  const { id, passkey } = person;
  const now = Date.now();
  // The manager, once they are in the organization that the invite is to.
  const invited = `FROM invites JOIN managers ON managers.organization = invites.organization
    WHERE invites.token_hash = ? AND invites.expires > ? AND managers.id = ?`;
  const [added, , saved, used] = await env.DB.batch([
    sql(
      env,
      `INSERT INTO managers (id, organization, email_hash, locked_contact)
       SELECT ?, organization, ?, ? FROM invites WHERE token_hash = ? AND expires > ?
       ON CONFLICT DO NOTHING RETURNING id`,
      id,
      secretHash(env, person.email),
      await lockContact(env, person, id),
      invite,
      now,
    ),
    sql(
      env,
      `DELETE FROM passkeys WHERE manager = (SELECT managers.id ${invited})`,
      invite,
      now,
      id,
    ),
    sql(
      env,
      `INSERT INTO passkeys (id, manager, public_key, locked_made)
       SELECT ?, managers.id, ?, ? ${invited}
       RETURNING (SELECT organization FROM managers WHERE id = manager) AS organization`,
      passkey.id,
      passkey.publicKey,
      await lock(env, now, lockContextOf.passkey(passkey.id)),
      invite,
      now,
      id,
    ),
    sql(
      env,
      `DELETE FROM invites WHERE token_hash = ? AND EXISTS (SELECT 1 FROM passkeys WHERE id = ?)
       RETURNING made_by AS id, organization`,
      invite,
      passkey.id,
    ),
  ]);
  const [row] = saved.results as [{ organization: string }?];
  if (!row) return null;
  const manager = { id, ...row };
  const isNew = added.results.length > 0;
  log.info(isNew ? "user_created" : "passkeys_replaced", who(manager));
  const [by] = used.results as { id: string | null; organization: string }[];
  executionCtx.waitUntil(tellAll(env, isNew ? "joined" : "cameBack", by, id).catch(logCrash));
  return manager;
}

export default join;
