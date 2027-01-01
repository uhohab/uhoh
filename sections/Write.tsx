"use client";

import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import { useId, useRef, useState } from "react";
import Button from "@/components/Button";
import Form from "@/components/Form";
import { Close } from "@/components/Icons";
import Input from "@/components/Input";
import { useDocumentLinks } from "@/components/tags";
import { api } from "@/lib/api";
import { email as ours } from "@/lib/company";
import { focusOnce } from "@/lib/focusOnce";
import { useWork } from "@/lib/useWork";
import type { Person } from "@/lib/people";
import mail from "@/public/mail.svg";
import styles from "./Write.module.css";

// An envelope that opens a form for writing to one of us. It sits in the corner of what it is in. Our server sends what
// they write on as an email: see server/message.ts. It stays if they close the form, until it is sent.
type Props = { to: Person["id"]; name: string };
export default function Write({ to, name }: Props) {
  const t = useTranslations("Write");
  const language = useLocale();
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [email, setEmail] = useState("");
  const [text, setText] = useState("");
  const [isSent, setIsSent] = useState(false);
  const [status, run] = useWork();
  const links = useDocumentLinks({ target: "_blank" }); // so what they have typed here stays

  const open = () => {
    setIsSent(false);
    dialog.current!.showModal();
  };
  const close = () => dialog.current!.close();
  const send = async () => {
    const data = { to, email, text, language };
    if (!(await run(() => api("message", { method: "POST", data, anonymous: true })))) return;
    setText("");
    setIsSent(true);
  };

  return (
    <>
      <div className={styles.open}>
        <Button
          label={t("button", { name })}
          icon={<Image src={mail} alt="" />}
          title={t("button", { name })}
          onClick={open}
          aria-haspopup="dialog"
        />
      </div>
      <dialog ref={dialog} className={styles.dialog} aria-labelledby={title} closedby="any">
        <h3 id={title}>{t(isSent ? "sent.title" : "button", { name })}</h3>
        {isSent ? (
          <>
            <p id={`${title}-sent`}>{t("sent.text", { email })}</p>
            <div>
              <Button
                ref={focusOnce}
                label={t("close")}
                onClick={close}
                aria-describedby={`${title}-sent`} // so it is read aloud too
              />
            </div>
          </>
        ) : (
          <Form onSubmit={send}>
            <p>{t.rich("text", links)}</p>
            <Input
              label={t("email")}
              type="email"
              autoComplete="email"
              maxLength={254}
              required
              value={email}
              onChange={setEmail}
            />
            <Input
              as="textarea"
              label={t("message")}
              rows={5}
              maxLength={5_000}
              required
              value={text}
              onChange={setText}
            />
            <div>
              <Button type="submit" label={t("send")} disabled={status === "busy"} />
            </div>
            <p role="status">{status === "failed" && t("failed", { email: ours })}</p>
          </Form>
        )}
        <div className={styles.close}>
          <Button label={t("close")} icon={<Close />} variant="line" onClick={close} />
        </div>
      </dialog>
    </>
  );
}
