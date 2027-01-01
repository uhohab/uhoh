import { getTranslations } from "next-intl/server";
import BrowserText from "@/components/BrowserText";
import Scanned from "@/widget/Scanned";
import styles from "../standalone.module.css";

export async function generateMetadata() {
  const t = await getTranslations("Report");
  return { title: t("name"), robots: { index: false } }; // it is for those who have the sticker
}

// The page that opens when someone scans the QR code on the wall.
export default function ReportPage() {
  return (
    <main className={styles.report}>
      <BrowserText parts={["Report", "Risk", "Examples"]}>
        <Scanned />
      </BrowserText>
    </main>
  );
}
