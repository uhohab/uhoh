import styles from "./Choices.module.css";

// Answers to tap. A `text` says more about one of them, and `chosen` is the value picked so far.
type Props<Value> = {
  answers: { value: Value; label: string; text?: string }[];
  chosen?: Value;
  onChoose: (value: Value) => void;
};
export default function Choices<Value extends string>({ answers, chosen, onChoose }: Props<Value>) {
  return (
    <ul className={styles.choices}>
      {answers.map(({ value, label, text }) => (
        <li key={value}>
          <button
            className={styles.choice}
            type="button"
            aria-pressed={value === chosen}
            onClick={() => onChoose(value)}
          >
            <span>
              {label}
              {text && <small> {text}</small>}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
