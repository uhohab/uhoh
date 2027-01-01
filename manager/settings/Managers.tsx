import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import useSWR from "swr";
import Button from "@/components/Button";
import Input from "@/components/Input";
import type { ApiError } from "@/lib/api";
import { email as ourEmail } from "@/lib/company";
import { focusOnce } from "@/lib/focusOnce";
import { useWork } from "@/lib/useWork";
import type { WithNewLogin } from "@/manager/Account";
import Ask from "@/manager/shared/Ask";
import Buttons from "@/manager/shared/Buttons";
import CopyButton from "@/manager/shared/CopyButton";
import rows from "@/manager/shared/Rows.module.css";
import { useTimeOf } from "@/manager/shared/useTimeOf";
import type { Server } from "./server";

// Who can log in for the organization, and the invites that nobody has used yet. They invite and remove each other,
// which takes a new login: see `withNewLogin` in Account.tsx.
type Props = { server: Server; withNewLogin: WithNewLogin };
export default function Managers({ server, withNewLogin }: Props) {
  const t = useTranslations("Settings");
  const timeOf = useTimeOf();
  const { data: managers = [], mutate: reload, error } = useSWR("managers", server.managers);
  const open = useSWR("invites", server.invites);
  const [removing, setRemoving] = useState<string | null>(null); // the id of the one to remove, until that is confirmed
  const [invite, setInvite] = useState<{ id: string; link: string } | null>(null); // the one just made, with its link
  const [isFull, setIsFull] = useState(false); // there is a limit to how many there can be
  const [status, run] = useWork();
  const title = useRef<HTMLHeadingElement>(null);
  const invites = open.data ?? [];
  const hasLink = invites.some(({ id }) => id === invite?.id); // once it is used or removed, the link doesn't work

  // What the list says. We don't know whom an invite is for, only who made it.
  type Row = { id: string; isYou?: boolean } & Record<"text" | "label" | "ask" | "warning", string>;
  const list: Row[] = [
    ...managers.map(({ id, email, isYou }) => ({
      id,
      isYou,
      text: email,
      label: t("managers.removeWho", { email }),
      ask: t("managers.ask", { email }),
      warning: t("managers.warning"),
    })),
    ...invites.map(({ id, by, made }) => {
      const when = { made: timeOf(made) };
      return {
        id,
        text: t("invite.open", { by: by ?? "Uhoh", ...when }),
        label: t("invite.removeWhich", when),
        ask: t("invite.ask", when),
        warning: t("invite.warning"),
      };
    }),
  ];

  // The button that had the focus is gone, so the heading takes it.
  const close = () => {
    setRemoving(null);
    title.current?.focus();
  };

  const change = (work: () => unknown) => run(() => withNewLogin(work));

  const remove = () =>
    change(async () => {
      const isInvite = invites.some(({ id }) => id === removing);
      try {
        await (isInvite ? server.removeInvite(removing!) : server.removeManager(removing!));
      } finally {
        // Also when it fails: someone may just have used the invite, and then they are here instead.
        await Promise.all([reload(), open.mutate()]);
      }
      setIsFull(false);
      close();
    });

  const makeInvite = () =>
    change(async () => {
      try {
        setInvite(await server.invite());
        await open.mutate();
      } catch (error) {
        if ((error as ApiError).status !== 429) throw error;
        setIsFull(true);
      }
    });

  return (
    <section>
      <h2 ref={title} tabIndex={-1}>
        {t("managers.title")}
      </h2>
      <p>{t("managers.text")}</p>
      <ul className={rows.rows}>
        {list.map(({ id, isYou, text, label, ask, warning }) => (
          <li key={id}>
            {removing === id ? (
              <Ask
                title={ask}
                text={warning}
                confirm={t("managers.remove")}
                disabled={status === "busy"}
                onConfirm={remove}
                onCancel={close}
              />
            ) : (
              <>
                <span>{text}</span>
                {isYou ? (
                  <span className={rows.note}>{t("managers.you")}</span>
                ) : (
                  <Button
                    label={t("managers.remove")}
                    variant="line"
                    aria-label={label}
                    onClick={() => withNewLogin(() => setRemoving(id))}
                  />
                )}
              </>
            )}
          </li>
        ))}
      </ul>
      {(error || open.error || status === "failed") && <p role="alert">{t("managers.failed")}</p>}
      {isFull && <p role="alert">{t("invite.full", { email: ourEmail })}</p>}
      {hasLink ? (
        <>
          <Input
            ref={focusOnce}
            label={t("invite.label")}
            help={t("invite.help")}
            readOnly
            value={invite!.link}
          />
          <Buttons>
            <CopyButton label={t("invite.copy")} text={invite!.link} />
          </Buttons>
        </>
      ) : (
        <Button label={t("invite.button")} variant="line" onClick={makeInvite} />
      )}
    </section>
  );
}
