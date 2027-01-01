import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import { api, type ApiError, isWorthRetrying } from "@/lib/api";
import { now } from "@/lib/clock";
import { termsDate } from "@/lib/company";
import type { Language } from "@/lib/languages";
import { TELL_EVERY, WARN_BEFORE } from "@/lib/session";
import type { Terms } from "@/server/terms";
import { forgetKeys } from "./key/keys";
import { logIn } from "./startSession";
import { type News, sessionChanged, tabs } from "./tabs";

// Who is in. There is no key until somebody has made the first one.
export type Account = {
  organization: string;
  manager: string; // their ID
  expires: number;
  unusedUntil: number;
  deviceKeys: string[];
  publicKey: string | null;
  sealedKeyring: string | null;
  terms: Terms | null;
};

// A 401 must replace any cached account, even if the next check fails offline.
async function loadAccount(path: string) {
  try {
    return await api<Account>(path);
  } catch (error) {
    if ((error as ApiError).status === 401) return null;
    throw error;
  }
}

// What shows when they leave. `retry` does once more what didn't work.
type Exit = { stage: "locked" | "loading" | "gone" } | { stage: "failed"; retry: () => unknown };

export function useAccount() {
  const isRenewing = useRef(false);
  const {
    data: account,
    error,
    mutate: reload,
  } = useSWR("manager/account", loadAccount, {
    shouldRetryOnError: isWorthRetrying,
    isPaused: () => isRenewing.current,
  });
  const [exit, setExit] = useState<Exit | null>(null);

  useEffect(() => {
    const changed = ({ data }: MessageEvent<News>) => {
      if (data === "lock") setExit({ stage: "locked" });
      else if (data === "changed") location.reload();
      else if (data === "used") reload();
    };
    tabs?.addEventListener("message", changed);
    return () => tabs?.removeEventListener("message", changed);
  }, [reload]);

  // The server ends a login that nobody uses for an hour, and it only sees requests. Someone can write a comment for
  // longer than that, so tell it now and then, but only when somebody really does something here. The other tabs get to
  // know too. They share the login, and would otherwise think that it has ended.
  const isIn = Boolean(account) && !exit;
  useEffect(() => {
    if (!isIn) return;
    let told = Date.now();
    const use = async () => {
      if (Date.now() - told < TELL_EVERY) return;
      told = Date.now();
      await reload();
      tabs?.postMessage("used");
    };
    const signs = ["pointerdown", "keydown", "wheel", "touchmove"];
    const options: AddEventListenerOptions = { passive: true };
    for (const sign of signs) window.addEventListener(sign, use, options);
    return () => {
      for (const sign of signs) window.removeEventListener(sign, use, options);
    };
  }, [isIn, reload]);

  // Ask in time, so they can stay. Until there is a key, only the 24 hours count: see server/login.ts.
  const [asked, setAsked] = useState<number | null>(null); // the end that we have asked about
  const unusedUntil = isIn && account!.unusedUntil < account!.expires ? account!.unusedUntil : null;
  useEffect(() => {
    if (!unusedUntil) return;
    const left = unusedUntil - WARN_BEFORE - now();
    const timer = setTimeout(() => setAsked(unusedUntil), Math.max(0, left));
    return () => clearTimeout(timer);
  }, [unusedUntil]);
  const isEnding = unusedUntil !== null && asked === unusedUntil;
  const stay = async () => {
    await reload();
    tabs?.postMessage("used");
  };

  // Logs in once more without starting the page over, so what is on it stays. `began` is how Account.tsx knows that it
  // is the same visit. Nothing else may ask who is in meanwhile, as the old login is already gone when the new one
  // comes.
  const [visit, setVisit] = useState<{ began?: number; expires: number } | null>(null);
  const began = visit && visit.expires === account?.expires ? visit.began : account?.expires;
  const renew = async (language: Language) => {
    isRenewing.current = true;
    try {
      await logIn(language);
      const latest = await api<Account>("manager/account", {
        organization: account!.organization,
      });
      if (latest.manager !== account!.manager) throw new Error("Someone else logged in");
      setVisit({ began, expires: latest.expires });
      await reload(latest, { revalidate: false });
    } finally {
      isRenewing.current = false;
    }
  };

  // When the login ends, everything that came with it goes from the page, also without an answer from the server.
  // Also check on return from sleep or the browser's back/forward cache, where timers can pause.
  const ends = account && Math.min(account.expires, account.unusedUntil);
  useEffect(() => {
    if (!ends || exit) return;
    const check = () => {
      if (now() >= ends) reload(null, { revalidate: false });
    };
    const timer = setTimeout(check, Math.max(0, ends - now()));
    window.addEventListener("pageshow", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pageshow", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [ends, exit, reload]);

  // A yes to our terms, as they are now: see NewTerms.tsx.
  const acceptTerms = async () => {
    const { organization } = account!;
    await api("manager/terms", { method: "PUT", organization, data: { terms: termsDate } });
    await reload();
  };

  // A blocked key store must never prevent revocation. Retry only the steps that failed.
  const finish = async (steps: (() => unknown)[], left = false) => {
    setExit({ stage: "loading" });
    tabs?.postMessage("lock");
    const results = await Promise.allSettled(steps.map((step) => step()));
    const pending = steps.filter((_, i) => results[i].status === "rejected");
    if (pending.length) {
      setExit({ stage: "failed", retry: () => finish(pending, left) });
      return;
    }
    sessionChanged();
    if (left) setExit({ stage: "gone" });
    else location.reload();
  };

  const forget = () => forgetKeys(account!);
  const logOut = () => {
    const { manager, expires } = account!;
    return finish([forget, () => api("session", { method: "DELETE", data: { manager, expires } })]);
  };
  const leave = async () => {
    await api("manager/account", { method: "DELETE", organization: account!.organization });
    await finish([forget], true);
  };

  return {
    account,
    began,
    error,
    reload,
    renew,
    isEnding,
    stay,
    acceptTerms,
    logOut,
    leave,
    exit,
  };
}
