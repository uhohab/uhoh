import { useTranslations } from "next-intl";
import Button from "@/components/Button";
import Form from "@/components/Form";
import Field, { staysHere } from "./Field";
import styles from "./Place.module.css";
import type { Answers } from "./useReport";

// Where the problem is, in a few words. There are no places to pick from, such as those in earlier reports: people can
// type anything, names too, so someone would have to approve each one before everyone sees it.
type Props = { typed?: string; onChange: (answer: Answers) => void; onNext: () => void };
export default function Place({ typed = "", onChange, onNext }: Props) {
  const t = useTranslations("Report.place");

  return (
    <Form className={styles.form} onSubmit={onNext}>
      <Field
        label={t("ask")}
        type="text"
        maxLength={60}
        {...staysHere}
        enterKeyHint="next"
        placeholder={t("example")}
        value={typed}
        onChange={(value) => onChange({ place: value })}
      />
      <Button label={t("button")} type="submit" variant="accent" disabled={!typed.trim()} />
    </Form>
  );
}
