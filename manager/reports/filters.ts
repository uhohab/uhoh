import { type Risk, risks } from "../../lib/risks.ts";
import type { Opened } from "./changes.ts";

export type Tab = "open" | "fixed";
export type Filters = { query: string; risk: Risk | ""; place: string };
export type Order = keyof typeof orders;

// Break ties on the same day, keeping numbered examples in numeric order.
const byId = new Intl.Collator("en", { numeric: true }).compare;
const oldest = (a: Opened, b: Opened) =>
  (a.date ?? "").localeCompare(b.date ?? "") || byId(a.id as string, b.id as string);
const rank = (report: Opened) => risks.indexOf(report.risk!); // unreadable reports rank last

export const orders = {
  risk: (a: Opened, b: Opened) => rank(b) - rank(a) || oldest(a, b),
  newest: (a: Opened, b: Opened) => oldest(b, a),
  oldest,
};

// Count places before filtering so the menu stays stable as the manager types.
// An unreadable status belongs in the open tab until someone can check it.
export function groupReports(reports: Opened[], tab: Tab, locale: string) {
  const inTab: Record<Tab, Opened[]> = { open: [], fixed: [] };
  for (const report of reports) inTab[report.fixed ? "fixed" : "open"].push(report);

  const counts = new Map<string, number>();
  for (const { place } of inTab[tab]) counts.set(place, (counts.get(place) ?? 0) + 1);
  const places = [...counts].sort(([a], [b]) => a.localeCompare(b, locale));
  return { inTab, places };
}

export function filterReports(reports: Opened[], { query, risk, place }: Filters, order: Order) {
  const words = query.trim().toLowerCase();
  const matches = (text: string) => text.toLowerCase().includes(words);

  return reports
    .filter((report) => {
      if (risk && report.risk !== risk) return false;
      if (place && report.place !== place) return false;
      if (!words || matches(report.danger) || matches(report.place)) return true;
      return report.comments.some(({ text }) => matches(text));
    })
    .sort(orders[order]);
}
