import { useTranslations } from "next-intl";
import Image from "next/image";
import Button from "@/components/Button";
import SignUpButton from "@/components/SignUpButton";
import { slogan, source } from "@/lib/company";
import drawing from "@/public/hero.svg";
import stamp from "@/public/stamp.svg" with { type: "text" };
import styles from "./Hero.module.css";

// The ring of the stamp is part of the page. A file of its own would show up a moment after the words in it.
const [, ring] = stamp.match(/ d="([^"]+)"/)!;

// The top of the page: the drawing, the headline, the claim, the main buttons, and a stamp that leads to the code.
export default function Hero() {
  const t = useTranslations("Hero");
  const [start, end] = slogan;

  return (
    <section className={`wrap ${styles.hero}`} id="top">
      {/* Decorative, so it has no alt text. Preloaded, because it is the first thing people see. */}
      <Image className={styles.drawing} src={drawing} alt="" preload />
      <h1 lang="en">
        {start} <em>{end}</em>
      </h1>
      <p className="lead">{t("text")}</p>
      <div className={`actions ${styles.buttons}`}>
        <SignUpButton variant="accent" />
        <Button label={t("try")} href="#try" variant="line" />
      </div>
      {/* Up beside the drawing, but last here, so keyboards and screen readers get to the buttons first. */}
      <a className={styles.stamp} href={source}>
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <path fill="currentColor" d={ring} />
        </svg>
        <span>{t.rich("stamp", { em: (words) => <em>{words}</em> })}</span>
      </a>
    </section>
  );
}
