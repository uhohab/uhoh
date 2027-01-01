import { useFormatter } from "next-intl";
import { today } from "@/lib/day";

const yearOf = (date: string) => date.slice(0, 4);

// A date, such as "December 28", with the year if it isn't this one. `date` is written "2026-12-28".
export default function Day({ date }: { date: string | null }) {
  const format = useFormatter();
  if (!date) return <span>{"—"}</span>;
  const year = yearOf(date) === yearOf(today()) ? undefined : "numeric";
  return (
    <time dateTime={date}>
      {format.dateTime(new Date(date), { day: "numeric", month: "long", year })}
    </time>
  );
}
