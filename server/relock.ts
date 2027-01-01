import { inBatches } from "../lib/batches.ts";
import type { Contact } from "./contacts.ts";
import type { Env } from "./env.ts";
import { log } from "./log.ts";
import type { Problem } from "./nightly.ts";
import { lockContextOf, relock, secretHash } from "./secrets.ts";
import { sql } from "./sql.ts";

// Moves everything that was made with an older secret to the newest one, so the older can be thrown away. It runs at
// night for as long as SECRETS in wrangler.jsonc has more than one name. The site works as usual meanwhile, as
// secrets.ts opens with any of them. Keep the older one for 30 days more: a copy of the database may still need it.
const AT_A_TIME = 250; // Cloudflare takes 2 MB with each question, and a locked text is 1.5 kB

const LOCKED = [
  { table: "managers", column: "locked_contact", contextOf: lockContextOf.contact },
  { table: "organizations", column: "locked_terms", contextOf: lockContextOf.terms },
  { table: "passkeys", column: "locked_made", contextOf: lockContextOf.passkey },
  { table: "reports", column: "locked_expiry", contextOf: lockContextOf.expiry },
  { table: "reports", column: "locked_day", contextOf: lockContextOf.day },
] as const;

type Row = { id: string; old: string };
type Change = Row & { data: unknown; locked: string };

export async function moveToNewest(env: Env, problem: Problem) {
  if ((env.SECRETS?.length ?? 1) < 2) return;
  let moved = 0;
  let left = 0;
  for (const part of LOCKED) {
    const { table, column, contextOf } = part;
    const move = async ({ id, old }: Row) => {
      try {
        const change = await relock(env, old, contextOf(id));
        return change && { id, old, ...change };
      } catch (error) {
        left += 1; // no secret opens it. It stays for repair
        problem(error);
        return null;
      }
    };
    let last = "";
    let rows: Row[];
    do {
      ({ results: rows } = await sql(
        env,
        `SELECT id, ${column} AS old FROM ${table}
         WHERE ${column} IS NOT NULL AND id > ? ORDER BY id LIMIT ?`,
        last,
        AT_A_TIME,
      ).all<Row>());
      moved += await save(env, part, (await inBatches(rows, move)).filter(Boolean) as Change[]);
      last = rows.at(-1)?.id as string;
    } while (rows.length === AT_A_TIME);
  }
  log.info("secret_moved", { moved, left });
}

// Someone may have changed a row since we read it. Then it is locked with the newest secret already, so leave it alone.
async function save(env: Env, { table, column }: (typeof LOCKED)[number], changes: Change[]) {
  if (!changes.length) return 0;
  const isContact = table === "managers";
  const rows = changes.map(({ id, old, data, locked }) => ({
    id,
    old,
    locked,
    ...(isContact && { hash: secretHash(env, (data as Contact).email) }),
  }));
  const { results } = await sql(
    env,
    `UPDATE ${table} SET ${column} = new.value ->> 'locked'
     ${isContact ? ", email_hash = new.value ->> 'hash'" : ""}
     FROM json_each(?) AS new
     WHERE ${table}.id = new.value ->> 'id' AND ${table}.${column} = new.value ->> 'old'
     RETURNING id`,
    JSON.stringify(rows),
  ).all();
  return results.length; // not meta.changes, which also counts what the triggers do
}
