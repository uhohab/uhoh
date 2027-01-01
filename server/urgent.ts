import { contactsOf, openContacts } from "./contacts.ts";
import type { Env } from "./env.ts";
import { log, logCrash } from "./log.ts";
import { sendUrgent } from "./mail.ts";
import { sql } from "./sql.ts";

// How many of these emails an organization can get in a day, as anyone with the sticker can send reports. The reports
// show at once all the same. Each report takes one for every manager, and there can be 50 of them. So with many managers
// there is always room for a few reports.
const MOST_A_DAY = 50;
const REPORTS_A_DAY = 5;

// Tells all managers at once about a report that can't wait. Where nobody could be reached they get the night's email
// instead: see nightly.ts.
//
// `revision` is from when this one was saved. If more has come since, the night tells about that, unless an email about
// it gets there first. An email can take a while, so otherwise this one could say that there is nothing new.
export async function tellUrgent(env: Env, organization: string, revision: string | null) {
  const contacts = await openContacts(env, await contactsOf(env, organization).all(), logCrash);
  const { meta } = await sql(
    env,
    "UPDATE organizations SET alerted = alerted + ?2 WHERE id = ?1 AND alerted + ?2 <= ?3",
    organization,
    contacts.length,
    Math.max(MOST_A_DAY, REPORTS_A_DAY * contacts.length),
  ).run();
  // An error, as the report can't wait: we have to reach them in another way.
  if (!meta.changes) log.error("excess_rate_limit_exceeded", { at: "urgent", organization });

  let isTold = false;
  if (meta.changes)
    await Promise.all(
      contacts.map(async (contact) => {
        if (await sendUrgent(env, contact)) isTold = true;
      }),
    );
  if (isTold)
    await sql(
      env,
      "UPDATE organizations SET has_news = 0 WHERE id = ? AND reports_version = ?",
      organization,
      revision,
    ).run();
}
