import { useTranslations } from "next-intl";
import styles from "./DeletedCount.module.css";

// How many reports the managers have deleted in all. It shows for them, and for everyone under the list of what is
// fixed, so a problem that is deleted doesn't go unnoticed. A fixed report that goes after a year isn't counted.
export default function DeletedCount({ deleted }: { deleted: number }) {
  const t = useTranslations("Report.fixed");
  return <p className={styles.count}>{t("deleted", { count: deleted })}</p>;
}
