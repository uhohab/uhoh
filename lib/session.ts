import { now } from "./clock.ts";

// How long a login lasts, and how many passkeys there can be to log in with. The server decides, and the manager's page
// goes by the same numbers. docs/security.md says why they are what they are.
const MINUTE = 60_000;
export const SESSION_LASTS = 24 * 60 * MINUTE;
export const UNUSED_LASTS = 60 * MINUTE; // it ends before that if nobody uses it for this long
export const WARN_BEFORE = 2 * MINUTE; // then the page asks if anyone is still there
export const TELL_EVERY = 5 * MINUTE; // how often the page tells the server that someone is working on it
const NEW_FOR = 30 * MINUTE;
export const TIME_TO_PRINT = 15 * MINUTE; // what a manager gets for a new key, from the first step until it is saved
export const MOST_PASSKEYS = 10; // for each manager

// What can lock the others out takes a new login: a new key, inviting or removing a manager, removing an invite and
// deleting the organization. So does what a stranger at an open computer could use to stay: adding or removing a
// passkey, and ending the manager's other logins. `expires` is when the login ends, so when it began doesn't have to be
// saved. It has to stay new for as long as `left`.
export const isNewLogin = ({ expires }: { expires: number }, left = 0) =>
  now() + left < expires - SESSION_LASTS + NEW_FOR;
