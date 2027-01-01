import type { ComponentProps, CSSProperties } from "react";
import styles from "./CrayonBar.module.css";

// A crayon line on a pale track. `share` is how much of it to show, from 0 to 1. At 0 nothing shows, but it keeps its
// place. Everything else goes to the element, such as a role; without one, write the number next to it for screen
// readers.
type Props = ComponentProps<"div"> & { share: number };
export default function CrayonBar({ share, ...props }: Props) {
  return (
    <div
      className={styles.bar}
      data-empty={!share}
      style={{ "--share": share } as CSSProperties}
      {...props}
    />
  );
}
