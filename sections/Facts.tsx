import { useTranslations } from "next-intl";
import Art from "@/components/Art";
import Section from "@/components/Section";
import Title from "@/components/Title";
import styles from "./Facts.module.css";

// What it takes to report. Change a number when the product changes.
const numbers = { codes: 1, questions: 4, names: 0 };

// The dark card with a drawing and a row of numbers. `scan` is the one drawing made for a dark background.
export default function Facts() {
  const t = useTranslations("Facts");

  return (
    <Section id="facts">
      <div className={styles.card}>
        <div className={styles.text}>
          <p className={styles.eyebrow}>{t("eyebrow")}</p>
          <Title of="Facts" />
          <p className="lead">{t("text")}</p>
        </div>
        <Art name="scan" className={styles.art} />
        <ul>
          {Object.entries(numbers).map(([name, number]) => (
            <li key={name}>
              <b>{number}</b> {t(name as keyof typeof numbers)}
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}
