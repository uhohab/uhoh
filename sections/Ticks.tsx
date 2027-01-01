import type { ReactNode } from "react";
import { Check } from "@/components/Icons";
import styles from "./Ticks.module.css";

// A list of short points, each with a tick. The text may hold links.
export default function Ticks({ items }: { items: { name: string; text: ReactNode }[] }) {
  return (
    <ul className={styles.ticks}>
      {items.map(({ name, text }) => (
        <li key={name}>
          <Check />
          <p>{text}</p>
        </li>
      ))}
    </ul>
  );
}
