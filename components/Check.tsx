import type { ComponentProps } from "react";
import styles from "./Check.module.css";

// A box to tick before the form can be sent: the browser itself says so if it is empty. When
// someone reloads a page, Firefox would tick it again: `autoComplete` says not to. Everything else goes to the box.
export default function Check({ children, ...props }: ComponentProps<"input">) {
  return (
    <label className={styles.check}>
      <input type="checkbox" required autoComplete="off" {...props} />
      <span>{children}</span>
    </label>
  );
}
