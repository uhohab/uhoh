import { del, get, set } from "idb-keyval";
import { inBatches } from "../../lib/batches.ts";
import { cleanPhrase, keysFromPhrase } from "../../lib/phrase.ts";
import { contextOf, type Keys, keysFrom, open, seal, toBytes } from "../../lib/seal.ts";
import type { Account } from "../useAccount.ts";

// The organization's key: twelve words, on paper and in the managers' browsers. The server stores the sticker secret
// and earlier phrases in a keyring sealed to the current key. `account` is what it answers at "manager/account".
//
// The browser remembers the words until logout or replacement, or managers would have to type them every day. But a
// login can also end by itself, and a manager can be removed. Then nobody at that computer may get at them. So they are
// locked, and only `deviceKeys` opens them, which the server gives to nobody but the same manager with a login. It
// never sees what is saved here, so it can't open it either.

export type Keyring = { noteSecret: string; old: string[] };
export type ManagerKeys = Keys & { noteSecret: string };

// There is one for each of the server's secrets, the newest first: see server/secrets.ts.
const deviceKeysOf = ({ deviceKeys }: Account) =>
  inBatches(deviceKeys, (key) => keysFrom(toBytes(key)));

// Some browsers throw synchronously when storage is disabled. Always return a promise.
export const forgetKeys = async ({ manager }: Account) => del(manager);

async function openKeyring(typed: string, { organization, publicKey, sealedKeyring }: Account) {
  const phrase = cleanPhrase(typed);
  const current = await keysFromPhrase(phrase);
  if (current.publicKey !== publicKey) throw new Error("Another key");
  const keyring = await open<Keyring>(current, sealedKeyring!, contextOf.keyring(organization));
  return { phrase, current, keyring };
}

// Verify once, without changing device storage. A replacement keeps all the earlier keys.
export async function keepOldKeys(typed: string, account: Account) {
  const { phrase, keyring } = await openKeyring(typed, account);
  return { ...keyring, old: [phrase, ...keyring.old] };
}

// Opens everything with the words, and saves them for the next time. Throws if they aren't those of the key in use, but
// not if the browser has no room for them: then they have to be typed again the next time.
export async function rememberKeys(
  typed: string,
  account: Account,
  isActive: () => boolean,
): Promise<ManagerKeys | undefined> {
  const { phrase, current, keyring } = await openKeyring(typed, account);
  const old = await inBatches(keyring.old, keysFromPhrase);
  const [newest] = await deviceKeysOf(account);
  const saved = await seal(newest.publicKey, phrase, contextOf.saved(account.manager));
  // A logout or account switch can finish while the keys are being opened.
  if (!isActive()) return;
  try {
    await set(account.manager, saved);
  } catch {
    // They still open everything until the page closes.
  }
  return {
    publicKey: current.publicKey,
    noteSecret: keyring.noteSecret,
    pairs: [current, ...old].flatMap(({ pairs }) => pairs),
  };
}

// The same, with the words that are saved. Null if the manager has to type them: there are none, or somebody has
// replaced the key. They are locked anew each time, so they are still there when the server's secret has been replaced.
export async function recallKeys(account: Account, isActive: () => boolean) {
  const saved = await get<string>(account.manager);
  if (!saved) return null;
  const pairs = (await deviceKeysOf(account)).flatMap((keys) => keys.pairs);
  return open<string>({ pairs }, saved, contextOf.saved(account.manager))
    .then((phrase) => rememberKeys(phrase, account, isActive))
    .catch(() => null);
}
