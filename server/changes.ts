import type { D1Result } from "@cloudflare/workers-types";
import { contactsOf, openContacts } from "./contacts.ts";
import type { Env } from "./env.ts";
import { log, logCrash, type Who, who } from "./log.ts";
import { sendChange } from "./mail.ts";
import { sql } from "./sql.ts";

// How many of these emails an organization can get in a day, as Cloudflare only sends so many. After that the others hear no
// more until the night: see nightly.ts. Someone new only takes the first half, so a day when many join leaves room to
// tell about what is worse. Each time takes one for every manager, and there can be 50 of them.
const MOST_A_DAY = { joined: 50, cameBack: 100, removal: 100, newKey: 100 };
type Change = keyof typeof MOST_A_DAY;

// Someone who gets in as a manager could invite an address of their own, remove the others or replace the key. And
// someone in a manager's mailbox could take their place with an invite. So all of them hear about it at once, and whose
// login did it. That one does too, as it may have been somebody else.
//
// `name` is what has happened. `by` is the manager who did it, and has no `id` if it was us. `one` is the ID of whoever
// joined, came back or was removed. `rows` are from `contactsOf`: whoever removes someone has to read them before that.
export async function tellAll(
  env: Env,
  name: Change,
  by: Who,
  one?: string,
  rows: D1Result | Promise<D1Result> = contactsOf(env, by.organization).all(),
) {
  const contacts = await openContacts(env, await rows, logCrash);
  const emailOf = (id?: string | null) =>
    contacts.find((contact) => contact.id === id)?.email ?? "?"; // if the row is damaged
  const { meta } = await sql(
    env,
    "UPDATE organizations SET told = told + ?2 WHERE id = ?1 AND told + ?2 <= ?3",
    by.organization,
    contacts.length,
    MOST_A_DAY[name],
  ).run();
  if (!meta.changes) log.warn("excess_rate_limit_exceeded", { at: "changes", ...who(by) });
  // Who hears anyway. That can't be used to send many: each time takes a code first, and codes.ts only sends so many.
  type Always = Partial<Record<Change, unknown[]>>;
  const always =
    ({ joined: [by.id], cameBack: [by.id, one], removal: [one] } as Always)[name] ?? [];
  // Whoever came back gets another email than the rest, as they have to do something else if it wasn't them.
  const emailFor = (id: string) => {
    if (name === "cameBack" && id === one) return "replaced";
    return by.id ? name : "letIn";
  };
  const people = { by: emailOf(by.id), who: emailOf(one) };
  await Promise.all(
    contacts
      .filter(({ id }) => meta.changes || always.includes(id))
      .map((contact) => sendChange(env, contact, emailFor(contact.id), people)),
  );
}
