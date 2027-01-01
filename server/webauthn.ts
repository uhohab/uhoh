import { createHash, createPublicKey, verify } from "node:crypto";
import type { Env } from "./env.ts";
import { newToken, secretHashes } from "./secrets.ts";

// Checks passkeys, the way the W3C says: https://www.w3.org/TR/webauthn-3/#sctn-rp-operations. The device makes a pair
// of keys for our site. It keeps one of them and signs with it. We save the other, which can only check what was
// signed.
//
// We skip the steps that are about which kind of device it is, how many times it has signed and whether the passkey is
// copied to other devices. None of that would make us say no.
export const CHALLENGE_LASTS = 10 * 60_000;

// What the device has to sign. It is new each time, so nobody can use what it signed before. It says when we made it,
// and has a mark that only we can make, so nothing has to be saved for everyone who asks. And it only works in the
// `browser` that asked: see login.ts.
const marksOn = (env: Env, browser: string, start: string) =>
  secretHashes(env, `challenge ${browser} ${start}`);

export function newChallenge(env: Env, browser: string) {
  const start = `${Date.now()}.${newToken()}`;
  return `${start}.${marksOn(env, browser, start)[0]}`;
}

// When we made it. Null if we didn't, or if it is too old.
function timeOf(env: Env, browser: string, challenge: string) {
  const [, start, time, mark] = challenge.match(/^((\d+)\.[\w-]+)\.([\w-]+)$/) ?? [];
  const isOurs = marksOn(env, browser, start).includes(mark);
  return isOurs && Number(time) > Date.now() - CHALLENGE_LASTS ? Number(time) : null;
}

const sha256 = (data: string | Buffer) => createHash("sha256").update(data).digest();

// Marks that the device sets.
const TOUCHED = 1; // someone was there
const UNLOCKED = 4; // and it was the right person: by a face, a finger or a PIN
const HAS_NEW = 64; // what it says holds a new passkey

type Client = { type?: string; origin?: string; crossOrigin?: boolean; challenge?: string };
function read(json: Buffer): Client {
  try {
    return JSON.parse(String(json)) ?? {};
  } catch {
    return {};
  }
}

// Only our own site. On your own computer its port depends on how you started it.
function isOurSite(env: Env, origin: string) {
  const site = new URL(env.SITE);
  const isLocal = site.hostname === "localhost" && /^http:\/\/localhost:\d+$/.test(origin);
  return origin === site.origin || isLocal;
}

// What is the same when a passkey is made and when it is used. `client` is what the browser says, as JSON. `data` is
// what the device says: first the hash of the site that it did it for, and then its marks. Gives when we made the
// challenge, or null if anything isn't as it should be.
type Said = { client: Buffer; data: Buffer };
function timeSaid(env: Env, browser: string, type: string, { client, data }: Said) {
  const said = read(client);
  const isRight =
    said.type === type &&
    isOurSite(env, said.origin!) &&
    !said.crossOrigin && // inside a page of somebody else's
    data.subarray(0, 32).equals(sha256(new URL(env.SITE).hostname)) &&
    data[32] & TOUCHED &&
    data[32] & UNLOCKED;
  if (!isRight || typeof said.challenge !== "string") return null;
  return timeOf(env, browser, Buffer.from(said.challenge, "base64url").toString());
}

const spki = (key: Buffer) => ({ key, format: "der", type: "spki" }) as const;

// Only the kind that lib/passkey.ts asks for, ES256: a key on the curve P-256.
function isStrong(publicKey: Buffer) {
  try {
    return createPublicKey(spki(publicKey)).asymmetricKeyDetails!.namedCurve === "prime256v1";
  } catch {
    return false;
  }
}

// A passkey that was just made: { id, publicKey }, as text to save. Null if it won't do. The ID comes after the marks,
// a count and what kind of device it is, with its length first.
export function readNew(
  env: Env,
  browser: string,
  { publicKey, ...said }: Said & { publicKey: Buffer },
) {
  const { data } = said;
  const isRight = timeSaid(env, browser, "webauthn.create", said) && data[32] & HAS_NEW;
  if (!isRight || data.length < 55 || !isStrong(publicKey)) return null;
  const length = data.readUInt16BE(53);
  const id = data.subarray(55, 55 + length);
  if (length < 16 || length > 1023 || id.length < length) return null;
  return { id: id.toString("base64url"), publicKey: publicKey.toString("base64url") };
}

type Signed = Said & { signature: Buffer };
export const isSigned = (publicKey: string, { client, data, signature }: Signed) =>
  verify(
    "sha256",
    Buffer.concat([data, sha256(client)]),
    spki(Buffer.from(publicKey, "base64url")),
    signature,
  );

// When someone began to log in with the passkey that has this public key. Null if they didn't.
export const timeUsed = (env: Env, browser: string, publicKey: string, used: Signed) => {
  const time = timeSaid(env, browser, "webauthn.get", used);
  return time && isSigned(publicKey, used) ? time : null;
};
