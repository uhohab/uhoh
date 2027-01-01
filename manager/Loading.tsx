import { useTranslations } from "next-intl";
import styles from "./Loading.module.css";

// Fills the window while something is on its way. The ring means nothing to a screen reader, which gets the word.
export default function Loading() {
  const t = useTranslations("Account");

  return (
    <main className={styles.loading}>
      <p className="spin" role="status">
        {t("loading")}
      </p>
    </main>
  );
}
