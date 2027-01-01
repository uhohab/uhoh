import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import useSWR from "swr";
import Button from "@/components/Button";
import { MOST_PASSKEYS } from "@/lib/session";
import { useWork } from "@/lib/useWork";
import type { WithNewLogin } from "@/manager/Account";
import Ask from "@/manager/shared/Ask";
import rows from "@/manager/shared/Rows.module.css";
import { useTimeOf } from "@/manager/shared/useTimeOf";
import type { Server } from "./server";

// What this manager, with the ID in `manager`, logs in with. To add or remove one takes a new login: see `withNewLogin`
// in Account.tsx. We don't know which device each one is on, so it only says when it was made.
type Props = {
  server: Server;
  organization: string;
  manager: string;
  withNewLogin: WithNewLogin;
};
export default function Passkeys({ server, organization, manager, withNewLogin }: Props) {
  const t = useTranslations("Settings.passkeys");
  const timeOf = useTimeOf();
  const { data: passkeys = [], mutate, error } = useSWR("passkeys", server.passkeys);
  const { data: managers = [] } = useSWR("managers", server.managers); // the same as in Managers.tsx
  const [removing, setRemoving] = useState<string | null>(null); // the id of the one to remove, until that is confirmed
  const [status, run] = useWork();
  const title = useRef<HTMLHeadingElement>(null);

  // The button that had the focus is gone, so the heading takes it.
  const close = () => {
    setRemoving(null);
    title.current?.focus();
  };

  const remove = () =>
    run(() =>
      withNewLogin(async () => {
        await server.removePasskey(removing!);
        close();
        await mutate();
      }),
    );

  const make = () =>
    run(() =>
      withNewLogin(async () => {
        await server.addPasskey({
          manager,
          email: managers.find(({ isYou }) => isYou)?.email ?? organization,
          known: passkeys.map(({ id }) => id),
        });
        await mutate();
      }),
    );

  return (
    <section>
      <h2 ref={title} tabIndex={-1}>
        {t("title")}
      </h2>
      <p>{t("text")}</p>
      <ul className={rows.rows}>
        {passkeys.map(({ id, made, isThis }) => {
          const when = { made: timeOf(made, { year: "numeric" }) };
          return (
            <li key={id}>
              {removing === id ? (
                <Ask
                  title={t("ask", when)}
                  text={t("warning")}
                  confirm={t("remove")}
                  disabled={status === "busy"}
                  onConfirm={remove}
                  onCancel={close}
                />
              ) : (
                <>
                  <span>{t("made", when)}</span>
                  {isThis ? (
                    <span className={rows.note}>{t("this")}</span>
                  ) : (
                    <Button
                      label={t("remove")}
                      variant="line"
                      aria-label={t("removeWhich", when)}
                      onClick={() => withNewLogin(() => setRemoving(id))}
                    />
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>
      {(error || status === "failed") && (
        <p role="alert">{t(error || removing ? "failed" : "notMade")}</p>
      )}
      {passkeys.length < MOST_PASSKEYS ? (
        <Button label={t("button")} variant="line" disabled={status === "busy"} onClick={make} />
      ) : (
        <p>{t("full", { most: MOST_PASSKEYS })}</p>
      )}
    </section>
  );
}
