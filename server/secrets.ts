import { createHash, createHmac, hkdfSync, randomBytes } from "node:crypto";
import { keysFrom, open, seal } from "../lib/seal.ts";
import type { Env, Secret } from "./env.ts";

// A random token, such as for a login or an invite. It is too long to guess, so a plain hash is enough to save.
export const newToken = () => randomBytes(32).toString("base64url");
export const hash = (token: string) => createHash("sha256").update(token).digest("base64url");

// The server's own secret isn't in the database, so what is made with it is no use to someone who only has the
// database. HKDF gives each purpose a key of its own. scripts/secret.ts makes it, with a copy for us.
//
// SECRETS in wrangler.jsonc has the names of the ones in use, the newest first. Everything new is made with that one.
// The others are only there until the night has moved what was made with them: see relock.ts.
type Secrets = Pick<Env, Secret | "SECRETS">;
function keysFor({ SECRETS = ["SECRET"], ...env }: Secrets, purpose: string) {
  return SECRETS.map((name) => {
    if (!(env[name]?.length >= 40)) throw new Error(`${name} is missing`);
    return new Uint8Array(hkdfSync("sha256", env[name], "", `uhoh ${purpose}`, 32));
  });
}

// For what can be guessed, such as an email address or a short code. `secretHashes` has one for each secret.
export const secretHashes = (env: Secrets, text: string) =>
  keysFor(env, "hash").map((key) => createHmac("sha256", key).update(text).digest("base64url"));
export const secretHash = (env: Secrets, text: string) => secretHashes(env, text)[0];

// What opens the words that a manager's browser has saved: see manager/key/keys.ts. Only that manager's logins get it.
export const deviceKeys = (env: Secrets, manager: string) => secretHashes(env, `device ${manager}`);

// For the little that the server itself has to read again. `context` is the same as in lib/seal.ts.
const serverKeys = (env: Secrets) => Promise.all(keysFor(env, "lock").map(keysFrom));

export const lock = async (env: Secrets, data: unknown, context: string) =>
  seal((await serverKeys(env))[0].publicKey, data, context);

export const unlock = async <Data>(env: Secrets, locked: string, context: string) =>
  open<Data>({ pairs: (await serverKeys(env)).flatMap(({ pairs }) => pairs) }, locked, context);

// The same thing, locked with the newest secret, and what it says. Null if it was already.
export async function relock(env: Secrets, locked: string, context: string) {
  const [newest] = await serverKeys(env);
  const isDone = await open(newest, locked, context).then(
    () => true,
    () => false,
  );
  if (isDone) return null;
  const data = await unlock(env, locked, context);
  return { data, locked: await lock(env, data, context) };
}

export const lockContextOf = {
  contact: (manager: string) => `uhoh contact ${manager}`,
  day: (report: string) => `uhoh day ${report}`,
  expiry: (report: string) => `uhoh expiry ${report}`,
  page: (organization: string) => `uhoh page ${organization}`, // where a page of public notes ended: see phone.ts
  passkey: (id: string) => `uhoh passkey ${id}`,
  terms: (organization: string) => `uhoh terms ${organization}`,
};
