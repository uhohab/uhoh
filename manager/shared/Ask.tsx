import { useTranslations } from "next-intl";
import { useState } from "react";
import Button from "@/components/Button";
import Input from "@/components/Input";
import { focusOnce } from "@/lib/focusOnce";
import styles from "./Ask.module.css";
import Buttons from "./Buttons";

const bare = (text: string) => text.toUpperCase().replace(/[^0-9A-Z]/g, ""); // small letters and a missing dash are fine

// Asks once more before something that can't be undone. The focus goes to "Cancel", the safe way out. With an `id`,
// that has to be typed first, under the words in `label`. That is for what is too big for a slip of the hand.
type Props = {
  title: string;
  text: string;
  id?: string;
  label?: string;
  confirm: string;
  disabled?: boolean | null;
  onConfirm: () => unknown;
  onCancel: () => void;
};
export default function Ask({
  title,
  text,
  id,
  label,
  confirm,
  disabled,
  onConfirm,
  onCancel,
}: Props) {
  const t = useTranslations("Manager");
  const [typed, setTyped] = useState("");

  return (
    <div className={styles.ask} role="group" aria-label={title}>
      <h3>{title}</h3>
      <p>{text}</p>
      {id && (
        <Input
          label={label!}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={typed}
          onChange={setTyped}
        />
      )}
      <Buttons>
        <Button
          label={confirm}
          disabled={disabled || (Boolean(id) && bare(typed) !== bare(id!))}
          onClick={onConfirm}
        />
        <Button ref={focusOnce} label={t("cancel")} variant="line" onClick={onCancel} />
      </Buttons>
    </div>
  );
}
