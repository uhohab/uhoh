import { useTranslations } from "next-intl";
import { type ComponentProps, type ElementType, useEffect, useEffectEvent, useId } from "react";
import { problemWith, type Rule } from "@/lib/fields";
import styles from "./Input.module.css";

// A text field or a select, which passes its new value to `onChange`. With `quiet` only screen readers get the label.
// They read the `help` too. `rule` is one of those in lib/fields.ts. The browser shows what is wrong, as it does with
// empty fields, and sends nothing until it is right.
type Props = Omit<ComponentProps<"input">, "onChange"> & {
  as?: ElementType;
  label: string;
  quiet?: boolean;
  help?: string;
  rule?: Rule;
  rows?: number;
  onChange?: (value: string) => void;
};
type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
export default function Input({
  as: Element = "input",
  label,
  quiet,
  help,
  rule,
  onChange,
  ...props
}: Props) {
  const t = useTranslations("Fields");
  const id = useId();

  const change = ({ target }: { target: Field }) => {
    const problem = problemWith(target.value, {
      rule: rule ?? (props.type as Rule),
      required: props.required,
    });
    target.setCustomValidity(problem ? t(problem) : "");
    onChange?.(target.value);
  };

  // The page shows before its code has started. What someone, or their browser, has filled in by then counts too.
  const catchUp = useEffectEvent(() => {
    const target = document.getElementById(id) as Field;
    if (target.value !== (props.value ?? "")) change({ target });
  });
  useEffect(() => catchUp(), []);

  return (
    <div className={styles.input}>
      <label htmlFor={id} className={quiet ? "sr-only" : undefined}>
        {label}
      </label>
      {help && <p id={`${id}-help`}>{help}</p>}
      <Element
        id={id}
        aria-describedby={help ? `${id}-help` : undefined}
        onChange={change}
        {...props}
      />
    </div>
  );
}
