import { useTranslations } from "next-intl";
import Image from "next/image";
import { useState } from "react";
import Button from "@/components/Button";
import Check from "@/components/Check";
import { b } from "@/components/tags";
import phone from "@/public/widget/phone.svg";
import styles from "./Before.module.css";
import type { Answers } from "./useReport";

const points = ["sensitive", "traces"] as const;

// What to know before the first question. Nobody gets any further without saying that they have read it.
//
// `urgent` comes first: even a report that is sent at once is an email that someone has to read.
//
// Then `text`, in two points, with what to do before the reasons for it. Whoever came here on the wifi at work, or
// opened a link on a computer from there, has been seen already when this shows, and the sticker doesn't warn them. It is
// too late to turn wifi off now, but a report from another day isn't from the day when they were seen.
//
// A manager can give each person a link or a QR code of their own, and see whose it was. Email and chat can show who
// opened a link, also when everyone got the same. Nothing here can tell, but whoever got it knows how.
//
// The phone rings all the time. Whoever finds it hard to read next to something that moves can tap it, so it stops: WCAG
// asks for a way to do that.
type Props = { hasRead?: boolean; onChange: (answer: Answers) => void; onNext: () => void };
export default function Before({ hasRead = false, onChange, onNext }: Props) {
  const t = useTranslations("Report");
  const [isStill, setIsStill] = useState(false);

  return (
    <>
      <div className={`${styles.notice} ${styles.urgent}`}>
        <button
          type="button"
          aria-label={t("before.still")}
          aria-pressed={isStill}
          onClick={() => setIsStill(!isStill)}
        >
          <Image src={phone} alt="" loading="eager" />
        </button>
        <p>{t.rich("urgent", { b })}</p>
      </div>
      <div className={styles.notice}>
        <ul>
          {points.map((point) => (
            <li key={point}>{t.rich(`before.text.${point}`, { b })}</li>
          ))}
        </ul>
      </div>
      <Check checked={hasRead} onChange={(event) => onChange({ hasRead: event.target.checked })}>
        {t("before.read")}
      </Check>
      <Button label={t("before.button")} variant="accent" disabled={!hasRead} onClick={onNext} />
    </>
  );
}
