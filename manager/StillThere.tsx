import { useTranslations } from "next-intl";
import { useId, useLayoutEffect, useRef } from "react";
import Button from "@/components/Button";
import styles from "./StillThere.module.css";

// Asks if anyone is there, a while before a login ends because nobody uses it. Not everyone is quick, and what they
// have typed would be gone. Any press or key is a yes: see useAccount.ts.
export default function StillThere({ onStay }: { onStay: () => unknown }) {
  const t = useTranslations("Account.still");
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close(); // so the focus goes back to where it was
  }, []);

  return (
    <dialog
      ref={dialog}
      className={styles.still}
      role="alertdialog"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-text`}
    >
      <h2 id={`${id}-title`}>{t("title")}</h2>
      <p id={`${id}-text`}>{t("text")}</p>
      <Button label={t("button")} onClick={onStay} />
    </dialog>
  );
}
