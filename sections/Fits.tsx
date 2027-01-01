import { useTranslations } from "next-intl";
import { Check, Close } from "@/components/Icons";
import Section from "@/components/Section";
import { b } from "@/components/tags";
import styles from "./Fits.module.css";

// What Uhoh is for, and where everything else goes. The widget stops what is serious or has happened: see lib/risks.ts.
export default function Fits() {
  const t = useTranslations("Fits");

  return (
    <Section id="fits" intro="Fits">
      <div className={styles.sides}>
        <div className={styles.yes}>
          <h3>{t("yes.title")}</h3>
          <ul>
            {(["shortcut", "routine", "tape", "fault"] as const).map((name) => (
              <li key={name}>
                <Check />
                <strong>{t(`yes.${name}`)}</strong>
              </li>
            ))}
          </ul>
        </div>
        <div className={styles.no}>
          <h3>{t("no.title")}</h3>
          <ul>
            {(["emergency", "serious", "happened", "wrong"] as const).map((name) => (
              <li key={name}>
                <Close />
                <span>{t.rich(`no.${name}`, { b })}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Section>
  );
}
