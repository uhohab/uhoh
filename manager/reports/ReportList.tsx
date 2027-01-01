import { useTranslations } from "next-intl";
import Day from "@/components/Day";
import type { Opened } from "./changes";
import Level from "./Level";
import styles from "./ReportList.module.css";

// The reports as rows to choose from. `current` is the one that shows beside the list. While someone chooses many,
// `marked` has the ids of those they have chosen so far. Otherwise it is null.
type Props = {
  reports: Opened[];
  current: Opened;
  marked: Set<Opened["id"]> | null;
  onChoose: (report: Opened) => void;
};
export default function ReportList({ reports, current, marked, onChoose }: Props) {
  const t = useTranslations("Manager");

  return (
    <>
      <div className={styles.head} aria-hidden="true">
        {(["risk", "danger", "place", "date", "comments"] as const).map((column) => (
          <span key={column}>{t(`columns.${column}`)}</span>
        ))}
      </div>
      <ul>
        {reports.map((report) => (
          <li key={report.id}>
            <button
              className={styles.row}
              type="button"
              aria-current={marked ? undefined : report === current}
              aria-pressed={marked?.has(report.id)}
              onClick={() => onChoose(report)}
            >
              <Level risk={report.risk} />
              <span className={styles.danger}>{report.danger}</span>
              <span className={styles.place}>{report.place}</span>
              <Day date={report.date} />
              <span className={styles.comments} data-none={!report.comments.length}>
                {report.fixed === null
                  ? "—"
                  : t.rich("count", {
                      count: report.comments.length,
                      word: (words) => <span className="sr-only">{words}</span>,
                    })}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
