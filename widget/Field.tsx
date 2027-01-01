import type { ChangeEvent, ComponentProps, ElementType } from "react";
import styles from "./Field.module.css";

// For what someone writes in a report. Otherwise the browser may save it on the phone, to fill it in again, or send it
// to its maker to check the spelling.
export const staysHere = { autoComplete: "off", spellCheck: false };

// A text field with its question above it. With `rows` it is higher than one line, and shows how many characters are left.
// Screen readers skip the number, or it would be part of the question.
type Props = Omit<ComponentProps<"input">, "onChange"> & {
  label: string;
  value: string;
  rows?: number;
  onChange: (value: string) => void;
};
export default function Field({ label, rows, maxLength, onChange, ...props }: Props) {
  const Element = (rows ? "textarea" : "input") as ElementType;

  return (
    <label className={styles.field}>
      {label}
      <span className={styles.box}>
        <Element
          rows={rows}
          maxLength={maxLength}
          onChange={({ target }: ChangeEvent<HTMLInputElement>) => onChange(target.value)}
          {...props}
        />
        {rows && maxLength && (
          <span className={styles.left} aria-hidden="true">
            {maxLength - props.value.length}
          </span>
        )}
      </span>
    </label>
  );
}
