import { base64urlnopad } from "@scure/base";
import {
  AEAD_AES_256_GCM,
  CipherSuite,
  KDF_HKDF_SHA256,
  KEM_DHKEM_P256_HKDF_SHA256,
  type KeyPair,
} from "hpke";

// The lock on everything that we save locked. It is HPKE (RFC 9180), the standard way of locking something so that only
// one receiver can open it. Everyone who has the public key can lock, and only the private key opens. Reports are
// locked on the phone for the organization's managers, so whoever steals our database can't read them, and neither can
// we.
//
// P-256 and not X25519, because older phones lack that one. The start page names the lock too, as `Safe.stolen` in
// messages/.
const suite = new CipherSuite(KEM_DHKEM_P256_HKDF_SHA256, KDF_HKDF_SHA256, AEAD_AES_256_GCM);
const BLOCK = 1024; // bytes: every message is filled up to a multiple, so its length says very little

export const { encode: toText, decode: toBytes } = base64urlnopad;
export const newSecret = () => toText(crypto.getRandomValues(new Uint8Array(32)));
const bytesOf = (text: string) => new TextEncoder().encode(text);

export type Keys = { publicKey: string; pairs: KeyPair<CryptoKey>[] };

// The same secret always gives the same keys. It has to be random, at least 32 bytes, and used for nothing
// else. The private key can't be read out again, not even by our own page. There can be several in `pairs`:
// see manager/key/keys.ts.
export async function keysFrom(secret: Uint8Array): Promise<Keys> {
  const pair = await suite.DeriveKeyPair(secret);
  return { publicKey: toText(await suite.SerializePublicKey(pair.publicKey)), pairs: [pair] };
}

function fill(data: unknown) {
  const message = bytesOf(JSON.stringify(data));
  const filled = new Uint8Array(Math.ceil(message.length / BLOCK) * BLOCK).fill(32); // spaces, which JSON skips
  filled.set(message);
  return filled;
}

// `context` says what a message is and whom it belongs to. It isn't secret, but a message that has been moved to
// another place doesn't open, apart from the two that docs/security.md names.
export async function seal(publicKey: string, data: unknown, context: string) {
  const key = await suite.DeserializePublicKey(toBytes(publicKey));
  const { encapsulatedSecret, ciphertext } = await suite.Seal(key, fill(data), {
    info: bytesOf(context),
  });
  return toText(new Uint8Array([...encapsulatedSecret, ...ciphertext]));
}

// Throws if no key fits, or if anything has been changed.
export async function open<Data>(
  { pairs }: Pick<Keys, "pairs">,
  sealed: string,
  context: string,
): Promise<Data> {
  const bytes = toBytes(sealed);
  const { Nenc: start } = suite.KEM;
  const message = await Promise.any(
    pairs.map((pair) =>
      suite.Open(pair, bytes.subarray(0, start), bytes.subarray(start), { info: bytesOf(context) }),
    ),
  );
  return JSON.parse(new TextDecoder().decode(message));
}

export const contextOf = {
  report: (organization: string, id: string) => `uhoh report ${organization} ${id}`,
  state: (organization: string, id: string) => `uhoh state ${organization} ${id}`,
  note: (organization: string) => `uhoh note ${organization}`,
  keyring: (organization: string) => `uhoh keyring ${organization}`,
  saved: (manager: string) => `uhoh saved ${manager}`, // the words of the key, in a manager's browser
  customer: () => "uhoh customer", // no ID, as there is none yet when it is locked
  secret: (name: string) => `uhoh secret ${name}`, // our copy of the server's own: see server/scripts/secret.ts
};
