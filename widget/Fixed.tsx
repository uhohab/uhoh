import { useLocale, useTranslations } from "next-intl";
import Day from "@/components/Day";
import DeletedCount from "@/components/DeletedCount";
import { Check } from "@/components/Icons";
import { linkTo } from "@/components/tags";
import type { Line } from "@/manager/reports/data";
import styles from "./Fixed.module.css";
import layout from "./Report.module.css";

// What has been fixed lately, for everyone who scans the QR code. `notes` are the lines that the manager wrote
// for everyone: { date, text }. The report itself and the comments could give someone away, so they never
// come here. Under the list is how many reports the managers have deleted, so that it shows when they do. Managers can
// write anything in the notes, so the law wants a way to tell us about it, right where people read them.
export default function Fixed({ notes, deleted }: { notes: Line[]; deleted: number }) {
  const t = useTranslations("Report.fixed");
  const tell = linkTo(`/${useLocale()}/terms#illegal`);
  if (!notes.length && !deleted) return null;

  return (
    <section className={`${layout.card} ${styles.fixed}`}>
      {notes.length > 0 && (
        <>
          <h2>{t("title")}</h2>
          <p>{t("text")}</p>
          <ul>
            {notes.map((note, index) => (
              <li key={index}>
                <Check />
                <span>
                  {note.text} <Day date={note.date} />
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <DeletedCount deleted={deleted} />
      {notes.length > 0 && <p className={styles.illegal}>{t.rich("illegal", { tell })}</p>}
    </section>
  );
}
