import { useTranslations } from "next-intl";
import { useState } from "react";
import Button from "@/components/Button";
import Form from "@/components/Form";
import Input from "@/components/Input";
import { nobody } from "@/lib/customers";
import { focusOnce } from "@/lib/focusOnce";
import { useWork } from "@/lib/useWork";
import Buttons from "@/manager/shared/Buttons";
import CustomerFields from "@/manager/shared/CustomerFields";
import type { Server } from "./server";

// Says who the organization is once more, when that has changed. What it said before can't show here: only we can open
// it.
export default function Customer({ server }: { server: Server }) {
  const t = useTranslations("Settings.customer");
  // "open" shows the form. After it comes "saved" or "closed".
  const [stage, setStage] = useState<"open" | "saved" | "closed" | null>(null);

  return (
    <section>
      <h2>{t("title")}</h2>
      {stage === "open" ? (
        <CustomerForm
          server={server}
          onSaved={() => setStage("saved")}
          onCancel={() => setStage("closed")}
        />
      ) : (
        <>
          <p>{t("text")}</p>
          {stage === "saved" && (
            <p ref={focusOnce} role="status" tabIndex={-1}>
              {t("saved")}
            </p>
          )}
          <Button
            ref={stage === "closed" ? focusOnce : undefined}
            label={t("button")}
            variant="line"
            onClick={() => setStage("open")}
          />
        </>
      )}
    </section>
  );
}

type Props = { server: Server; onSaved: () => void; onCancel: () => void };
function CustomerForm({ server, onSaved, onCancel }: Props) {
  const t = useTranslations("Settings.customer");
  const cancel = useTranslations("Manager")("cancel");
  const [who, setWho] = useState(nobody);
  const [email, setEmail] = useState("");
  const [status, run] = useWork();

  const save = async () => {
    if (await run(() => server.saveCustomer({ ...who, email }))) onSaved();
  };

  return (
    <Form onSubmit={save}>
      <CustomerFields ref={focusOnce} value={who} onChange={setWho} />
      <Input
        label={t("email")}
        type="email"
        required
        autoComplete="email"
        value={email}
        onChange={setEmail}
      />
      {status === "failed" && <p role="alert">{t("failed")}</p>}
      <Buttons disabled={status === "busy"}>
        <Button label={t("save")} type="submit" />
        <Button label={cancel} variant="line" onClick={onCancel} />
      </Buttons>
    </Form>
  );
}
