import { useTranslations } from "next-intl";
import { type RefObject, useState } from "react";
import Button from "@/components/Button";
import Day from "@/components/Day";
import Form from "@/components/Form";
import Input from "@/components/Input";
import { focusOnce } from "@/lib/focusOnce";
import { useWork } from "@/lib/useWork";
import Ask from "@/manager/shared/Ask";
import Buttons from "@/manager/shared/Buttons";
import { type Opened, statusLabel, type Wanted } from "./changes";
import Comments from "./Comments";
import Level from "./Level";
import styles from "./ReportDetails.module.css";

const MOST = 140; // characters in a note

// Everything about one report, and what can be done with it. `onChange` gets what to change: see changes.ts.
// Like `onDelete`, it throws when nothing was saved. Give it the report's id as `key`, so half-written text
// doesn't follow along to the next report. `headingRef` is for moving the focus here.
type Props = {
  report: Opened;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onChange: (changes: Wanted, version?: Opened["version"]) => unknown;
  onDelete: (version: Opened["version"]) => unknown;
};
type Kind = "note" | "delete";
export default function ReportDetails({ report, headingRef, onChange, onDelete }: Props) {
  const { danger, risk, fixed, shared, comments } = report;
  const t = useTranslations("Manager");
  // Pin the revision when the form opens. A background refresh must never authorize the draft.
  const [form, setForm] = useState<{ kind: Kind; version: Opened["version"] } | null>(null);
  const open = form?.kind;
  const start = (kind: Kind) => setForm({ kind, version: report.version });
  const stale = form && form.version !== report.version;
  const [status, save] = useWork(); // what was typed stays until it is saved

  // The button that had the focus is gone, so the heading takes it.
  const close = () => {
    setForm(null);
    headingRef.current?.focus();
  };

  // A report that gets fixed goes to the other tab, so then there is nothing here to close.
  const saveNote = async (text: string) => {
    const changes = fixed ? { shared: text } : { fixed: true, shared: text };
    if ((await save(() => onChange(changes, form!.version))) && fixed) close();
  };

  return (
    <article className={styles.details}>
      <header>
        <Level risk={risk} />
        <h2 ref={headingRef} tabIndex={-1}>
          {danger}
        </h2>
      </header>

      <Facts report={report} />

      {report.readOnly && <p role="alert">{t("unreadable.details")}</p>}
      {stale ? (
        <p role="alert">{t("conflict")}</p>
      ) : (
        status === "failed" && <p role="alert">{t("notSaved")}</p>
      )}

      {!open && (
        <Actions
          report={report}
          onFix={() => start("note")}
          onReopen={() => save(() => onChange({ fixed: false }))}
          onDelete={() => start("delete")}
        />
      )}

      {open === "note" && (
        <NoteForm
          start={shared?.text}
          button={t(fixed ? "note.save" : "fix.button")}
          disabled={stale || report.readOnly}
          onSave={saveNote}
          onCancel={close}
        />
      )}

      {open === "delete" && (
        <Ask
          title={t("remove.ask")}
          text={t("remove.text")}
          confirm={t("remove.confirm")}
          disabled={stale}
          onConfirm={() => save(() => onDelete(form!.version))}
          onCancel={close}
        />
      )}

      {fixed && (open !== "note" || stale) && (
        <Note
          shared={shared}
          disabled={report.readOnly || Boolean(open)}
          onEdit={() => start("note")}
        />
      )}

      {fixed !== null && (
        <Comments
          comments={comments}
          readOnly={report.readOnly}
          onAdd={(comment) => save(() => onChange({ comment }))}
        />
      )}
    </article>
  );
}

function Facts({ report }: { report: Opened }) {
  const { place, risk, date, fixed } = report;
  const t = useTranslations("Manager");
  const riskText = useTranslations("Risk");

  return (
    <dl className={styles.facts}>
      <dt>{t("details.place")}</dt>
      <dd>{place}</dd>
      <dt>{t("details.risk")}</dt>
      <dd>{riskText(risk ? `answers.${risk}` : "unknown")}</dd>
      <dt>{t("details.date")}</dt>
      <dd>
        <Day date={date} />
      </dd>
      <dt>{t("details.status")}</dt>
      <dd>{t(statusLabel(fixed))}</dd>
    </dl>
  );
}

// One that can't be read can only be deleted.
type Choices = { report: Opened; onFix: () => void; onReopen: () => void; onDelete: () => void };
function Actions({ report, onFix, onReopen, onDelete }: Choices) {
  const t = useTranslations("Manager");

  return (
    <Buttons>
      {!report.readOnly &&
        (report.fixed ? (
          <Button label={t("reopen.button")} variant="line" onClick={onReopen} />
        ) : (
          <Button label={t("fix.button")} onClick={onFix} />
        ))}
      <Button label={t("remove.button")} variant="line" onClick={onDelete} />
    </Buttons>
  );
}

type Shared = { shared: Opened["shared"]; disabled: boolean; onEdit: () => void };
function Note({ shared, disabled, onEdit }: Shared) {
  const t = useTranslations("Manager.note");

  return (
    <section>
      <h3>{t("title")}</h3>
      <p>{shared ? shared.text : t("none")}</p>
      <Button
        disabled={disabled}
        label={t(shared ? "edit" : "add")}
        variant="line"
        aria-label={t(shared ? "editLabel" : "addLabel")}
        onClick={onEdit}
      />
    </section>
  );
}

// The note is for everyone who scans the QR code, so the form has to say so. Left empty, the problem is fixed all the
// same, but nobody is told.
type Writing = {
  start?: string;
  button: string;
  onSave: (text: string) => void;
  onCancel: () => void;
  disabled?: boolean;
};
function NoteForm({ start = "", button, onSave, onCancel, disabled }: Writing) {
  const t = useTranslations("Manager");
  const [text, setText] = useState(start);

  return (
    <Form onSubmit={() => !disabled && onSave(text.trim())}>
      <Input
        ref={focusOnce}
        label={t("note.title")}
        help={t("note.help")}
        maxLength={MOST}
        autoComplete="off"
        placeholder={t("note.example")}
        value={text}
        onChange={setText}
      />
      <Buttons>
        <Button label={button} type="submit" disabled={disabled} />
        <Button label={t("cancel")} variant="line" onClick={onCancel} />
      </Buttons>
    </Form>
  );
}
