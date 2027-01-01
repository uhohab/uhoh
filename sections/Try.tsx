import { useTranslations } from "next-intl";
import Image from "next/image";
import BrowserText from "@/components/BrowserText";
import Section from "@/components/Section";
import { b } from "@/components/tags";
import Title from "@/components/Title";
import sticker from "@/public/widget/sticker.svg";
import DemoReport from "@/widget/DemoReport";
import styles from "./Try.module.css";

// The product itself, ready to try on a yellow stage, next to the sticker it starts from and why it asks for no name.
export default function Try() {
  const t = useTranslations("Try");

  return (
    <Section id="try">
      <div className={`title-beside ${styles.stage}`}>
        <div className={styles.about}>
          <Image src={sticker} alt="" loading="eager" fetchPriority="low" />
          <Title of="Try" />
          <p className="lead">{t("text")}</p>
          <p>{t.rich("why", { b })}</p>
        </div>
        <BrowserText parts={["Report", "Risk", "Examples"]}>
          <DemoReport />
        </BrowserText>
      </div>
    </Section>
  );
}
