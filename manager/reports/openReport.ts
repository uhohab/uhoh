import { contextOf, type Keys, open } from "../../lib/seal.ts";
import { type Opened, untouched } from "./changes.ts";
import { Changes, Report } from "./data.ts";

// As the server has it, locked. `unreadable` is what it says instead of the words that nobody can read.
export type Saved = { id: string; version: string | null; sealed: string; state: string | null };
export type Opener = {
  organization: string;
  keys: Pick<Keys, "pairs">;
  unreadable: Pick<Opened, "danger" | "place">;
};

// Only an absent state means a new report. Preserve whatever can be read, marking unknown
// fields explicitly. A manager can still deliberately delete an unreadable report.
export async function openReport(
  { organization, keys, unreadable }: Opener,
  { id, version, sealed, state }: Saved,
): Promise<Opened> {
  const [words, changes] = await Promise.all([
    open(keys, sealed, contextOf.report(organization, id))
      .then((data) => Report.parse(data))
      .catch(() => ({ ...unreadable, risk: null, date: null })),
    state === null && version === null
      ? untouched
      : open(keys, state!, contextOf.state(organization, id))
          .then((data) => Changes.parse(data))
          .catch(() => ({ fixed: null, comments: [], shared: null })),
  ]);
  return { id, version, ...words, ...changes, readOnly: !words.date || changes.fixed === null };
}
