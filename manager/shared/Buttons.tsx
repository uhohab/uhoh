import type { ReactNode } from "react";
import styles from "./Buttons.module.css";

// A fieldset disables every action together, including buttons supplied by the caller.
type Props = { children: ReactNode; disabled?: boolean };
export default function Buttons({ children, disabled }: Props) {
  const Group = disabled === undefined ? "div" : "fieldset";
  return (
    <Group className={styles.buttons} disabled={disabled}>
      {children}
    </Group>
  );
}
