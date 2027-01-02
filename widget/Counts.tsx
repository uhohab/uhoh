import { useTranslations } from "next-intl";
import Title from "@/components/Title";
import styles from "./Counts.module.css";
import CrayonBar from "./CrayonBar";
import layout from "./Report.module.css";

// How many reports are open, fixed and deleted, for everyone who scans the QR code. So it shows if the managers leave
// problems as they are, or delete them. The longest bar is as wide as the card, and the others follow it.
const kinds = ["open", "fixed", "deleted"] as const;
export type Counts = Record<(typeof kinds)[number], number>;
export default function Counts({ counts }: { counts: Counts }) {
  const t = useTranslations("Report.counts");
  const most = Math.max(...kinds.map((kind) => counts[kind]));
  if (!most) return null;

  return (
    <section className={`${layout.card} ${styles.counts}`}>
      <Title of="Report.counts" />
      <dl>
        {kinds.map((kind) => (
          <div key={kind}>
            <dt>{t(kind)}</dt>
            <dd>{counts[kind]}</dd>
            <dd aria-hidden="true">
              <CrayonBar share={counts[kind] / most} />
            </dd>
          </div>
        ))}
      </dl>
      <p>{t("text")}</p>
    </section>
  );
}
