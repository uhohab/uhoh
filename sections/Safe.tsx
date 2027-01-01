import { useLocale, useTranslations } from "next-intl";
import Art from "@/components/Art";
import Button from "@/components/Button";
import Section from "@/components/Section";
import { linkTo } from "@/components/tags";
import Title from "@/components/Title";
import { source } from "@/lib/company";
import styles from "./Safe.module.css";
import Ticks from "./Ticks";

// Why it is safe to report: a picture next to a text with a list of points.
export default function Safe() {
  const t = useTranslations("Safe");
  const locale = useLocale();

  return (
    <Section id="safe">
      <div className={styles.panel}>
        <Art name="sit" className={styles.art} />
        <div className={styles.text}>
          <Title of="Safe" />
          <p>{t("text")}</p>
          <Ticks
            items={(["name", "day", "key", "stolen", "open"] as const).map((name) => ({
              name,
              text: t.rich(name, { source: linkTo(source) }),
            }))}
          />
          <Button label={t("more")} href={`/${locale}/privacy`} />
        </div>
      </div>
    </Section>
  );
}
