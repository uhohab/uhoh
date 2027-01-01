import { now } from "./clock.ts";

// The day begins at four in the morning. At midnight, a new date would show that a report is from the night shift, or
// from whoever stayed to lock up.
const HOUR = 3_600_000; // milliseconds
const NIGHT = 4 * HOUR;

// A day in Sweden, as "2026-12-28". Never a time: together with the place, it could show who sent a report. And never
// the day where the phone is: if that is another one, it would show who is abroad.
export const daysAgo = (days: number) =>
  new Date(now() - NIGHT - days * 24 * HOUR).toLocaleDateString("sv-SE", {
    timeZone: "Europe/Stockholm",
  });
export const today = () => daysAgo(0);
