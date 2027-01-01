import { useTranslations } from "next-intl";
import { encode } from "uqr";
import Logo from "@/components/Logo";
import { b } from "@/components/tags";
import { DEMO_ID } from "@/lib/sticker";
import styles from "./Sticker.module.css";

// What goes up on the wall, looking like the drawing of it on the site, in the language of the page. The QR code is
// made here and not by some website, as it holds the organization's `link`: see lib/sticker.ts. The ID shows people
// that they are in the right place. In the demo it says so, or someone could print that one and hang it up.
//
// It doesn't ask people to turn wifi off: the page does, for what is sensitive, and Settings asks the managers
// to tell people. See widget/Before.tsx.
type Props = { organization: string; link: string };
export default function Sticker({ organization, link }: Props) {
  const t = useTranslations("Settings.sticker");
  const report = useTranslations("Report"); // the same words as on the page that it leads to
  const { data, size } = encode(link, { ecc: "M", border: 0 });
  const squares = data.flatMap((row, y) =>
    row.map((isDark, x) => (isDark ? `M${x} ${y}h1v1h-1z` : "")),
  );

  return (
    <div className={styles.sticker}>
      <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={t("code")}>
        <path d={squares.join("")} shapeRendering="crispEdges" />
      </svg>
      <p className={styles.name}>{report("name")}</p>
      <p>{report.rich("urgent", { b })}</p>
      <div className={styles.bottom}>
        <Logo />
        <span>{`${organization === DEMO_ID ? "Demo\n" : ""}ID ${organization}`}</span>
      </div>
    </div>
  );
}
