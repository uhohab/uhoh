import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";
import Button from "@/components/Button";
import { TIME_TO_PRINT } from "@/lib/session";
import type { WithNewLogin } from "@/manager/Account";
import Card from "@/manager/shared/Card";
import Step, { type Question } from "@/manager/shared/Step";
import LostKey from "./LostKey";

// Login and key replacement both ask for the current words. Only the explicit
// lost-key flow can save a new key without first opening the old one. It takes a new login: see
// `withNewLogin` in Account.tsx.
type Props = {
  of: Question;
  organization: string;
  onEnter: (typed: string) => unknown;
  onSave: (phrase: string) => unknown;
  onCancel?: () => void;
  withNewLogin: WithNewLogin;
  path?: string;
  below?: ReactNode;
};
export default function EnterKey({
  of,
  organization,
  onEnter,
  onSave,
  onCancel,
  withNewLogin,
  path,
  below,
}: Props) {
  const t = useTranslations();
  const [isLost, setIsLost] = useState(false);

  if (isLost)
    return (
      <LostKey
        organization={organization}
        onSave={onSave}
        onCancel={() => setIsLost(false)}
        below={below}
      />
    );

  return (
    <Card path={path} below={below}>
      <Step of={of} onSubmit={onEnter} autoComplete="off" autoCapitalize="none" spellCheck={false}>
        <Button
          label={t("Settings.key.lost.button")}
          variant="line"
          onClick={() => withNewLogin(() => setIsLost(true), TIME_TO_PRINT)}
        />
        {onCancel && <Button label={t("Manager.cancel")} variant="line" onClick={onCancel} />}
      </Step>
    </Card>
  );
}
