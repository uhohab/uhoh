import { useTranslations } from "next-intl";
import Image from "next/image";
import Button from "@/components/Button";
import SignUpButton from "@/components/SignUpButton";
import { slogan, source } from "@/lib/company";
import dropFile from "@/public/drop.svg" with { type: "text" };
import drawing from "@/public/hero.svg";
import stampFile from "@/public/stamp.svg" with { type: "text" };
import styles from "./Hero.module.css";

// These two are part of the page. As a file of its own, the ring of the stamp would show up a moment after the words in
// it, and the drops couldn't be stopped.
const [, ring] = stampFile.match(/ d="([^"]+)"/)!;
const [, box, drop] = dropFile.match(/ viewBox="([^"]+)".* d="([^"]+)"/)!;

// The top of the page: the drawing, the headline, the claim, the main buttons, and a stamp that leads to the code.
export default function Hero() {
  const t = useTranslations("Hero");
  const [start, end] = slogan;

  return (
    <section className={`wrap ${styles.hero}`} id="top">
      <div className={styles.drawing}>
        {/* Decorative, so it has no alt text. Preloaded, because it is the first thing people see. */}
        <Image src={drawing} alt="" preload />
        {/* What moves for more than five seconds must be possible to stop (WCAG 2.2.2). This works without JavaScript. */}
        <input
          className={styles.pause}
          type="checkbox"
          autoComplete="off"
          aria-label={t("pause")}
        />
        <svg className={styles.drops} viewBox={box} aria-hidden="true">
          <path d={drop} />
          <path d={drop} />
        </svg>
      </div>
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
