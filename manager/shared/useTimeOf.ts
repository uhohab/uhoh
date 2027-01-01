import { type DateTimeFormatOptions, useFormatter } from "next-intl";

// Says when something was, with the time, in the visitor's own time zone. The dates everywhere else have no time, so
// they are in UTC. `more` is what else to show, such as the year.
export function useTimeOf() {
  const format = useFormatter();
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();

  return (moment: number, more?: DateTimeFormatOptions) =>
    format.dateTime(new Date(moment), {
      day: "numeric",
      month: "long",
      hour: "numeric",
      minute: "2-digit",
      timeZone,
      ...more,
    });
}
