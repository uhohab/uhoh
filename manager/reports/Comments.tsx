import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import Button from "@/components/Button";
import Day from "@/components/Day";
import Form from "@/components/Form";
import Input from "@/components/Input";
import Buttons from "@/manager/shared/Buttons";
import styles from "./Comments.module.css";
import type { Line } from "./data";

const MOST = 500; // characters

// Only the managers see them. `onAdd` says whether it was saved, and what was typed stays until it is.
type Props = {
  comments: Line[];
  onAdd: (comment: string) => Promise<boolean>;
  readOnly?: boolean;
};
export default function Comments({ comments, onAdd, readOnly }: Props) {
  const t = useTranslations("Manager.comments");
  const [text, setText] = useState("");
  const title = useRef<HTMLHeadingElement>(null);

  const add = async () => {
    if (!(await onAdd(text.trim()))) return;
    setText("");
    title.current?.focus(); // the button can't be pressed until there is something new to add
  };

  return (
    <section>
      <div>
        <h3 ref={title} tabIndex={-1}>
          {t("title")}
        </h3>
        <p className={styles.help}>{t("help")}</p>
      </div>
      {comments.length > 0 && (
        <ul className={styles.comments}>
          {comments.map((comment, index) => (
            <li key={index}>
              <Day date={comment.date} />
              <p>{comment.text}</p>
            </li>
          ))}
        </ul>
      )}
      {!readOnly && (
        <Form onSubmit={add}>
          <Input
            as="textarea"
            label={t("label")}
            quiet
            rows={2}
            maxLength={MOST}
            placeholder={t("example")}
            value={text}
            onChange={setText}
          />
          <Buttons>
            <Button label={t("button")} type="submit" variant="line" disabled={!text.trim()} />
          </Buttons>
        </Form>
      )}
    </section>
  );
}
