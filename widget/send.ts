import { api } from "../lib/api.ts";
import { inBatches } from "../lib/batches.ts";
import { contextOf, keysFrom, open, seal, toBytes } from "../lib/seal.ts";
import type { Sticker } from "../lib/sticker.ts";
import { Line, type Report } from "../manager/reports/data.ts";
import type { Counts } from "./Counts.tsx";
import type { Content } from "./useReport.ts";

// `contents` is the list that the last screen shows: see useReport.ts. The organization isn't locked in with the
// rest, as the server needs it to know whose report it is.
const wordsOf = (contents: Content[]): Report => {
  const { danger, place, risk, date } = Object.fromEntries(
    contents.map(({ id, value, data = value }) => [id, data]),
  ) as Report;
  return { danger, place, risk, date };
};

// Only the phone sees the dates. Keep the latest five as each page arrives.
export const latestNotes = (notes: Line[]) =>
  notes.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);

// What everyone who has the sticker may see: what has been fixed, and how many reports are open, fixed and deleted. The
// server only answers whoever has the key in use. Throws with the status 404 if the sticker isn't in use, or not any
// more.
type Page = { notes: string[]; next?: string | null; counts: Counts };
export async function loadOrganization({ organization, publicKey, noteSecret }: Sticker) {
  const keys = await keysFrom(toBytes(noteSecret));
  // A malformed note must never take the form away.
  const read = (note: string) =>
    open(keys, note, contextOf.note(organization))
      .then((line) => Line.parse(line))
      .catch(() => null);
  let notes: Line[] = [];
  let after: string | undefined; // where the page before ended, which only the server can read
  for (;;) {
    const page = await api<Page>("notes", {
      method: "POST",
      data: { organization, publicKey, after },
      anonymous: true,
    });
    const batch = await inBatches(page.notes, read);
    notes = latestNotes([...notes, ...(batch.filter(Boolean) as Line[])]);
    if (!page.next) return { notes, counts: page.counts };
    after = page.next;
  }
}

// Locks the report on this device, with the key on the sticker, and sends it. Throws unless the server says that it
// has it. Send what is in `contents` and nothing more: that is what we promise. The `id` is random, and the
// same when a report is sent again. The day goes along unlocked too, and whether it can wait, as
// the server needs them to know when the managers can see the report.
export async function sendReport(
  { organization, publicKey }: Sticker,
  id: string,
  contents: Content[],
) {
  const words = wordsOf(contents);
  const isUrgent = contents.find((part) => part.id === "when")!.data === "now";
  const sealed = await seal(publicKey, words, contextOf.report(organization, id));
  await api("report", {
    method: "PUT",
    data: { organization, id, publicKey, sealed, day: words.date, isUrgent },
    anonymous: true,
  });
}

// The demo waits a moment, and fails without a connection, like the real thing. `save` only keeps the report in this
// browser, for the demo of the manager's page: see manager/demo/useDemo.ts.
export async function pretendToSend(
  save: (id: string, words: Report) => void,
  id: string,
  contents: Content[],
) {
  await new Promise((resolve) => setTimeout(resolve, 1600));
  if (!navigator.onLine) throw new Error("No answer");
  try {
    save(id, wordsOf(contents));
  } catch {
    throw new Error("Demo could not be saved", { cause: "storage" });
  }
}
