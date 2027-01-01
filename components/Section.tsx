import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { Part } from "@/i18n/request";
import styles from "./Section.module.css";
import Title from "./Title";

// A page section with the shared width and spacing. `id` is what links on the page point to.
// With `intro`, a part of the language files such as "Steps", it opens with the heading and the text of that part.
type Props = { id: string; intro?: Part<"title" | "text">; children: ReactNode };
export default function Section({ id, intro, children }: Props) {
  return (
    <section className={`wrap ${styles.section}`} id={id}>
      {intro && <Intro of={intro} />}
      {children}
    </section>
  );
}

function Intro({ of }: { of: Part<"title" | "text"> }) {
  const t = useTranslations(of as "Steps");

  return (
    <div className={styles.intro}>
      <Title of={of} />
      <p className="lead">{t("text")}</p>
    </div>
  );
}
