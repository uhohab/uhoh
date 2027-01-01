import type { D1Result } from "@cloudflare/workers-types";
import { inBatches } from "../lib/batches.ts";
import type { Language } from "../lib/languages.ts";
import type { Env, Manager } from "./env.ts";
import { lock, lockContextOf, secretHash, secretHashes, unlock } from "./secrets.ts";
import { sql } from "./sql.ts";

// Who we write to: the managers' email addresses, and the language of the page they last logged in on.
export type Contact = { email: string; language: Language };
type Row = { id: string; locked_contact: string };

export const lockContact = (env: Env, { email, language }: Contact, manager: string) =>
  lock(env, { email, language }, lockContextOf.contact(manager));

// The hash goes along. While the secret is being replaced, the night skips whoever is locked with the newest one already.
export async function saveLanguage(env: Env, id: string, language: Language) {
  const row = await sql(env, "SELECT locked_contact FROM managers WHERE id = ?", id).first<
    Omit<Row, "id">
  >();
  if (!row) return;
  const contact = await unlock<Contact>(env, row.locked_contact, lockContextOf.contact(id));
  if (contact.language === language) return;
  await sql(
    env,
    "UPDATE managers SET locked_contact = ?, email_hash = ? WHERE id = ? AND locked_contact = ?",
    await lockContact(env, { ...contact, language }, id),
    secretHash(env, contact.email),
    id,
    row.locked_contact,
  ).run();
}

// What a manager is found by. While the server's secret is being replaced, some are still saved with the old one, so
// this one is moved first. Otherwise the same address could get in twice.
export async function emailHashOf(env: Env, email: string) {
  const [newest, ...older] = secretHashes(env, email);
  for (const old of older)
    await sql(env, "UPDATE managers SET email_hash = ? WHERE email_hash = ?", newest, old).run();
  return newest;
}

// The manager with that address, or null.
export const managerWith = (env: Env, emailHash: string) =>
  sql(
    env,
    "SELECT id, organization FROM managers WHERE email_hash = ?",
    emailHash,
  ).first<Manager>();

// Keep this as a statement so account deletion can read the recipients in the same transaction.
export const contactsOf = (env: Env, organization: string) =>
  sql(env, "SELECT id, locked_contact FROM managers WHERE organization = ?", organization);

// A list shown to a manager must be complete. Mail jobs can log a bad record and keep going.
export async function openContacts(
  env: Env,
  { results }: D1Result,
  onError?: (error: Error) => void,
) {
  const open = async ({ id, locked_contact }: Row) => ({
    id,
    ...(await unlock<Contact>(env, locked_contact, lockContextOf.contact(id))),
  });
  const contacts = await inBatches(results as Row[], (row) => open(row).catch(onError));
  return contacts.filter(Boolean) as (Contact & { id: string })[];
}
