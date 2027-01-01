import { useTranslations } from "next-intl";
import Section from "@/components/Section";
import Title from "@/components/Title";
import styles from "./Why.module.css";

// Why Uhoh exists: big statements, each with an underlined heading beside it.
export default function Why() {
  const t = useTranslations("Why");

  return (
    <Section id="why">
      <div className={styles.list}>
        {(["uhoh", "heard"] as const).map((name) => (
          <div className="title-beside" key={name}>
            <Title of={`Why.${name}`} />
            <p className={styles.text}>{t(`${name}.text`)}</p>
          </div>
        ))}
      </div>
    </Section>
  );
}
