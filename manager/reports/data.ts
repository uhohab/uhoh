import { z } from "zod/mini";
import { risks } from "../../lib/risks.ts";

// Anyone can send a report. Even the manager's part may have been written without the key.
// Parse the two parts separately so one can never replace the other's words.
const text = z.string().check(z.maxLength(500));
export const Report = z.object({
  danger: text,
  place: text,
  risk: z.enum(risks),
  date: z.iso.date(),
});
export type Report = z.infer<typeof Report>;

export const Line = z.object({ date: z.iso.date(), text });
export type Line = z.infer<typeof Line>;
export const Changes = z.object({
  fixed: z.boolean(),
  comments: z.array(Line),
  shared: z.nullable(Line),
});
export type Changes = z.infer<typeof Changes>;
