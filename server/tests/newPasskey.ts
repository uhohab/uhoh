import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";

const sha256 = (data: string | Buffer) => createHash("sha256").update(data).digest();
const toText = (data: string | Uint8Array) => Buffer.from(data).toString("base64url");
const makeKeys = () => generateKeyPairSync("ec", { namedCurve: "P-256" });

// A passkey, in place of a phone's or a computer's. `made` is what the browser sends when it is new, and `used` each
// time that somebody logs in with it. The half of the key that signs never leaves here.
//
// `lie` is for those who try to fool the server: what the browser says (`client`), which site the device did it for
// (`site`) and its marks (`flags`), instead of the truth. `keys` can be of another kind than what we ask for.
export type Lie = { client?: object; site?: string; flags?: number };
export type Passkey = ReturnType<typeof newPasskey>;
export function newPasskey(keys = makeKeys()) {
  const id = randomBytes(16);
  const publicKey = toText(keys.publicKey.export({ type: "spki", format: "der" }));

  function say(
    type: string,
    challenge: string,
    { client, site = "uhoh.test", flags }: Lie & { flags: number },
    more: number[] = [],
  ) {
    const what = { type, challenge: toText(challenge), origin: "https://uhoh.test", ...client };
    return {
      client: Buffer.from(JSON.stringify({ crossOrigin: false, ...what })),
      data: Buffer.concat([sha256(site), Buffer.from([flags, 0, 0, 0, 0, ...more])]),
    };
  }

  function made(challenge: string, lie?: Lie) {
    // Which kind of device it is, the ID with its length, and then the key once more in a form that we don't read.
    const more = [...randomBytes(16), 0, id.length, ...id, ...randomBytes(77)];
    const { client, data } = say("webauthn.create", challenge, { flags: 0x45, ...lie }, more);
    return { client: toText(client), data: toText(data), publicKey };
  }

  function used(challenge: string, manager: string, lie?: Lie) {
    const { client, data } = say("webauthn.get", challenge, { flags: 0x05, ...lie });
    const signature = sign("sha256", Buffer.concat([data, sha256(client)]), keys.privateKey);
    const said = { client: toText(client), data: toText(data), signature: toText(signature) };
    return { id: toText(id), manager, ...said };
  }

  return { id: toText(id), publicKey, made, used };
}
