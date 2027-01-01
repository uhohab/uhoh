import { z } from "zod/mini";
import { daysAgo } from "../../lib/day.ts";
import type { Risk } from "../../lib/risks.ts";
import { Changes, Report } from "../reports/data.ts";

// What the demo starts with. The words are under "Examples" in messages/. There is a date but no time: together with
// the place, a time could show who sent the report. Here it is how many days ago, so the demo never looks old.
type Example = { name: string; date: number; risk: Risk; commented?: number; fixed?: number };
const reports: Example[] = [
  { name: "cable", date: 10, risk: "medium", commented: 9 },
  { name: "bucket", date: 4, risk: "low" },
  { name: "shortcut", date: 9, risk: "medium" },
  { name: "checklist", date: 13, risk: "low" },
  { name: "door", date: 16, risk: "low" },
  { name: "handle", date: 20, risk: "low", commented: 19, fixed: 17 },
  { name: "light", date: 22, risk: "low", fixed: 21 },
];

export const startWith = (t: (name: string) => string): Demo => ({
  reports: reports.map(({ name, date, risk, commented, fixed }, index) => ({
    id: index + 1,
    date: daysAgo(date),
    danger: t(`${name}.danger`),
    place: t(`${name}.place`),
    risk,
    fixed: Boolean(fixed),
    comments: commented ? [{ date: daysAgo(commented), text: t(`${name}.comment`) }] : [],
    shared: fixed ? { date: daysAgo(fixed), text: t(`${name}.note`) } : null,
  })),
  deleted: 0, // how many have been

  managers: [
    { id: "kim", email: "kim@example.com", isYou: true },
    { id: "alex", email: "alex@example.com", isYou: false },
    { id: "robin", email: "robin@example.com", isYou: false },
  ],
  invites: [],
  passkeys: [
    { id: "computer", made: Date.parse(`${daysAgo(23)}T09:12`), isThis: true },
    { id: "phone", made: Date.parse(`${daysAgo(23)}T09:20`), isThis: false },
  ],
  // In minutes before the page was opened, as a login ends after a day.
  logins: [
    { isThis: true, began: 12, used: 0 },
    { isThis: false, began: 190, used: 40 },
  ],

  // For the sticker, which leads to the demo of the widget. This key opens nothing. Its words, if you want to replace
  // it: gadget multiply romance topple awful buddy dismiss power market globe cross gesture
  keys: {
    publicKey:
      "BHrKhzsvl6o3xC0oHRGIz8LtfZEbLISoXoGohdLoDcl52Af6qHqQMBtiHTYWwoMAG0V5KYngMAmWZe6_sXmha2k",
    noteSecret: "RhrXthYyp_lWvXrtQKODXlngtjzQcSnb8KigHeuefVM",
  },
});

// The form that it is saved in.
export const Demo = z.object({
  reports: z.array(
    z.object({
      ...Report.shape,
      ...Changes.shape,
      id: z.union([z.number(), z.uuid()]),
      // Without these when nobody has the key any more: see `saveKey` in server.ts.
      risk: z.nullable(Report.shape.risk),
      date: z.nullable(Report.shape.date),
      fixed: z.nullable(Changes.shape.fixed),
      readOnly: z.optional(z.boolean()),
    }),
  ),
  deleted: z.number(),
  managers: z.array(z.object({ id: z.string(), email: z.string(), isYou: z.boolean() })),
  invites: z.array(z.object({ id: z.string(), by: z.string(), made: z.number() })),
  passkeys: z.array(z.object({ id: z.string(), made: z.number(), isThis: z.boolean() })),
  logins: z.array(z.object({ isThis: z.boolean(), began: z.number(), used: z.number() })),
  keys: z.object({ publicKey: z.string(), noteSecret: z.string() }),
});
export type Demo = z.infer<typeof Demo>;
