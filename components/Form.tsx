import type { ReactNode, SubmitEvent } from "react";
import styles from "./Form.module.css";

// Let the browser validate the fields and handle Enter, then submit without reloading.
type Props = { onSubmit: () => unknown; className?: string; children: ReactNode };
export default function Form({ onSubmit, className = "", children }: Props) {
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    onSubmit();
  };

  return (
    <form className={`${styles.form} ${className}`} onSubmit={submit}>
      {children}
    </form>
  );
}
