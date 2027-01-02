"use client";

import { useLocale, useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";
import { SWRConfig } from "swr";
import Button from "@/components/Button";
import { focusOnce } from "@/lib/focusOnce";
import { type ApiError, isWorthRetrying } from "@/lib/api";
import { isNewLogin } from "@/lib/session";
import { useHash } from "@/lib/useHash";
import EnterKey from "@/manager/key/EnterKey";
import { keepOldKeys } from "@/manager/key/keys";
import NewKey from "@/manager/key/NewKey";
import { useKeys } from "@/manager/key/useKeys";
import { useReadReports, useReports } from "@/manager/reports/useReports";
import { serverFor } from "@/manager/settings/server";
import Card from "@/manager/shared/Card";
import Door from "./Door";
import Gone from "./Gone";
import Inside, { showSettings, useIsInSettings } from "./Inside";
import Join from "./Join";
import Loading from "./Loading";
import Login from "./Login";
import StillThere from "./StillThere";
import { type Account as Who, useAccount } from "./useAccount";

const PATH = "/manager";

// The manager's own page: logging in, the key, and then the reports or the settings.
export default function Account() {
  const session = useAccount();
  const { account, error, reload, exit } = session;
  if (exit?.stage === "gone") return <Gone path={PATH} />;
  if (exit?.stage === "failed") return <Offline title="logoutFailed" onRetry={exit.retry} />;
  if (exit?.stage === "locked" && account)
    return <Offline title="locked" onRetry={session.logOut} />;
  if (exit?.stage === "loading") return <Loading />;
  if (account === null) return <Entrance />;
  if (!account) return error ? <Offline onRetry={reload} /> : <Loading />;

  // Switching accounts, replacing the key or locking the page discards all private data and drafts.
  const scope = [account.organization, account.manager, session.began, account.publicKey].join("/");
  const onError = ({ status }: ApiError) => {
    if (status === 401) reload(null, { revalidate: false });
    else if (status === 409) reload();
  };
  return (
    <SWRConfig
      key={scope}
      value={{ provider: () => new Map(), onError, shouldRetryOnError: isWorthRetrying }}
    >
      <SignedIn {...(session as Session)} />
      {session.isEnding && <StillThere onStay={session.stay} />}
    </SWRConfig>
  );
}

// For whoever isn't in. An invite comes in the address, as /manager#TOKEN, and goes from there once they are in.
// Someone may also open that link again when they are a manager already, and then they only need their passkey.
function Entrance() {
  const t = useTranslations();
  const invite = useHash()?.slice(1);
  const [hasPasskey, setHasPasskey] = useState(false);

  const enter = () => {
    history.replaceState(null, "", location.pathname + location.search);
    location.reload();
  };

  return (
    <Door path={PATH}>
      {invite && !hasPasskey ? (
        <Join invite={invite} onDone={enter}>
          <Button
            label={t("Account.invited.known")}
            variant="line"
            onClick={() => setHasPasskey(true)}
          />
        </Join>
      ) : (
        <Login onDone={enter}>
          {invite && (
            <Button
              label={t("Manager.cancel")}
              variant="line"
              onClick={() => setHasPasskey(false)}
            />
          )}
        </Login>
      )}
    </Door>
  );
}

export type WithNewLogin = (work: () => unknown, left?: number) => unknown;
type Session = ReturnType<typeof useAccount> & { account: Who };
function SignedIn({ account, reload, renew, acceptTerms, logOut, leave }: Session) {
  const language = useLocale();
  const t = useTranslations("Account");
  const cancel = useTranslations("Manager")("cancel");
  const { organization } = account;
  const {
    keys,
    error: storageError,
    retry: retryKeys,
    enterKey,
    saveKey,
  } = useKeys(account, reload);
  const isInSettings = useIsInSettings();
  const isInList = keys && !storageError && !isInSettings;
  const readReports = useReadReports(organization, keys);
  const { reports, deleted, error, retry, change, remove } = useReports(
    organization,
    isInList ? keys : null, // so the list looks for new ones each time it shows
  );
  const logoutButton = <Button label={t("logOut")} variant="line" onClick={logOut} />;
  const [needsLogin, setNeedsLogin] = useState(false);

  // Goes around what takes a new login: see lib/session.ts. If this one is too old, nothing is done and the page asks
  // for one. `left` is how long it usually takes to finish. The server has the last word.
  const withNewLogin: WithNewLogin = async (work, left) => {
    if (!isNewLogin(account, left)) {
      setNeedsLogin(true);
      return;
    }
    try {
      await work();
    } catch (error) {
      if ((error as ApiError).status === 403) setNeedsLogin(true);
      throw error;
    }
  };

  // The same at the end of something that takes a while, such as writing down twelve words. The page doesn't start over
  // here, so everyone gets the time they need.
  const finishWithNewLogin = async (work: () => unknown) => {
    if (!isNewLogin(account)) await renew(language);
    try {
      return await work();
    } catch (error) {
      if ((error as ApiError).status !== 403) throw error;
      await renew(language);
      return work();
    }
  };

  const replaceKey = (...key: Parameters<typeof saveKey>) =>
    finishWithNewLogin(() => saveKey(...key));

  // The first thing to do with a key that replaces nothing is to print the sticker, which is in the settings.
  const saveFirstKey = (phrase: string) => {
    showSettings();
    return account.publicKey ? replaceKey(phrase) : saveKey(phrase);
  };

  if (needsLogin)
    return (
      <Card path={PATH}>
        <Login of="Account.again" onDone={() => location.reload()}>
          <Button label={cancel} variant="line" onClick={() => setNeedsLogin(false)} />
        </Login>
      </Card>
    );
  if (!account.publicKey)
    return (
      <Card below={logoutButton}>
        <NewKey organization={organization} onSave={saveFirstKey} />
      </Card>
    );
  if (storageError)
    return (
      <Offline title="storage" onRetry={retryKeys}>
        {logoutButton}
      </Offline>
    );
  if (keys === undefined) return <Loading />;
  if (!keys)
    return (
      <EnterKey
        of="Account.key"
        path={PATH}
        organization={organization}
        onEnter={enterKey}
        onSave={saveFirstKey}
        withNewLogin={withNewLogin}
        below={logoutButton}
      />
    );

  // Not in a part of its own: then the ring would start over between the two things that load.
  if (isInList && !reports)
    return error ? <Offline onRetry={retry}>{logoutButton}</Offline> : <Loading />;
  return (
    <Inside
      path={PATH}
      account={account}
      keys={keys}
      server={serverFor(organization, readReports)}
      reports={reports}
      deleted={deleted}
      onChange={change}
      onDelete={remove}
      onAcceptTerms={acceptTerms}
      onCheckKey={(typed) => keepOldKeys(typed, account)}
      onSaveKey={replaceKey}
      onLeave={() => finishWithNewLogin(leave)}
      onLogOut={logOut}
      withNewLogin={withNewLogin}
    />
  );
}

// When something doesn't answer. `children` is the button to log out, for those who are in.
type Props = {
  title?: "title" | "logoutFailed" | "locked" | "storage";
  onRetry: () => unknown;
  children?: ReactNode;
};
function Offline({ title = "title", onRetry, children }: Props) {
  const t = useTranslations("Account.offline");

  return (
    <Door path={PATH} isIn={Boolean(children)}>
      <h1 ref={focusOnce} tabIndex={-1}>
        {t(title)}
      </h1>
      <Button label={t("button")} onClick={() => onRetry()} />
      {children}
    </Door>
  );
}
