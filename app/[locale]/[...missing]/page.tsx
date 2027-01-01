import { useLocale, useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import Art from "@/components/Art";
import Button from "@/components/Button";
import Title from "@/components/Title";
import styles from "../standalone.module.css";

// Built once in each language, as /sv/404 and /en/404. server/pages.ts shows it at every address that doesn't exist.
export const generateStaticParams = () => [{ missing: ["404"] }];

export async function generateMetadata() {
  const t = await getTranslations("NotFound");
  return { title: t("title") };
}

export default function NotFound() {
  const t = useTranslations("NotFound");
  const locale = useLocale();

  return (
    <main className={styles.missing}>
      <Art name="missing" className={styles.art} />
      <Title as="h1" of="NotFound" />
      <Button label={t("home")} href={`/${locale}`} />
    </main>
  );
}
