import { useTranslations } from "next-intl";
import { Plus } from "@/components/Icons";
import Section from "@/components/Section";
import Title from "@/components/Title";
import styles from "./Questions.module.css";

// First if it is anything for them, then if they can trust it, and last what it takes to start.
const questions = [
  "system",
  "urgent",
  "whistle",
  "who",
  "read",
  "nonsense",
  "cost",
  "start",
] as const;

// Questions that unfold. <details> does this without any JavaScript.
export default function Questions() {
  const t = useTranslations("Questions");

  return (
    <Section id="questions">
      <div className="title-beside">
        <Title of="Questions" />
        <div className={styles.list}>
          {questions.map((name) => (
            <details key={name}>
              <summary>
                {t(`${name}.question`)}
                <Plus />
              </summary>
              <p>{t(`${name}.answer`)}</p>
            </details>
          ))}
        </div>
      </div>
    </Section>
  );
}
