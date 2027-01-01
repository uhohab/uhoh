import { useTranslations } from "next-intl";
import type { Risk } from "@/lib/risks";
import styles from "./Level.module.css";

// What could happen, as a short label such as "A bit hurt". The `risk` is null when the report can't be opened.
export default function Level({ risk }: { risk: Risk | null }) {
  const t = useTranslations("Risk");

  return (
    <span className={styles.level} data-level={risk}>
      {t(risk ?? "unknown")}
    </span>
  );
}
