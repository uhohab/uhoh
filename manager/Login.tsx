import { useLocale } from "next-intl";
import type { ReactNode } from "react";
import { email } from "@/lib/company";
import Step, { type Question } from "@/manager/shared/Step";
import { logIn } from "./startSession";

// Logging in with a passkey: one button, and then the phone or the computer asks who it is. `of` is the part of the
// language files that says why, such as "Account.again" for those who are in already but have to show it once more.
// `onDone` is called when they are in, and `children` stand beside the button.
type Props = { of?: Question; onDone: () => unknown; children?: ReactNode };
export default function Login({ of = "Account.login", onDone, children }: Props) {
  const language = useLocale();

  const enter = async () => {
    await logIn(language);
    await onDone();
  };

  return (
    <Step of={of} onSubmit={enter} hasField={false} values={{ email }}>
      {children}
    </Step>
  );
}
