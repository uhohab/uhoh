import { useTranslations } from "next-intl";
import Button from "@/components/Button";
import Section from "@/components/Section";
import SignUpButton from "@/components/SignUpButton";
import Title from "@/components/Title";
import { email } from "@/lib/company";
import styles from "./Contact.module.css";

// The last call to action. The second button shows the address itself, for those who write their emails somewhere else.
export default function Contact() {
  const t = useTranslations("Contact");

  return (
    <Section id="contact">
      <div className={styles.banner}>
        <Title of="Contact" />
        <p className="lead">{t("text")}</p>
        <div className="actions">
          <SignUpButton />
          <Button label={email} href={`mailto:${email}`} variant="line" />
        </div>
      </div>
    </Section>
  );
}
