// Tries to log in without the right passkey, and to get into an account with only the mailbox.
import assert from "node:assert/strict";
import { createPublicKey, generateKeyPairSync, type KeyObject } from "node:crypto";
import { mock, test } from "node:test";
import { email as ours, stickerSite } from "../../lib/company.ts";
import { makePasskey, signWithPasskey } from "../../lib/passkey.ts";
import type { Contact } from "../contacts.ts";
import type { Env } from "../env.ts";
import { hash, lockContextOf, newToken, unlock } from "../secrets.ts";
import { CHALLENGE_LASTS, isSigned, newChallenge, readNew, timeUsed } from "../webauthn.ts";
import {
  addPasskey,
  anna,
  askForCode,
  bo,
  mailer,
  browsers,
  call,
  challengeFor,
  cookieFrom,
  finish,
  from,
  inviteFrom,
  join,
  logged,
  logIn,
  noticesTo,
  organizationOf,
  passkeys,
  SECRET,
  sealedCustomer,
  server,
  sql,
  start,
  statusOf,
  typeCode,
  tryLogIn,
  waitFor,
  worker,
} from "./helpers.ts";
import { type Lie, newPasskey, type Passkey } from "./newPasskey.ts";

const enter = async (used: object, browser: string) =>
  (await from(browser, "session", { language: "en", passkey: used })).status;
type Listed = { id: string; made: number; isThis: boolean };
const listOf = async (cookie: string) =>
  (await call("manager/passkeys", { cookie })).json<Listed[]>();
const loggedInFor = (minutes: number, cookie: string) =>
  sql(
    "UPDATE sessions SET expires = expires - ? WHERE token_hash = ?",
    minutes * 60_000,
    hash(cookie.split("=")[1]),
  );

test("only the right passkey logs in, and only on our site and in the browser that asked", async () => {
  const { email } = bo;
  const { passkey, manager } = passkeys.get(email)!;
  const count = async () => (await sql("SELECT 1 FROM sessions")).length;
  const before = await count();
  server.clearLogs();

  const lies = [
    { client: { type: "webauthn.create" } },
    { client: { origin: "https://evil.example" } },
    { client: { origin: "https://sub.uhoh.test" } },
    { client: { origin: "http://uhoh.test" } },
    { client: { origin: "http://localhost:3000" } },
    { client: { crossOrigin: true } },
    { client: { challenge: undefined } },
    { client: { challenge: { toString: 0 } } }, // which can't be made into text
    { client: { challenge: "MS4yLjM" } },
    { site: "evil.example" },
    { flags: 0x01 }, // someone was there, but nobody knows who
    { flags: 0x04 },
  ];
  for (const lie of lies)
    assert.equal((await tryLogIn(email, { lie })).status, 401, JSON.stringify(lie));

  const used = async (change?: object) => ({
    ...passkey.used(await challengeFor(email), manager),
    ...change,
  });
  const other = newPasskey().used(await challengeFor(email), manager);
  const tries = [
    await used({ signature: other.signature }),
    await used({ signature: "" }),
    await used({ data: other.data.slice(0, 20) }),
    await used({ client: "" }),
    await used({ client: Buffer.from("null").toString("base64url") }),
    { ...other, id: passkey.id }, // signed by another passkey
    other, // one that nobody has saved
    await used({ manager: passkeys.get(anna.email)!.manager }),
  ];
  for (const one of tries) assert.equal(await enter(one, email), 401);

  // What the device signed for one browser is no use in another.
  assert.equal(await enter(await used(), "stranger"), 401);
  assert.equal(await enter(await used(), "one without a cookie"), 401);
  assert.equal(await count(), before);

  // Each of them leaves a line, which says whose passkey it was.
  const lines = logged("authn_login_fail");
  const { organization } = bo;
  assert.equal(lines.length, lies.length + tries.length + 2);
  assert.deepEqual(lines[0], { level: "warn", event: "authn_login_fail", manager, organization });
  assert.equal(lines.filter(({ manager }) => !manager).length, 2);

  assert.equal((await tryLogIn(email)).status, 204);
});

test("what a passkey has signed works once, and for ten minutes", async () => {
  const { email } = bo;
  const { passkey, manager } = passkeys.get(email)!;
  const [earlier, used] = [
    passkey.used(await challengeFor(email), manager),
    passkey.used(await challengeFor(email), manager),
  ];
  assert.equal(await enter(used, email), 204);
  assert.equal(await enter(used, email), 401);
  assert.equal(await enter(earlier, email), 401);

  await sql("UPDATE passkeys SET used = 0 WHERE id = ?", passkey.id);
  const browser = hash(browsers.get(email)!.split("=")[1]);
  const madeAgo = (time: number, env = { SECRET }) => {
    mock.timers.enable({ apis: ["Date"], now: Date.now() - time });
    const challenge = newChallenge(env as Env, browser);
    mock.timers.reset();
    return passkey.used(challenge, manager);
  };
  assert.equal(await enter(madeAgo(CHALLENGE_LASTS + 1_000), email), 401);
  assert.equal(await enter(madeAgo(0, { SECRET: newToken() }), email), 401); // not made by us
  assert.equal(await enter(madeAgo(CHALLENGE_LASTS - 30_000), email), 204);

  // The night forgets when they were used, so a stolen database doesn't say. But not while it still matters.
  const { passkey: hers } = passkeys.get(anna.email)!;
  await logIn(anna.email);
  await sql("UPDATE passkeys SET used = ? WHERE id = ?", Date.now() - 3_600_000, passkey.id);
  await worker.scheduled({ cron: "17 4 * * *" });
  const usedOf = async (id: string) =>
    (await sql<{ used: number }>("SELECT used FROM passkeys WHERE id = ?", id))[0].used;
  assert.equal(await usedOf(passkey.id), 0);
  assert.ok((await usedOf(hers.id)) > 0);
});

// The reason for all of this. Someone who reads a manager's email gets the codes, but never gets in with them.
test("a mailbox alone opens nothing, and a lost passkey takes an invite from someone in there", async (t) => {
  const olga = await start("olga@example.com");
  const { organization, email } = olga;
  t.after(() => sql("DELETE FROM organizations WHERE id = ?", organization));
  const { manager, passkey: lost } = passkeys.get(email)!;
  const per = "per@example.com";
  const pers = await join(per, await inviteFrom(olga));
  const phone = await logIn(email, "her phone");
  const rows = () => sql("SELECT id FROM passkeys WHERE manager = ?", manager);

  // Signing up, or with an invite from somewhere else.
  assert.equal((await typeCode(email, await askForCode(email))).status, 409);
  const elsewhere = await inviteFrom(bo);
  await sql("DELETE FROM login_codes");
  assert.equal((await typeCode(email, await askForCode(email, elsewhere), elsewhere)).status, 409);
  assert.equal((await finish(email, { customer: await sealedCustomer })).status, 401);
  assert.equal((await finish(email, { invite: elsewhere })).status, 401);

  // Per invites her. The right code tells her device who she is. It doesn't log her in, or take away what she has.
  await sql("DELETE FROM login_codes");
  const invite = await inviteFrom({ cookie: pers, organization });
  const typed = await typeCode(email, await askForCode(email, invite), invite);
  assert.deepEqual(await typed.json(), { manager });
  assert.equal(cookieFrom(typed, "session"), undefined);
  assert.equal(await statusOf("manager/account", { cookie: phone }), 200);
  // That is of no use with another invite, or to start something new.
  for (const how of [{ invite: elsewhere }, { customer: await sealedCustomer }]) {
    assert.equal((await finish(email, how)).status, 401);
    await sql("UPDATE login_codes SET expires = ?", Date.now() + 60_000); // so that she can go on
  }
  assert.deepEqual(await rows(), [{ id: lost.id }]);

  const passkey = newPasskey();
  server.clearLogs();
  const response = await finish(email, { invite }, { passkey });
  assert.equal(response.status, 204);
  assert.deepEqual(logged("passkeys_replaced"), [
    { level: "info", event: "passkeys_replaced", manager, organization },
  ]);
  assert.equal(await organizationOf(cookieFrom(response, "session")!), organization);
  assert.deepEqual(await rows(), [{ id: passkey.id }]);
  for (const cookie of [phone, olga.cookie])
    assert.equal(await statusOf("manager/account", { cookie }), 401);
  assert.equal(await enter(lost.used(await challengeFor(email), manager), email), 401);
  assert.equal(await enter(passkey.used(await challengeFor(email), manager), email), 204);
  assert.equal((await tryLogIn(per)).status, 204);
  assert.equal(
    (await sql("SELECT 1 FROM managers WHERE organization = ?", organization)).length,
    2,
  );

  // Both the invite and the code are used up.
  assert.equal((await finish(email, { invite })).status, 401);
  assert.equal((await sql("SELECT 1 FROM invites WHERE token_hash = ?", hash(invite))).length, 0);
});

test("a new passkey takes a right code, and has to be made here and now", async () => {
  const email = "tage@example.com";
  const how = { customer: await sealedCustomer };
  assert.equal((await finish(email, how)).status, 401);
  const code = await askForCode(email);
  assert.equal((await finish(email, how)).status, 401);
  assert.equal((await typeCode(email, code)).status, 200);

  // Whoever has typed the right code can start over at once, and then it takes the new one.
  const again = await askForCode(email);
  assert.equal((await finish(email, how)).status, 401);
  assert.equal((await typeCode(email, again)).status, 200);
  assert.equal((await finish(email, how, { browser: "stranger" })).status, 401);
  assert.equal((await finish("someone@example.com", how, { browser: email })).status, 401);

  const lies = [
    { client: { type: "webauthn.get" } },
    { client: { origin: "https://evil.example" } },
    { client: { challenge: "MS4yLjM" } },
    { site: "evil.example" },
    { flags: 0x41 },
    { flags: 0x05 }, // it has none to give
  ];
  for (const lie of lies)
    assert.equal((await finish(email, how, { lie })).status, 400, JSON.stringify(lie));

  // One that somebody else has already. Nothing is saved, not even the organization.
  const count = async () => (await sql("SELECT 1 FROM organizations")).length;
  const before = await count();
  const { passkey: theirs } = passkeys.get(bo.email)!;
  assert.equal((await finish(email, how, { passkey: theirs })).status, 500);
  assert.equal(await count(), before);
  await sql("UPDATE login_codes SET expires = ?", Date.now() + 60_000);
  assert.equal((await finish(email, how)).status, 204);
  await sql("DELETE FROM login_codes");
});

test("managers can have a passkey for each device, and removing one ends its logins", async (t) => {
  const saga = await start("saga@example.com");
  const { organization, cookie, email } = saga;
  t.after(() => sql("DELETE FROM organizations WHERE id = ?", organization));
  const { passkey: first, manager } = passkeys.get(email)!;
  const add = (passkey: Passkey, { by = cookie, lie }: { by?: string; lie?: Lie } = {}) =>
    addPasskey(email, { organization, cookie: by }, passkey, lie);
  const remove = (id: string, by = cookie) =>
    statusOf(`manager/passkeys/${id}`, { method: "DELETE", cookie: by, organization });

  const second = newPasskey();
  assert.equal(await add(second, { lie: { flags: 0x41 } }), 400);
  assert.equal(await add(second), 204);
  assert.equal(await add(second), 429); // it is there already
  const list = await listOf(cookie);
  assert.deepEqual(
    list.map(({ id, isThis }) => [id, isThis]),
    [
      [first.id, true],
      [second.id, false],
    ],
  );
  assert.ok(list.every(({ made }) => Math.abs(made - Date.now()) < 60_000));
  const used = second.used(await challengeFor("phone"), manager);
  const response = await from("phone", "session", { language: "en", passkey: used });
  const phone = cookieFrom(response, "session")!;
  assert.equal(await organizationOf(phone), organization);

  // An old login could be one that somebody found. It must not leave a way in, or lock the owner out.
  await loggedInFor(31, phone);
  assert.equal(await add(newPasskey(), { by: phone }), 403);
  assert.equal(await remove(first.id, phone), 403);
  assert.equal((await listOf(phone)).length, 2);

  // Not the one in use, so there is always one left that works. And never somebody else's.
  assert.equal(await remove(first.id), 403);
  const { passkey: theirs } = passkeys.get(bo.email)!;
  assert.equal(await remove(theirs.id), 404);
  assert.equal(
    await add({
      made: (...say) => ({ ...theirs.made(...say), publicKey: first.publicKey }),
    } as Passkey),
    429,
  );
  assert.equal((await tryLogIn(bo.email)).status, 204);

  assert.equal(await remove(second.id), 204);
  assert.equal(await remove(second.id), 404);
  assert.equal(await statusOf("manager/account", { cookie: phone }), 401);
  assert.equal(await statusOf("manager/account", { cookie }), 200);
  assert.equal(await enter(second.used(await challengeFor("phone"), manager), "phone"), 401);

  // Ten at most, also when many come at once.
  server.clearLogs();
  const many = await Promise.all(Array.from({ length: 12 }, () => add(newPasskey())));
  assert.equal(many.filter((status) => status === 204).length, 9);
  assert.equal(many.filter((status) => status === 429).length, 3);
  assert.equal((await listOf(cookie)).length, 10);
  assert.equal(logged("excess_rate_limit_exceeded")[0].at, "passkeys");
});

// The mailbox is the one place where a manager notices that somebody else has got in.
test("managers get an email about each new passkey, and it says what to do", async (t) => {
  await sql("DELETE FROM login_codes");
  const lena = await start("annalena@example.com"); // on the page in Swedish
  const { organization, email } = lena;
  t.after(() => sql("DELETE FROM organizations WHERE id = ?", organization));
  const [ulf, vide] = ["ulf@example.com", "vide@example.com"];
  const aboutPasskeys = (one: string) =>
    noticesTo(one).filter(({ subject }) => /passkey|inloggningsnyckel/.test(subject));
  await join(ulf, await inviteFrom(lena));
  await waitFor(() => noticesTo(email).length && noticesTo(ulf).length); // that he has joined

  // One more under Settings. Cloudflare doesn't take the first try.
  mailer.code = "E_INTERNAL_SERVER_ERROR";
  assert.equal(await addPasskey(email, lena), 204);
  await waitFor(() => aboutPasskeys(email).length === 1);
  mailer.code = null;
  await waitFor(() => aboutPasskeys(email).length === 2);
  // Nothing is added here, so there is nothing to tell.
  assert.equal(await addPasskey(email, lena, newPasskey(), { flags: 0x41 }), 400);
  assert.equal(await addPasskey(email, lena, passkeys.get(email)!.passkey), 429);

  // With an invite, instead of all the others.
  await join(ulf, await inviteFrom(lena));
  await waitFor(() => aboutPasskeys(ulf).length && aboutPasskeys(email).length === 3);

  const added = aboutPasskeys(email);
  assert.deepEqual(added[0], added[1]);
  assert.equal(added[0].subject, "Ny inloggningsnyckel i Uhoh");
  assert.match(added[0].text, /uhoh\.test\/manager/);
  const replaced = aboutPasskeys(ulf);
  assert.equal(replaced[0].subject, "Your passkey in Uhoh is replaced");
  for (const { text } of [...added, ...replaced]) {
    assert.ok(text.includes(ours));
    assert.doesNotMatch(text, /https?:|[{}]/);
  }
  // Their first ones gave no email, and nobody else heard about the one under Settings. Whoever comes back hasn't
  // joined.
  await join(vide, await inviteFrom(lena));
  await waitFor(() => noticesTo(vide).length && noticesTo(email).length === 5);
  const counts = (of: typeof noticesTo) => [email, ulf, vide].map((one) => of(one).length);
  assert.deepEqual(
    [counts(aboutPasskeys), counts(noticesTo)],
    [
      [3, 1, 0],
      [5, 3, 1],
    ],
  );
});

// In a browser that we play here, with a device that does what it is asked to and nothing more.
test("the pages ask a device for what the server wants", async (t) => {
  const email = "vera@example.com";
  const { manager } = await (
    await typeCode(email, await askForCode(email))
  ).json<{ manager: string }>();
  const passkey = newPasskey();
  const textOf = (bytes: BufferSource) => Buffer.from(bytes as Uint8Array).toString();
  const bytesOf = (text: string) => new Uint8Array(Buffer.from(text, "base64url")).buffer;
  const marksFor = ({ userVerification }: { userVerification?: string }) =>
    userVerification === "required" ? 5 : 1;
  const saved: { user: BufferSource; id: string }[] = []; // what is on the device

  const credentials = {
    async create({ publicKey: wanted }: Required<CredentialCreationOptions>) {
      const { residentKey, ...how } = wanted.authenticatorSelection!;
      assert.deepEqual(
        wanted.excludeCredentials!.map(({ id }) => textOf(id)),
        ["old"],
      );
      assert.deepEqual(wanted.pubKeyCredParams, [{ type: "public-key", alg: -7 }]);
      if (residentKey === "required") saved.push({ user: wanted.user.id, id: passkey.id });
      const made = passkey.made(textOf(wanted.challenge), { flags: 0x40 + marksFor(how) });
      return {
        response: {
          clientDataJSON: bytesOf(made.client),
          getAuthenticatorData: () => bytesOf(made.data),
          getPublicKey: () => bytesOf(made.publicKey),
        },
      };
    },
    async get({ publicKey: wanted }: Required<CredentialRequestOptions>) {
      const [{ user, id }] = saved; // nobody says which one, so it has to know
      const used = passkey.used(textOf(wanted.challenge), null!, { flags: marksFor(wanted) });
      return {
        rawId: bytesOf(id),
        response: {
          userHandle: user,
          clientDataJSON: bytesOf(used.client),
          authenticatorData: bytesOf(used.data),
          signature: bytesOf(used.signature),
        },
      };
    },
  };
  Object.defineProperty(navigator, "credentials", { value: credentials, configurable: true });
  t.after(() => delete (navigator as { credentials?: unknown }).credentials);
  t.mock.method(globalThis, "fetch", (path: string) => from(email, path.replace("/api/", "")));

  const known = [Buffer.from("old").toString("base64url")];
  const made = await makePasskey({ manager, email, known });
  const data = { email, language: "en", passkey: made, customer: await sealedCustomer };
  assert.equal((await from(email, "join", data)).status, 204);
  assert.equal(await enter(await signWithPasskey(), email), 204);
});

test("our emails follow the language of the last login", async () => {
  const { passkey, manager } = passkeys.get(anna.email)!;
  const contact = async () => {
    const [{ locked }] = await sql<{ locked: string }>(
      "SELECT locked_contact AS locked FROM managers WHERE id = ?",
      manager,
    );
    return {
      locked,
      ...(await unlock<Contact>({ SECRET }, locked, lockContextOf.contact(manager))),
    };
  };
  const before = await contact();
  assert.equal(before.language, "sv");
  const used = passkey.used(await challengeFor(anna.email), manager);
  assert.equal(await enter(used, anna.email), 204); // this one is in English
  const find = async () => (await contact()).language === "en";
  for (let tries = 0; tries < 60 && !(await find()); tries++)
    await new Promise((resolve) => setTimeout(resolve, 50));
  const { language, email } = await contact();
  assert.deepEqual({ language, email }, { language: "en", email: anna.email });

  // A damaged one must not keep them out.
  await sql("UPDATE managers SET locked_contact = 'x' WHERE id = ?", manager);
  server.clearLogs();
  assert.equal((await tryLogIn(anna.email)).status, 204);
  await waitFor(() => logged("sys_crash").length);
  await sql("UPDATE managers SET locked_contact = ? WHERE id = ?", before.locked, manager);
});

// What comes in here is made up by whoever sends it, so all of it has to be looked at.
test("we only save passkeys of the kind that we ask for", async () => {
  const env = { SECRET, SITE: "https://uhoh.test" } as Env;
  type Said = Parameters<typeof readNew>[2];
  const read = (passkey: Passkey, change?: (said: Said) => Partial<Said>) => {
    const { client, data, publicKey } = passkey.made(newChallenge(env, "one"));
    const said: Record<string, string | Buffer> = { client, data, publicKey };
    for (const name of Object.keys(said))
      said[name] = Buffer.from(said[name] as string, "base64url");
    return readNew(env, "one", { ...said, ...change?.(said as Said) } as Said);
  };
  const passkey = newPasskey();
  assert.deepEqual(read(passkey), { id: passkey.id, publicKey: passkey.publicKey });
  const others: { publicKey: KeyObject; privateKey: KeyObject }[] = [
    generateKeyPairSync("ec", { namedCurve: "P-224" }),
    generateKeyPairSync("ec", { namedCurve: "P-384" }),
    generateKeyPairSync("rsa", { modulusLength: 2048 }), // what some computers with Windows make
    generateKeyPairSync("rsa-pss", { modulusLength: 2048 }),
    generateKeyPairSync("ed25519"),
    generateKeyPairSync("x25519"),
  ];
  for (const keys of others) assert.equal(read(newPasskey(keys)), null);
  assert.equal(
    read(newPasskey(), () => ({ publicKey: Buffer.from("junk") })),
    null,
  );

  // The ID is cut off, too short, or longer than it can be.
  const withLength = (length: number) => (said: Said) => {
    const data = Buffer.concat([said.data, Buffer.alloc(2_000)]);
    data.writeUInt16BE(length, 53);
    return { data };
  };
  assert.equal(read(newPasskey(), withLength(1_023))!.id.length, 1_364);
  for (const change of [
    withLength(0),
    withLength(15),
    withLength(1_024),
    ({ data }: Said) => ({ data: data.subarray(0, 37) }),
    ({ data }: Said) => ({ data: data.subarray(0, 60) }),
    () => ({ data: Buffer.alloc(0) }),
  ])
    assert.equal(read(newPasskey(), change), null);
});

test("any port will do on your own computer, but no other address", () => {
  const passkey = newPasskey();
  const { publicKey } = passkey;
  const isIn = (site: string, origin?: string) => {
    const env = { SECRET, SITE: site } as Env;
    const lie = { client: { origin }, site: new URL(site).hostname };
    const used: Record<string, string | Buffer> = passkey.used(
      newChallenge(env, "one"),
      "anyone",
      lie,
    );
    for (const name of ["client", "data", "signature"])
      used[name] = Buffer.from(used[name] as string, "base64url");
    return Boolean(timeUsed(env, "one", publicKey, used as Parameters<typeof timeUsed>[3]));
  };
  const local = "http://localhost:3000";
  assert.ok(isIn(local, local));
  assert.ok(isIn(local, "http://localhost:8787"));
  for (const origin of ["http://localhost:1.evil.example", "https://evil.example", undefined])
    assert.ok(!isIn(local, origin));
  assert.ok(isIn("https://uhoh.app", "https://uhoh.app"));
  assert.ok(!isIn("https://uhoh.app", local));
  assert.ok(!isIn("https://uhoh.app", stickerSite)); // that one goes through someone else
});

// So it isn't only our own passkeys that fit: https://www.w3.org/TR/webauthn-3/#sctn-test-vectors-none-es256.
test("the W3C's own example is signed right, but doesn't show who was there", () => {
  const key = {
    kty: "EC",
    crv: "P-256",
    x: "r--hb5fKmy0j64bMtkCY0g25CFYGLrJJwzqbZy8m32E",
    y: "kwpWuHovymYzSwNFir-HlxfBLMaO1zKQry4mZHlrkiA",
  };
  const said = {
    client: Buffer.from(
      '{"type":"webauthn.get","challenge":"OcDnUhQXulTUPo3JUXT0I97pvzzYBP9tZchXyav01Ag","origin":"https://example.org","crossOrigin":false}',
    ),
    data: Buffer.from("v6vDdDKViwYzYNOtZGHJxHNa5_jt1GWSpeDwFFKy5LUZAAAAAA", "base64url"),
    signature: Buffer.from(
      "MEYCIQD1Ck4uRAkknEqFO6NhKC8JhB303UVHoTqHeAIY3v_NOAIhAISArA8Lk1OBdPV1vxGh3V14xuSGAT-TcpXqE2U-Mx6H",
      "base64url",
    ),
  };
  const spki = createPublicKey({ key, format: "jwk" }).export({ type: "spki", format: "der" });
  const publicKey = spki.toString("base64url");
  assert.ok(isSigned(publicKey, said));
  assert.ok(!isSigned(publicKey, { ...said, client: Buffer.from("{}") }));
  assert.equal(
    timeUsed({ SECRET, SITE: "https://example.org" } as Env, "one", publicKey, said),
    null,
  );
});
