import styles from "./Slip.module.css";
import type { Content } from "./useReport";

// The report as a slip of paper, with a { label, value } on each row. Someone may let the browser translate the page, and
// then what is on it goes to Google or the like. It leaves out what has translate="no", and here it is what they wrote.
export default function Slip({ contents }: { contents: Content[] }) {
  return (
    <dl className={styles.slip}>
      {contents.map(({ label, value, isTyped }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd translate={isTyped ? "no" : undefined}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
