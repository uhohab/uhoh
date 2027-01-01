import { useTranslations } from "next-intl";
import Section from "@/components/Section";
import styles from "./Steps.module.css";

// How it works, in three steps. The big numbers are hidden from screen readers, which count the list anyway.
export default function Steps() {
  const t = useTranslations("Steps");

  return (
    <Section id="steps" intro="Steps">
      <ol className={`thirds ${styles.steps}`}>
        {(["put", "scan", "fix"] as const).map((step, index) => (
          <li key={step}>
            <em aria-hidden="true">{`0${index + 1}`}</em>
            <h3>{t(`${step}.title`)}</h3>
            <p>{t(`${step}.text`)}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}
