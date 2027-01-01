import { useLocale, useTranslations } from "next-intl";
import Art from "@/components/Art";
import Button from "@/components/Button";
import { ArrowRight } from "@/components/Icons";
import Section from "@/components/Section";
import styles from "./Cards.module.css";

// What a report leads to, as three picture cards. Each one leads to where it can be seen. The heading holds the link,
// and its styles stretch it over the whole card.
export default function Cards() {
  const t = useTranslations("Cards");
  const locale = useLocale();
  const cards = [
    { name: "list", art: "report", href: `/${locale}/manager/demo` },
    { name: "answer", art: "talk", href: `/${locale}/report` },
    { name: "everyone", art: "team", href: "#try" },
  ] as const;

  return (
    <Section id="cards" intro="Cards">
      <ul className={`thirds ${styles.cards}`}>
        {cards.map(({ name, art, href }) => (
          <li key={name}>
            <Art name={art} className={styles.art} />
            <div className={styles.text}>
              <h3>
                <a className={styles.link} href={href}>
                  {t(`${name}.title`)}
                </a>
              </h3>
              <p>{t(`${name}.text`)}</p>
              <div className={styles.arrow}>
                <Button as="span" icon={<ArrowRight />} aria-hidden="true" />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}
