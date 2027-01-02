import { useTranslations } from "next-intl";
import styles from "./DeletedCount.module.css";

// How many reports the managers have deleted in all. Here it shows at once. Everyone who scans
// the QR code sees it from the next Monday: see widget/Counts.tsx. A fixed report that goes after a year isn't counted.
export default function DeletedCount({ deleted }: { deleted: number }) {
  const t = useTranslations("Report.fixed");
  return <p className={styles.count}>{t("deleted", { count: deleted })}</p>;
}
