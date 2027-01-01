import { useTranslations } from "next-intl";
import Button from "@/components/Button";
import styles from "./Danger.module.css";
import Field, { staysHere } from "./Field";
import type { Answers } from "./useReport";

// What the visitor has noticed, in a few words. There is no list of problems to pick from: it could never cover
// everything, and sorting the reports is for whoever gets them. There are no photos either: hands, clothes, a
// reflection or just the angle can show who took one.
type Props = { typed?: string; onChange: (answer: Answers) => void; onNext: () => void };
export default function Danger({ typed = "", onChange, onNext }: Props) {
  const t = useTranslations("Report.danger");

  return (
    <>
      <Field
        label={t("ask")}
        rows={6}
        maxLength={140}
        {...staysHere}
        placeholder={t("example")}
        value={typed}
        onChange={(value) => onChange({ danger: value })}
      />

      <div className={styles.end}>
        <p>{t("rule")}</p>
        <Button label={t("button")} variant="accent" disabled={!typed.trim()} onClick={onNext} />
      </div>
    </>
  );
}
