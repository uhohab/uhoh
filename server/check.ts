import { HTTPException } from "hono/http-exception";
import type { ValidationTargets } from "hono";
import { validator } from "hono/validator";
import { z } from "zod";
import { termsDate } from "../lib/company.ts";
import { EMAIL } from "../lib/fields.ts";
import { languages } from "../lib/languages.ts";
import { people } from "../lib/people.ts";
import { ID, PUBLIC_KEY, SECRET } from "../lib/sticker.ts";

// Validate the JSON body, path parameters or query string. Reject unexpected fields too.
export function check<Part extends keyof ValidationTargets, Shape extends z.ZodRawShape>(
  part: Part,
  shape: Shape,
) {
  const schema = z.strictObject(shape);
  return validator(part, (value) => {
    const { success, data } = schema.safeParse(value);
    if (!success) throw new HTTPException(400, { message: "Not valid" });
    return data;
  });
}

// Locked with lib/seal.ts, and at most this many letters. Only the letters that locked text is made of get in, so
// nothing with a space. The server can't open it, so it can't tell locked text from text that is made to look like it.
const sealed = (most: number) => z.base64url().min(1400).max(most);

// What the browser says when a passkey is made or used: see webauthn.ts. The limits have room for every kind of device.
const bytes = (most: number) =>
  z
    .base64url()
    .max(most)
    .transform((text) => Buffer.from(text, "base64url"));
const said = { client: bytes(2_000), data: bytes(3_000) };
const passkey = z.base64url().max(1_364); // its ID

export const is = {
  id: z.uuid(),
  expires: z.int().positive(),
  organization: z.string().regex(ID),
  publicKey: z.string().regex(PUBLIC_KEY),
  token: z.string().regex(SECRET),
  hash: z.string().regex(SECRET), // of a token, which is as long
  email: z.email({ pattern: EMAIL }).max(254).toLowerCase(),
  language: z.enum(languages),
  person: z.enum(people.map(({ id }) => id)), // one of us
  message: z.string().trim().min(1).max(5_000), // what someone writes to us
  code: z.string().regex(/^\d{8}$/),
  day: z.iso.date(),
  terms: z.literal(termsDate), // the wording that applies now, and no older one
  yesOrNo: z.boolean(),
  after: sealed(1_500), // where a page of public notes ended, locked by the server itself
  report: sealed(3_000), // about twice the longest one that the form can send
  note: sealed(5_000),
  state: sealed(50_000), // room for some hundred comments, or sixty of the longest
  keyring: sealed(50_000),
  customer: sealed(6_000),
  passkey,
  newPasskey: z.strictObject({ ...said, publicKey: bytes(1_000) }),
  usedPasskey: z.strictObject({ ...said, id: passkey, manager: z.uuid(), signature: bytes(1_000) }),
};
