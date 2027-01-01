import { useTranslations } from "next-intl";
import { useState } from "react";
import Button from "@/components/Button";
import { useDocumentLinks } from "@/components/tags";
import { focusOnce } from "@/lib/focusOnce";
import { useWork } from "@/lib/useWork";
import type { WithNewLogin } from "@/manager/Account";
import Ask from "@/manager/shared/Ask";
import type { Terms } from "@/server/terms";

// What they have agreed to, and the way out of it, which takes the ID of the `organization`. `terms` is what they
// accepted and when, from useAccount.ts. `onLeave` deletes everything, and throws if it didn't. `withNewLogin` is in
// Account.tsx.
type Props = {
  organization: string;
  terms: Terms | null;
  onLeave: () => unknown;
  withNewLogin: WithNewLogin;
};
export default function Leave({ organization, terms, onLeave, withNewLogin }: Props) {
  const t = useTranslations("Settings.leave");
  const links = useDocumentLinks();
  const [isAsking, setIsAsking] = useState<boolean | null>(null); // false once they have canceled
  const [status, run] = useWork();

  return (
    <section>
      <h2>{t("title")}</h2>
      {terms && <p>{t.rich("text", { ...links, date: new Date(terms.date) })}</p>}
      {status === "failed" && <p role="alert">{t("failed")}</p>}
      {isAsking ? (
        <Ask
          title={t("ask")}
          text={t("warning")}
          id={organization}
          label={t("id", { id: organization })}
          confirm={t("confirm")}
          onConfirm={() => run(onLeave)}
          onCancel={() => setIsAsking(false)}
        />
      ) : (
        <Button
          ref={isAsking === false ? focusOnce : undefined}
          label={t("button")}
          variant="line"
          onClick={() => withNewLogin(() => setIsAsking(true))}
        />
      )}
    </section>
  );
}
