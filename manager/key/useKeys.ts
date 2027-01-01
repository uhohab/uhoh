import { useLayoutEffect, useRef } from "react";
import type { KeyedMutator } from "swr";
import useSWRImmutable from "swr/immutable";
import { api } from "@/lib/api";
import { keysFromPhrase } from "@/lib/phrase";
import { contextOf, newSecret, seal } from "@/lib/seal";
import type { Account } from "../useAccount";
import { type Keyring, recallKeys, rememberKeys } from "./keys";

// The key on the page, for as long as the login lasts. Account.tsx gives each login and public key a separate cache.
export function useKeys(account: Account, reload: KeyedMutator<Account | null>) {
  const { organization, publicKey } = account;
  const active = useRef(false);
  useLayoutEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const isActive = () => active.current;

  const {
    data: keys,
    error,
    mutate,
  } = useSWRImmutable(publicKey ? "keys" : null, () => recallKeys(account, isActive), {
    shouldRetryOnError: false,
  });

  const enterKey = async (typed: string) =>
    mutate(await rememberKeys(typed, account, isActive), { revalidate: false });

  const saveKey = async (phrase: string, keyring?: Keyring) => {
    const { publicKey: next } = await keysFromPhrase(phrase);
    keyring ??= { noteSecret: newSecret(), old: [] };
    const sealedKeyring = await seal(next, keyring, contextOf.keyring(organization));
    const data = { publicKey: next, sealedKeyring, replaces: publicKey };
    await api("manager/key", { method: "PUT", organization, data });
    // The server may have kept an earlier attempt whose response was lost.
    const latest = await api<Account>("manager/account", { organization });
    await rememberKeys(phrase, latest, isActive);
    if (isActive()) await reload(latest, { revalidate: false });
  };

  return { keys, error, retry: mutate, enterKey, saveKey };
}
