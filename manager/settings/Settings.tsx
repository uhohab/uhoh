import { useTranslations } from "next-intl";
import { type ComponentProps, useState } from "react";
import useSWR from "swr";
import Button from "@/components/Button";
import { ArrowLeft } from "@/components/Icons";
import { focusOnce } from "@/lib/focusOnce";
import { TIME_TO_PRINT } from "@/lib/session";
import { stickerLink } from "@/lib/sticker";
import type { WithNewLogin } from "@/manager/Account";
import Loading from "@/manager/Loading";
import type { ManagerKeys } from "@/manager/key/keys";
import ReplaceKey from "@/manager/key/ReplaceKey";
import Page from "@/manager/shared/Page";
import layout from "@/manager/shared/Page.module.css";
import type { Account } from "@/manager/useAccount";
import Customer from "./Customer";
import Leave from "./Leave";
import Logins from "./Logins";
import Managers from "./Managers";
import Passkeys from "./Passkeys";
import SaveReports from "./SaveReports";
import type { Server } from "./server";
import styles from "./Settings.module.css";
import Sticker from "./Sticker";

// The sticker, who the managers are, what this one logs in with and where, who the organization is, the key, the
// reports as a file and the agreement. `server` is whom they ask: see server.ts. Account.tsx owns the login and keys,
// and `withNewLogin` for what takes a new login. Everything else goes to Page.tsx.
export type ForSettings<Kept> = {
  account: Pick<Account, "organization" | "manager" | "terms">;
  keys: Pick<ManagerKeys, "publicKey" | "noteSecret">;
  server: Server;
  onCheckKey: (typed: string) => Promise<Kept>;
  onSaveKey: (phrase: string, keyring?: Kept) => unknown;
  onLeave: () => unknown;
  withNewLogin: WithNewLogin;
};
type Props<Kept> = ForSettings<Kept> &
  Omit<ComponentProps<typeof Page>, "children"> & { onClose: () => void };
export default function Settings<Kept>({
  account,
  keys,
  server,
  onCheckKey,
  onSaveKey,
  onLeave,
  withNewLogin,
  onClose,
  ...page
}: Props<Kept>) {
  const t = useTranslations("Settings");
  const back = useTranslations("Manager")("back");
  const [isReplacing, setIsReplacing] = useState(false);
  const { organization } = account;

  // The parts below ask for the same, and get the answers from here. Without the wait each answer would push down what
  // is below it, and someone who is about to press a button there would miss it.
  const answers = [
    useSWR("managers", server.managers),
    useSWR("invites", server.invites),
    useSWR("passkeys", server.passkeys),
    useSWR("logins", server.logins),
  ];
  const isReady = answers.every(({ data, error }) => data || error);

  // The key that locks reports is the one on this device, never what the server says. Otherwise someone who has taken
  // over the server could put their own key on the sticker. Only the secret for the public notes comes from the keyring
  // that the server keeps.
  //
  // The link only shows as a QR code, and there is no button to copy it. Email, chat and an intranet can show who opened
  // a link, and when, also on their own phone.
  const link = stickerLink(location.origin, { organization, ...keys });

  if (isReplacing)
    return (
      <ReplaceKey
        organization={organization}
        onCheck={onCheckKey}
        onSave={onSaveKey}
        onCancel={() => setIsReplacing(false)}
        withNewLogin={withNewLogin}
      />
    );
  if (!isReady) return <Loading />;
  return (
    <>
      <div className={styles.screen}>
        <Page {...page}>
          <main className={`wrap ${layout.sections} ${styles.main}`}>
            <Button label={back} icon={<ArrowLeft />} variant="line" onClick={onClose} />
            <h1 ref={focusOnce} tabIndex={-1}>
              {t("title")}
            </h1>

            <section className={styles.beside}>
              <div>
                <h2>{t("sticker.title")}</h2>
                <p>{t("sticker.text")}</p>
                <Button label={t("sticker.print")} onClick={() => window.print()} />
              </div>
              <Sticker organization={organization} link={link} />
            </section>

            <Managers server={server} withNewLogin={withNewLogin} />
            <Passkeys
              server={server}
              organization={organization}
              manager={account.manager}
              withNewLogin={withNewLogin}
            />
            <Logins server={server} withNewLogin={withNewLogin} />
            <Customer server={server} />

            <section>
              <h2>{t("key.title")}</h2>
              <p>{t("key.text")}</p>
              <Button
                label={t("key.button")}
                variant="line"
                onClick={() => withNewLogin(() => setIsReplacing(true), TIME_TO_PRINT)}
              />
            </section>

            <SaveReports server={server} organization={organization} />
            <Leave
              organization={organization}
              terms={account.terms}
              onLeave={onLeave}
              withNewLogin={withNewLogin}
            />
          </main>
        </Page>
      </div>
      <div className={styles.paper}>
        <Sticker organization={organization} link={link} />
      </div>
    </>
  );
}
