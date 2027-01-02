// What the server says to Cloudflare to send an email. Only one of these tests needs a server.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { beforeEach, mock, test, type TestContext } from "node:test";
import { createTestHarness } from "wrangler";
import { company, registration } from "../../lib/company.ts";
import { languages } from "../../lib/languages.ts";
import en from "../../messages/en.json" with { type: "json" };
import type { Contact } from "../contacts.ts";
import type { Env } from "../env.ts";
import {
  sendAdded,
  sendChange,
  sendCode,
  sendGone,
  sendMessage,
  sendNews,
  sendNotice,
  sendUrgent,
} from "../mail.ts";
import type { Email } from "./playMail.ts";

const message = { inbox: "us@example.com", name: "Vanja", email: "lo@example.com", text: "Hi" };
const kim: Contact = { email: "kim@example.com", language: "en" };

// Cloudflare, played here. `refusal` is what it says no with.
let refusal: Error | null;
let sent: Email[];
const env = {
  SITE: "https://uhoh.test",
  SENDER: "noreply@example.com",
  EMAIL: {
    async send(email: Email) {
      sent.push(email);
      if (refusal) throw refusal;
    },
  },
} as unknown as Env;
const errors = mock.method(console, "error", () => {});
// Node writes its own warnings there too, such as that the clock we play is an experiment.
const logged = () =>
  errors.mock.calls
    .map((call): string => call.arguments[0])
    .filter((line) => !line.startsWith("(node:"))
    .map((line) => JSON.parse(line));

beforeEach((t) => {
  (t as TestContext).mock.timers.enable({ apis: ["setTimeout"] }); // so that nobody has to wait here
  [refusal, sent] = [null, []];
  errors.mock.resetCalls();
});

test("an email is only text, and the log says why one failed but not to whom", async () => {
  assert.ok(await sendCode(env, kim, "12345678"));
  const [{ text, ...rest }] = sent;
  assert.match(text, /^12345678\n/);
  // Nothing else. An `html` could have a picture in it, and that could tell who opens the email.
  assert.deepEqual(rest, {
    from: { name: "Uhoh", email: "noreply@example.com" },
    to: "kim@example.com",
    replyTo: undefined,
    subject: en.Email.code.subject,
  });

  refusal = Object.assign(new Error("Not to kim@example.com"), { code: "E_DELIVERY_FAILED" });
  assert.ok(!(await sendCode(env, kim, "12345678")));
  refusal = new TypeError("Not to kim@example.com"); // has no code
  assert.ok(!(await sendCode(env, kim, "12345678")));
  assert.deepEqual(logged(), [
    { event: "mail_fail", code: "E_DELIVERY_FAILED" },
    { event: "mail_fail", name: "TypeError" },
  ]);
});

test("an email that never gets an answer counts as not sent", async (t) => {
  const silent = { ...env, EMAIL: { send: () => new Promise<never>(() => {}) } };
  const sending = sendCode(silent, kim, "12345678");
  t.mock.timers.tick(10_000);
  assert.ok(!(await sending));
  assert.deepEqual(logged(), [{ event: "mail_fail", name: "TimeoutError" }]);
});

// The other tests take whatever we send. This asks Cloudflare's own copy for developers, with our real settings.
test("Cloudflare takes our emails the way they are, also with someone to answer", async (t) => {
  t.mock.timers.reset();
  const secrets = { SECRET: "x", INBOX_HENRIC: "x", INBOX_VANJA: "x" };
  const server = createTestHarness({ workers: [{ configPath: "./wrangler.jsonc", secrets }] });
  await server.listen();
  t.after(() => server.close());
  const real = { ...(await server.getWorker<Env>().getEnv()), SITE: env.SITE };
  assert.ok(await sendCode(real, kim, "12345678"), JSON.stringify(logged()));
  assert.ok(await sendMessage(real, { ...message, language: "en" }), JSON.stringify(logged()));
});

test("the emails show in the terminal on your own computer, but never on the real site", async (t) => {
  const shown = t.mock.method(console, "log", () => {});
  assert.ok(await sendCode({ ...env, SITE: "http://localhost:3000" }, kim, "12345678"));
  assert.match(shown.mock.calls[0].arguments[0], /^To: kim@example\.com\n[^]*12345678/);
  assert.deepEqual(sent, []);

  // There it would put the address and the code in the log.
  refusal = new Error("no");
  assert.ok(!(await sendCode(env, kim, "12345678")));
  assert.deepEqual([shown.mock.callCount(), sent.length], [1, 1]);
});

// Aktiebolagslagen, chapter 28, section 5, wants it in letters, and Bolagsverket counts emails too.
test("every email ends with the company, its number and its seat", async () => {
  const people = { by: "lo@example.com", who: "mo@example.com" };
  for (const language of languages) {
    const file = new URL(`../../messages/${language}.json`, import.meta.url);
    const { Email }: typeof en = JSON.parse(await readFile(file, "utf8"));
    const contact = { ...kim, language };
    sent = [];
    await sendCode(env, contact, "12345678");
    await sendAdded(env, contact);
    for (const name of ["replaced", "joined", "cameBack", "letIn", "removal", "newKey"] as const)
      await sendChange(env, contact, name, people);
    await sendNews(env, contact);
    await sendUrgent(env, contact);
    await sendNotice(env, contact);
    await sendGone(env, contact);
    await sendMessage(env, { ...message, language });

    // So that a new email gets a place here too.
    const subjects = (Object.values(Email) as { subject?: string }[]).flatMap(
      ({ subject }) => subject?.replace("{name}", "Vanja") ?? [],
    );
    assert.deepEqual(
      sent.map(({ subject }) => subject),
      subjects,
    );
    for (const { text } of sent) {
      const end = text.split("\n").at(-2)!;
      for (const part of [company, registration.number, registration.seat])
        assert.ok(end.includes(part), text);
      assert.doesNotMatch(text, /[{}]/);
    }
  }
});

// The one email that nobody can send the next day, as the address is gone by then.
test("a goodbye that never gets through is tried three times, and leaves an error", async (t) => {
  const sayGoodbye = async () => {
    let isDone = false;
    const goodbye = sendGone(env, kim).finally(() => {
      isDone = true;
    });
    while (!isDone) {
      await new Promise((resolve) => setImmediate(resolve));
      t.mock.timers.tick(3_000);
    }
    await goodbye;
    return [sent.length, ...logged().map(({ event }) => event)];
  };

  assert.deepEqual(await sayGoodbye(), [1]);
  refusal = new Error("no");
  const failed = ["mail_fail", "mail_fail", "mail_fail", "deletion_mail_failed"];
  assert.deepEqual(await sayGoodbye(), [4, ...failed]);
});
