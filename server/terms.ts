import { termsDate } from "../lib/company.ts";
import { today } from "./day.ts";
import type { Env } from "./env.ts";
import { lock, lockContextOf, unlock } from "./secrets.ts";

// What an organization has accepted of our terms. The date is the day of the yes, and `before` is the same for the
// version before that one, so that we can show which one applied when. A new version only applies to those who have
// said yes to it. GDPR wants that for an agreement like ours (article 28), and the terms promise it: see `changes`
// there.
export type Terms = { version: string; date: string; before?: Terms | null };
export const acceptTerms = (env: Env, organization: string, before?: Terms | null) =>
  lock(env, { version: termsDate, date: today(), before }, lockContextOf.terms(organization));

// Null if nothing is saved.
export const openTerms = async (env: Env, organization: string, locked?: string | null) =>
  (locked && unlock(env, locked, lockContextOf.terms(organization))) as Promise<Terms | null>;

export const isCurrent = (terms?: Terms | null | void) => terms?.version === termsDate;
