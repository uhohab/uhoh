import { today } from "../../lib/day.ts";
import type { Risk } from "../../lib/risks.ts";
import type { Changes, Line } from "./data.ts";

// What managers can do with a report, for the demo and the real page alike.
export type Opened = {
  id: string | number; // the examples in the demo have numbers
  version?: string | null;
  danger: string;
  place: string;
  risk: Risk | null; // like the `date`, null when nobody can read the report
  date: string | null;
  fixed: boolean | null; // null when nobody can read what the managers have done with it
  comments: Line[];
  shared: Line | null; // the line about the fix that everyone can read
  readOnly?: boolean;
};
export type Chosen = Pick<Opened, "id" | "version">;
export const untouched: Changes = { fixed: false, comments: [], shared: null };

// Both the details and the CSV must distinguish unreadable history from an open report.
export const statusLabel = (fixed: Opened["fixed"]) =>
  fixed === null ? "unreadable.status" : fixed ? "status.fixed" : "status.open";

// An empty line takes the old one away, and a new wording isn't a new fix.
function changeShared(report: Opened, fixed: Opened["fixed"], text?: string) {
  if (text === undefined) return report.shared;
  if (!text) return null;
  const isNewFix = fixed && !report.fixed;
  return { date: (!isNewFix && report.shared?.date) || today(), text };
}

// What the managers' part of the report becomes. Changes any of these: whether it is `fixed`, a new `comment`, and the
// line that is `shared`.
export type Wanted = { fixed?: boolean | null; comment?: string; shared?: string };
export function applyChanges(report: Opened, { fixed = report.fixed, comment, shared }: Wanted) {
  if (report.readOnly) throw new Error("Cannot change an unreadable report");
  return {
    fixed,
    comments: comment ? [...report.comments, { date: today(), text: comment }] : report.comments,
    shared: changeShared(report, fixed, shared),
  };
}
