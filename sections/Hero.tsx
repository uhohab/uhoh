import { useTranslations } from "next-intl";
import Image from "next/image";
import Button from "@/components/Button";
import SignUpButton from "@/components/SignUpButton";
import { linkTo } from "@/components/tags";
import { slogan, source } from "@/lib/company";
import drop from "@/public/drop.svg";
import drawing from "@/public/hero.svg";
import stamp from "@/public/stamp.svg" with { type: "text" };
import styles from "./Hero.module.css";

// The ring of the stamp is part of the page. A file of its own would show up a moment after the words in it.
const [, ring] = stamp.match(/ d="([^"]+)"/)!;

// Where the number under the headline comes from: 3,254 employees in Sweden said why they had kept quiet about a problem at
// work, and 1,706 of them did so out of fear at least sometimes (pages 44 and 78). That is 23% of the 7,297 who took part,
// and they stand for 4.08 million employees (page 27), which makes 950,000.
const study =
  "https://www.av.se/globalassets/filer/publikationer/kunskapssammanstallningar/tystnad-och-tystnadskulturer-bland-anstallda-i-svenskt-arbetsliv.pdf";

// The top of the page: the drawing, the headline, the problem we solve, the main buttons, and a stamp that leads to the code.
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
        <div className={styles.drops}>
          <Image src={drop} alt="" loading="eager" />
          <Image src={drop} alt="" loading="eager" />
        </div>
      </div>
      <h1 lang="en">
        {start} <em>{end}</em>
      </h1>
      <p className="lead">{t.rich("text", { study: linkTo(study, { title: t("study") }) })}</p>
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
