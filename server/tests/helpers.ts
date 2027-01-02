// What the tests of the server share: a server with an empty database, so they never touch the one you use, and two
// organizations with a manager each. Every test file that imports this gets a server of its own.
import assert from "node:assert/strict";
import { randomInt, randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { after, before } from "node:test";
import type { D1PreparedStatement, Response } from "@cloudflare/workers-types";
import { createTestHarness, type WorkerHandle } from "wrangler";
import { termsDate } from "../../lib/company.ts";
import { keysFromPhrase, newPhrase } from "../../lib/phrase.ts";
import { contextOf, seal } from "../../lib/seal.ts";
import type { Saved } from "../../manager/reports/openReport.ts";
import { readReports } from "../../manager/reports/pages.ts";
import type { Env } from "../env.ts";
import { newToken } from "../secrets.ts";
import { type Lie, newPasskey, type Passkey } from "./newPasskey.ts";
import { type Email, mailer, sent, workersWith } from "./playMail.ts";

export { mailer, sent };

export const SECRET = newToken();
export const server = createTestHarness({
  workers: workersWith({ vars: { SITE: "https://uhoh.test" }, secrets: { SECRET } }),
});
export let worker: WorkerHandle<Env>;
export let env: Env;
export let anna: Started; // two managers, in an organization each
export let bo: Started;

before(async () => {
  mkdirSync("out", { recursive: true }); // the server doesn't start without it, even before the first build
  await server.listen();
  worker = server.getWorker<Env>();
  await worker.applyD1Migrations("DB");
  env = await worker.getEnv();
  anna = await start("anna@example.com");
  bo = await start("bo@example.com");
});
after(() => server.close());

export const sql = async <Row = Record<string, unknown>>(question: string, ...values: unknown[]) =>
  (
    await env.DB.prepare(question)
      .bind(...values)
      .all<Row>()
  ).results;

// The same database, which also counts how many rows the questions in a batch look at. `read` gives the number so far.
export const countingDB = () => {
  let rows = 0;
  const DB = {
    prepare: (question: string) => env.DB.prepare(question),
    batch: async (questions: D1PreparedStatement[]) => {
      const answers = await env.DB.batch(questions);
      for (const { meta } of answers) rows += meta.rows_read;
      return answers;
    },
  };
  return { DB, read: () => rows };
};

// As a browser would send it. Every call seems to come from a new place, or the limits would stop the tests.
type Request = {
  method?: string;
  data?: object;
  cookie?: string;
  headers?: Record<string, string>;
  organization?: string;
  scheme?: string;
};
export const call = (
  path: string,
  { method = "GET", data, cookie, headers, organization, scheme = "https" }: Request = {},
) =>
  worker.fetch(`${scheme}://uhoh.test/api/${path}`, {
    method,
    headers: {
      "Sec-Fetch-Site": "same-origin",
      "CF-Connecting-IP": `2001:db8:${randomInt(1, 65_536).toString(16)}:${randomInt(65_536).toString(16)}::1`,
      ...(data && { "Content-Type": "application/json" }),
      ...(cookie && { Cookie: cookie }),
      ...(organization && { "X-Organization": organization }),
      ...headers,
    },
    body: data && JSON.stringify(data),
  }) as Promise<unknown> as Promise<Response>;
export const statusOf = async (...request: Parameters<typeof call>) =>
  (await call(...request)).status;

// Some work goes on after the answer. Gives what `find` finds, as soon as there is something.
export const waitFor = async <Found>(find: () => Found | Promise<Found>) => {
  for (let tries = 0; tries < 60; tries++) {
    const found = await find();
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return assert.fail("Nothing came");
};

const languageOf = (email: string) => (email.startsWith("anna") ? "sv" : "en"); // so both are tried

// The cookie of each browser. A code only works in the one that asked for it, and so does what a passkey signs. Each
// address has a browser with the same name, unless the test says that it is somebody else who asks.
export const browsers = new Map<string, string>();
export const cookieFrom = (response: Response, name: string) =>
  response.headers
    .getSetCookie()
    .find((cookie) => cookie.startsWith(`__Host-${name}=`))
    ?.split(";")[0];
export const from = async (
  browser: string,
  path: string,
  data?: object,
  { cookie, ...more }: Request = {},
) => {
  const cookies = [browsers.get(browser), cookie].filter(Boolean).join("; ");
  const response = await call(path, { method: "POST", data, cookie: cookies, ...more });
  const saved = cookieFrom(response, "browser");
  if (saved) browsers.set(browser, saved);
  return response;
};

// Who a new organization is, locked as in lib/customers.ts, but with a key of our own.
export const ourWords = newPhrase();
export const bakery = {
  name: "Bageriet",
  address: "Storgatan 1, 111 22 Stockholm",
  person: "Anna Ek",
  position: "VD",
  email: "anna@example.com",
};
export const sealedCustomer = keysFromPhrase(ourWords).then(({ publicKey }) =>
  seal(publicKey, bakery, contextOf.customer()),
);
export const emailsTo = (email: string) => sent.filter(({ to }) => to === email);
const isCode = ({ text }: Email) => /^\d{8}\n/.test(text);
const codesTo = (email: string) => emailsTo(email).filter(isCode);
export const noticesTo = (email: string) => emailsTo(email).filter((one) => !isCode(one)); // everything else

// The steps of joining, as the page takes them. Without an `invite` they sign up, which takes a yes to the terms.
// `askForCode` gives the code in the email.
export const ask = async (email: string, invite?: string, browser = email) => {
  const how = invite ? { invite } : { terms: termsDate };
  const data = { email, language: languageOf(email), ...how };
  return (await from(browser, invite ? "invite" : "signup", data)).status;
};
export const askForCode = async (email: string, ...how: [invite?: string, browser?: string]) => {
  const before = codesTo(email).length;
  assert.equal(await ask(email, ...how), 204);
  const { text } = await waitFor(() => codesTo(email)[before]);
  return text.slice(0, 8);
};
export const typeCode = (email: string, code: string, invite?: string, browser = email) =>
  from(browser, "code", { email, code, invite });

// What each address logs in with. `join` goes all the way, and gives the cookie of the login. `finish` is the last step
// of it, with the answer as it is.
export const passkeys = new Map<string, { passkey: Passkey; manager: string }>();
export const challengeFor = async (browser: string) =>
  (await (await from(browser, "challenge")).json<{ challenge: string }>()).challenge;
type Way = { browser?: string; passkey?: Passkey; cookie?: string; lie?: Lie };
export const finish = async (
  email: string,
  how: object,
  { browser = email, passkey = newPasskey(), lie }: Way = {},
) => {
  const made = passkey.made(await challengeFor(browser), lie);
  return from(browser, "join", { email, language: languageOf(email), passkey: made, ...how });
};
export const join = async (email: string, invite?: string) => {
  const typed = await typeCode(email, await askForCode(email, invite), invite);
  assert.equal(typed.status, 200);
  const { manager } = await typed.json<{ manager: string }>();
  const passkey = newPasskey();
  const how = invite ? { invite } : { customer: await sealedCustomer };
  const response = await finish(email, how, { passkey });
  assert.equal(response.status, 204);
  passkeys.set(email, { passkey, manager });
  return cookieFrom(response, "session")!;
};

export const tryLogIn = async (email: string, { browser = email, cookie, lie }: Way = {}) => {
  const { passkey, manager } = passkeys.get(email)!;
  const used = passkey.used(await challengeFor(browser), manager, lie);
  return from(browser, "session", { language: languageOf(email), passkey: used }, { cookie });
};
export const logIn = async (email: string, browser?: string) => {
  const response = await tryLogIn(email, { browser });
  assert.equal(response.status, 204);
  return cookieFrom(response, "session")!;
};
// Under Settings, by someone who is logged in with that address. Gives the status.
type Who = Pick<Started, "organization" | "cookie">;
export const addPasskey = async (
  email: string,
  { organization, cookie }: Who,
  passkey = newPasskey(),
  lie?: Lie,
) => {
  const data = { passkey: passkey.made(await challengeFor(email), lie) };
  const headers = { "X-Organization": organization };
  return (await from(email, "manager/passkeys", data, { cookie, headers })).status;
};
export const inviteFrom = async ({ cookie, organization }: Who) =>
  (
    await (
      await call("manager/invites", { method: "POST", cookie, organization })
    ).json<{ token: string }>()
  ).token;

export const organizationOf = async (cookie: string) =>
  (await (await call("manager/account", { cookie })).json<{ organization: string }>()).organization;

// An organization with a manager and a key, as it is when someone has signed up.
export type Started = Awaited<ReturnType<typeof start>>;
export const start = async (email: string) => {
  const cookie = await join(email);
  const organization = await organizationOf(cookie);
  const phrase = newPhrase();
  const keys = await keysFromPhrase(phrase);
  const sealedKeyring = await seal(keys.publicKey, { old: [] }, contextOf.keyring(organization));
  const data = { publicKey: keys.publicKey, sealedKeyring, replaces: null };
  for (let times = 0; times < 2; times++)
    // as when the first answer got lost
    assert.equal(await statusOf("manager/key", { method: "PUT", organization, cookie, data }), 204);
  return { organization, email, cookie, phrase, keys, sealedKeyring };
};

export const words = {
  danger: "Cable across the floor by the blue door",
  place: "Kitchen",
  risk: "medium",
  date: "2026-12-28",
};
// A new report from a phone. The managers don't see it before the next morning, unless it `isUrgent`.
type Sticker = Pick<Started, "organization" | "keys">;
export const sendNew = async (
  { organization, keys }: Sticker,
  {
    id = randomUUID(),
    date = words.date,
    isUrgent = false,
  }: {
    id?: string;
    date?: string;
    isUrgent?: boolean;
  } = {},
) => {
  const { publicKey } = keys;
  const sealed = await seal(publicKey, { ...words, date }, contextOf.report(organization, id));
  const data = { organization, id, publicKey, sealed, day: date, isUrgent };
  return { id, status: await statusOf("report", { method: "PUT", data }) };
};
// The same, for a test that can't wait until then.
export const send = async (whose: Sticker, id?: string) => {
  const saved = await sendNew(whose, { id });
  await sql(
    "UPDATE reports SET locked_day = NULL, written = 0 WHERE id = ? AND locked_day NOT NULL",
    saved.id,
  );
  return saved;
};
type Manager = Who & Sticker;
export const listOf = ({ cookie, organization, keys }: Manager) =>
  readReports(
    { organization, publicKey: keys.publicKey },
    async (path, options) => (await call(path, { cookie, ...options })).json(),
    (report: Saved) => report,
  );

// What a phone gets that has scanned the sticker: the public notes and the counts. `keys` are the ones on that sticker.
export const seenWith = ({ organization, keys: { publicKey } }: Sticker, after?: string) =>
  call("notes", { method: "POST", data: { organization, publicKey, after } });

// Whether the managers get an email about new reports in the morning: 1 or 0. `forget` takes it away.
export const news = {
  of: async ({ organization }: Sticker) =>
    (await sql("SELECT has_news FROM organizations WHERE id = ?", organization))[0].has_news,
  forget: ({ organization }: Sticker) =>
    sql("UPDATE organizations SET has_news = 0 WHERE id = ?", organization),
};

export const removeReport = (
  { organization, cookie, keys }: Manager,
  id: string,
  version: string | null,
) => removeReports({ organization, cookie, keys }, [{ id, version }]);
export const removeReports = (
  { organization, cookie, keys }: Manager,
  reports: Pick<Saved, "id" | "version">[],
) =>
  statusOf("manager/reports", {
    method: "DELETE",
    organization,
    cookie,
    data: { publicKey: keys.publicKey, reports },
  });

// What the server has written in its log since the last `server.clearLogs()`.
type Line = { level: string; event: string } & Record<string, unknown>;
export const logged = (event?: string): Line[] =>
  server
    .getLogs()
    .filter(({ message }) => message.startsWith("{"))
    .map(({ level, message }) => ({ level, ...JSON.parse(message) }))
    .filter((line) => !event || line.event === event);

export const change = async (
  { organization, keys, cookie }: Manager,
  id: string,
  version: string | null,
  fixed = false,
) => {
  const note = await seal(keys.publicKey, { text: "New cable" }, contextOf.note(organization));
  const state = await seal(keys.publicKey, { fixed }, contextOf.state(organization, id));
  const data = { state, note: fixed ? note : null, fixed, version, publicKey: keys.publicKey };
  return statusOf(`manager/reports/${id}`, { method: "PUT", cookie, organization, data });
};
