import { useTranslations } from "next-intl";
import { useRef } from "react";
import useSWR from "swr";
import Button from "@/components/Button";
import { useWork } from "@/lib/useWork";
import type { WithNewLogin } from "@/manager/Account";
import rows from "@/manager/shared/Rows.module.css";
import { useTimeOf } from "@/manager/shared/useTimeOf";
import type { Server } from "./server";

// Where this manager is logged in right now, and a way to end all the others. That takes a new login: see
// `withNewLogin` in Account.tsx. We don't know which device each one is, so it only says when.
type Props = { server: Server; withNewLogin: WithNewLogin };
export default function Logins({ server, withNewLogin }: Props) {
  const t = useTranslations("Settings.logins");
  const timeOf = useTimeOf();
  const { data: logins = [], mutate, error } = useSWR("logins", server.logins);
  const [status, run] = useWork();
  const title = useRef<HTMLHeadingElement>(null);

  const endOthers = () =>
    run(() =>
      withNewLogin(async () => {
        await server.endOtherLogins();
        title.current?.focus(); // the button is about to go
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
        {logins.map(({ isThis, began, used }, index) => (
          <li key={index}>
            <span>{t("when", { began: timeOf(began), used: timeOf(used) })}</span>
            {isThis && <span className={rows.note}>{t("this")}</span>}
          </li>
        ))}
      </ul>
      {(error || status === "failed") && <p role="alert">{t("failed")}</p>}
      {logins.length > 1 && (
        <Button
          label={t("button")}
          variant="line"
          disabled={status === "busy"}
          onClick={endOthers}
        />
      )}
    </section>
  );
}
