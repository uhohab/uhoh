import { api } from "./api.ts";
import { toBytes, toText } from "./seal.ts";

// What a manager logs in with. Their phone or computer makes it, for our site only, and asks each time for the face,
// the finger or the PIN that unlocks the device. We only get to see what server/webauthn.ts needs to check that it did.
//
// Both of these have to start with a press on a button, or some browsers refuse.
const bytesOf = (text: string) => new TextEncoder().encode(text);
const textOf = (buffer: ArrayBuffer) => toText(new Uint8Array(buffer));
const listed = (id: string) => ({ type: "public-key" as const, id: toBytes(id) });
const userVerification = "required"; // by the face, the finger or the PIN

type Made = PublicKeyCredential & { response: AuthenticatorAttestationResponse };
type Used = PublicKeyCredential & { response: AuthenticatorAssertionResponse };

async function newChallenge() {
  const { challenge } = await api<{ challenge: string }>("challenge", { method: "POST" });
  return bytesOf(challenge);
}

// `manager` is the ID of who it is for. The device gives it back at each login, so nobody has to type who they are.
// `email` is only what the device shows. It makes no second one if it has one of `known`, the IDs of those there are.
export async function makePasskey({
  manager,
  email,
  known = [],
}: {
  manager: string;
  email: string;
  known?: string[];
}) {
  const { response } = (await navigator.credentials.create({
    publicKey: {
      challenge: await newChallenge(),
      rp: { name: "Uhoh" },
      user: { id: bytesOf(manager), name: email, displayName: email },
      // ES256, which is as strong as everything else here. Some computers with Windows only make RSA keys that are
      // weaker. Those offer the phone instead, or a security key.
      pubKeyCredParams: [{ type: "public-key", alg: -7 }],
      excludeCredentials: known.map(listed),
      authenticatorSelection: {
        residentKey: "required",
        requireResidentKey: true, // the same thing, for older browsers
        userVerification,
      },
    },
  })) as Made;
  return {
    client: textOf(response.clientDataJSON),
    data: textOf(response.getAuthenticatorData()),
    publicKey: textOf(response.getPublicKey()!),
  };
}

export async function signWithPasskey() {
  const { rawId, response } = (await navigator.credentials.get({
    publicKey: { challenge: await newChallenge(), userVerification },
  })) as Used;
  return {
    id: textOf(rawId),
    manager: new TextDecoder().decode(response.userHandle!),
    client: textOf(response.clientDataJSON),
    data: textOf(response.authenticatorData),
    signature: textOf(response.signature),
  };
}
