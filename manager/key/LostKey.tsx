import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";
import Button from "@/components/Button";
import Form from "@/components/Form";
import { focusOnce } from "@/lib/focusOnce";
import Buttons from "@/manager/shared/Buttons";
import Card from "@/manager/shared/Card";
import Check from "@/components/Check";
import styles from "./LostKey.module.css";
import NewKey from "./NewKey";

const effects = ["reports", "stickers", "managers"] as const; // what happens, the worst first

// Starting over with a new key when the old one is lost. It opens nothing: the reports from before stay locked for
// good. So it first says what happens, and they have to say that nobody still has the old one. `onSave` gets the new
// words.
type Props = {
  organization: string;
  onSave: (phrase: string) => unknown;
  onCancel: () => void;
  below?: ReactNode;
};
export default function LostKey({ organization, onSave, onCancel, below }: Props) {
  const t = useTranslations("Settings.key.lost");
  const cancel = useTranslations("Manager")("cancel");
  const [isSure, setIsSure] = useState(false);

  return (
    <Card below={below}>
      {isSure ? (
        <NewKey organization={organization} onSave={onSave} />
      ) : (
        <Form onSubmit={() => setIsSure(true)}>
          <h1 ref={focusOnce} tabIndex={-1}>
            {t("title")}
          </h1>
          <p>{t("text")}</p>
          <ul className={styles.effects}>
            {effects.map((effect) => (
              <li key={effect}>{t(effect)}</li>
            ))}
          </ul>
          <Check>{t("accept")}</Check>
          <Buttons>
            <Button label={t("confirm")} type="submit" />
            <Button label={cancel} variant="line" onClick={onCancel} />
          </Buttons>
        </Form>
      )}
    </Card>
  );
}
