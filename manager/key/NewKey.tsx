import { useTranslations } from "next-intl";
import { useState } from "react";
import Button from "@/components/Button";
import Form from "@/components/Form";
import { focusOnce } from "@/lib/focusOnce";
import { cleanPhrase, newPhrase } from "@/lib/phrase";
import { useWork } from "@/lib/useWork";
import Step from "@/manager/shared/Step";
import styles from "./NewKey.module.css";

// Makes a key and shows it this once. Before it is used, one of the words has to come from the paper. Otherwise nobody
// might have printed it, or the page could have loaded again since then, with other words than those on the paper. And
// without the right words, every report is lost. `onSave` gets them, and throws if the key wasn't saved. A browser that
// translates the page has to leave the words alone: others open nothing.
type Props = { organization: string; onSave: (phrase: string) => unknown };
export default function NewKey({ organization, onSave }: Props) {
  const t = useTranslations("Account");
  const [phrase] = useState(newPhrase);
  const words = phrase.split(" ");
  const [asked] = useState(() => Math.floor(Math.random() * words.length)); // which word to look for on the paper
  const [isPrinted, setIsPrinted] = useState(false);
  const [status, save] = useWork();

  const check = async (typed: string) => {
    if (cleanPhrase(typed) !== words[asked]) throw new Error("Another word");
    await save(() => onSave(phrase));
  };

  if (isPrinted)
    return (
      <Step
        of="Account.paper"
        onSubmit={check}
        more={status === "failed" && <p role="alert">{t("paper.notSaved")}</p>}
        values={{ number: asked + 1 }}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
      >
        <Button label={t("paper.back")} variant="line" onClick={() => setIsPrinted(false)} />
      </Step>
    );
  return (
    <Form onSubmit={() => setIsPrinted(true)}>
      <h1 ref={focusOnce} tabIndex={-1}>
        {t("newKey.title")}
      </h1>
      <p>{t("newKey.text")}</p>
      <ol className={styles.words} lang="en" translate="no">
        {words.map((word, index) => (
          <li key={index}>{word}</li>
        ))}
      </ol>
      <p>{`ID ${organization}. ${t("newKey.help")}`}</p>
      <div className={styles.unprinted}>
        <Button label={t("newKey.print")} variant="line" onClick={() => window.print()} />
        <Button label={t("newKey.button")} type="submit" />
      </div>
    </Form>
  );
}
