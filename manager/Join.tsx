import { useLocale, useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";
import Button from "@/components/Button";
import { useDocumentLinks } from "@/components/tags";
import { api, type ApiError } from "@/lib/api";
import { termsDate } from "@/lib/company";
import { lockCustomer, nobody } from "@/lib/customers";
import { makePasskey } from "@/lib/passkey";
import CustomerFields from "@/manager/shared/CustomerFields";
import Step from "@/manager/shared/Step";
import Login from "./Login";
import { sessionChanged } from "./tabs";

// The steps to become a manager: an address, the code that shows that it is theirs, and a passkey to log in with from
// then on. With an `invite` they get into the organization that it is from, also those who were in it before and have
// lost their passkey. Without one they sign up, which takes a yes to the terms and who they are. The language of the
// page goes along, for the emails. `onDone` is called when they are in, and `children` stand beside the first button.
type Props = { invite?: string; onDone: () => unknown; children?: ReactNode };
export default function Join({ invite, onDone, children }: Props) {
  const t = useTranslations();
  const language = useLocale();
  const links = useDocumentLinks({ target: "_blank" }); // so what they have typed here stays
  // "known" is for those who can log in already.
  const [stage, setStage] = useState<"address" | "code" | "passkey" | "known">("address");
  const [email, setEmail] = useState("");
  const [who, setWho] = useState(nobody);
  const [customer, setCustomer] = useState<string>(); // the same, locked
  const [manager, setManager] = useState<string>(); // their ID
  const [passkey, setPasskey] = useState<Awaited<ReturnType<typeof makePasskey>>>();

  const sendCode = async (address: string) => {
    const contact = { email: address, language };
    if (invite) await api("invite", { method: "POST", data: { ...contact, invite } });
    else {
      setCustomer(await lockCustomer({ ...who, email: address }));
      await api("signup", { method: "POST", data: { ...contact, terms: termsDate } });
    }
    setEmail(address);
    setStage("code");
  };

  const checkCode = async (typed: string) => {
    const code = typed.replace(/\D/g, "");
    try {
      setManager(
        (await api<{ manager: string }>("code", { method: "POST", data: { email, code, invite } }))
          .manager,
      );
      setStage("passkey");
    } catch (error) {
      if ((error as ApiError).status !== 409) throw error;
      setStage("known");
    }
  };

  // A try that got no answer may have been saved all the same. A new passkey takes the place of the one before it on
  // the device, so the next try sends the same one again.
  const join = async () => {
    const made = passkey ?? (await makePasskey({ manager: manager!, email }));
    setPasskey(made);
    const data = { email, language, passkey: made, customer, invite };
    await api("join", { method: "POST", data });
    sessionChanged();
    await onDone();
  };

  const startOver = () => {
    setPasskey(undefined);
    setStage("address");
  };

  if (stage === "known")
    return (
      <Login of="Account.known" onDone={onDone}>
        <Button label={t("Account.passkey.back")} variant="line" onClick={startOver} />
      </Login>
    );
  if (stage === "passkey")
    return (
      <Step
        key={stage}
        of="Account.passkey"
        onSubmit={join}
        hasField={false}
        more={invite && <p>{t("Account.passkey.replaces")}</p>}
      >
        <Button label={t("Account.passkey.back")} variant="line" onClick={startOver} />
      </Step>
    );
  if (stage === "code")
    return (
      <Step
        key={stage}
        of="Account.code"
        onSubmit={checkCode}
        rule="code"
        inputMode="numeric"
        autoComplete="one-time-code"
      >
        <Button label={t("Account.code.back")} variant="line" onClick={startOver} />
      </Step>
    );
  return (
    <Step
      key={stage}
      of={invite ? "Account.invited" : "SignUp"}
      onSubmit={sendCode}
      initial={email}
      more={
        invite ? (
          <p>{t.rich("Account.invited.saved", links)}</p>
        ) : (
          <CustomerFields value={who} onChange={setWho} />
        )
      }
      confirm={!invite && t.rich("SignUp.accept", links)}
      type="email"
      autoComplete="email"
    >
      {children}
    </Step>
  );
}
