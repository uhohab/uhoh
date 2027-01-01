import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { UNUSED_LASTS } from "../lib/session.ts";
import { tellAll } from "./changes.ts";
import { check, is } from "./check.ts";
import { contactsOf, openContacts } from "./contacts.ts";
import { DAY } from "./day.ts";
import type { App } from "./env.ts";
import { log, logCrash, who } from "./log.ts";
import { clearSessionCookie, requireNewLogin } from "./login.ts";
import { sendGone } from "./mail.ts";
import { deviceKeys } from "./secrets.ts";
import { activeLogin, activeOrganization, sql } from "./sql.ts";
import { acceptTerms, isCurrent, openTerms } from "./terms.ts";

// The manager's organization, its key and its agreement with us.
const account = new Hono<App>();

// `terms` is what they have accepted: see terms.ts. `deviceKeys` opens what the browser has saved.
account.get("/account", async (c) => {
  const { organization, id, expires, unusedUntil } = c.var.manager;
  const row = await sql(
    c.env,
    `SELECT public_key AS publicKey, sealed_keyring AS sealedKeyring, locked_terms AS accepted
     FROM organizations WHERE id = ?`,
    organization,
  ).first<{ publicKey: string | null; sealedKeyring: string | null; accepted: string | null }>();
  if (!row) throw new HTTPException(401, { message: "Log in first" });
  const { accepted, ...keys } = row;
  const terms = await openTerms(c.env, organization, accepted);
  const login = { manager: id, expires, unusedUntil, deviceKeys: deviceKeys(c.env, id) };
  return c.json({ organization, ...login, ...keys, terms });
});

// Who they are, when that has changed. We can't read it: see lib/customers.ts.
account.put("/customer", check("json", { customer: is.customer }), async (c) => {
  const { meta } = await sql(
    c.env,
    `UPDATE organizations SET sealed_customer = ? WHERE id = ${activeOrganization}`,
    c.req.valid("json").customer,
    c.var.manager.session,
    Date.now(),
  ).run();
  if (!meta.changes) throw new HTTPException(401, { message: "Log in first" });
  log.info("customer_changed", who(c.var.manager));
  return c.body(null, 204);
});

// A yes to the terms that apply now, when they have changed since the last one. Another yes to the same terms changes
// nothing, so the day stays the first one.
account.put("/terms", check("json", { terms: is.terms }), async (c) => {
  const { organization, session } = c.var.manager;
  const row = await sql(
    c.env,
    "SELECT locked_terms AS accepted FROM organizations WHERE id = ?",
    organization,
  ).first<{ accepted: string | null }>();
  const before = await openTerms(c.env, organization, row?.accepted);
  if (isCurrent(before)) return c.body(null, 204);
  const { meta } = await sql(
    c.env,
    `UPDATE organizations SET locked_terms = ? WHERE id = ${activeOrganization}`,
    await acceptTerms(c.env, organization, before),
    session,
    Date.now(),
  ).run();
  if (!meta.changes) throw new HTTPException(401, { message: "Log in first" });
  log.info("terms_accepted", who(c.var.manager));
  return c.body(null, 204);
});

// The leave trigger deletes the organization in the same statement that records the ID for recovery.
// Take the recipients from that same transaction so a concurrent membership change can't misdirect mail.
account.delete("/account", async (c) => {
  requireNewLogin(c);
  const { organization, session } = c.var.manager;
  const now = Date.now();
  const [recipients, { meta }] = await c.env.DB.batch([
    contactsOf(c.env, organization),
    sql(
      c.env,
      `INSERT INTO departures (organization, expires)
       SELECT organization, ? ${activeLogin} AND organization = ?`,
      now + 30 * DAY,
      session,
      now,
      organization,
    ),
  ]);
  if (!meta.changes) throw new HTTPException(409, { message: "The login changed" });
  clearSessionCookie(c); // removing the organization already revoked all its sessions
  log.info("organization_deleted", who(c.var.manager));
  c.executionCtx.waitUntil(
    openContacts(c.env, recipients, logCrash)
      .then((contacts) => Promise.all(contacts.map((contact) => sendGone(c.env, contact))))
      .catch(logCrash),
  );
  return c.body(null, 204);
});

// The first key, or a new one. `replaces` is the key that the manager's page knows of, so two managers can't
// make a new one at the same time. The same key once more is fine: the answer may have been lost on the way. Its
// keyring then stays as it was. The public key is all it takes to make another one, so anyone who can log in could
// otherwise drop the old keys without anyone seeing. A key from before never comes back, for the same reason: to
// another key and straight back would do it too. So a keyring only changes together with a key that is new to the
// organization, which every device and every sticker notices.
//
// OR IGNORE is for a key that another organization has: the table allows each key once. With someone else's key an
// organization would open with their twelve words, and a manager who was moved there wouldn't see that it is another
// one. Such a key changes nothing, like one that came too late.
//
// The first key locks nobody out, so any login will do. Someone who leaves out `replaces` when there is a key already
// changes nothing. From then on there is something to keep safe, so the logins end when nobody uses them: see login.ts.
// And when it is replaced, all managers get an email.
account.put(
  "/key",
  check("json", {
    publicKey: is.publicKey,
    sealedKeyring: is.keyring,
    replaces: is.publicKey.nullable(),
  }),
  async (c) => {
    const { publicKey, sealedKeyring, replaces } = c.req.valid("json");
    if (replaces) requireNewLogin(c);
    const { organization, session } = c.var.manager;
    const now = Date.now();
    const save = sql(
      c.env,
      `UPDATE OR IGNORE organizations
       SET sealed_keyring = CASE WHEN public_key = ?1 THEN sealed_keyring ELSE ?2 END,
         old_keys = CASE WHEN public_key <> ?1 THEN json_insert(old_keys, '$[#]', public_key) ELSE old_keys END,
         public_key = ?1, unfinished_until = NULL
       WHERE (public_key IS ?3 OR public_key = ?1) AND id = ${activeOrganization}
         AND NOT EXISTS (SELECT 1 FROM json_each(old_keys) WHERE value = ?1)`,
      publicKey,
      sealedKeyring,
      replaces,
      session,
      now,
    );
    const endUnused = sql(
      c.env,
      `UPDATE sessions SET unused_until = min(unused_until, ?)
       WHERE manager IN (SELECT id FROM managers WHERE organization = ?)`,
      now + UNUSED_LASTS,
      organization,
    );
    const [old, { meta }] = await c.env.DB.batch([
      sql(c.env, "SELECT public_key AS key FROM organizations WHERE id = ?", organization),
      save,
      endUnused,
    ]);
    if (!meta.changes) throw new HTTPException(409, { message: "The key has changed" });
    log.info(replaces ? "key_replaced" : "key_created", who(c.var.manager));
    const [{ key }] = old.results as { key: string | null }[];
    if (key && key !== publicKey)
      c.executionCtx.waitUntil(tellAll(c.env, "newKey", c.var.manager).catch(logCrash));
    return c.body(null, 204);
  },
);

export default account;
