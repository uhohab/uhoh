import { createTranslator } from "use-intl/core";
import { company, email as ours, registration } from "../lib/company.ts";
import type { Language } from "../lib/languages.ts";
import en from "../messages/en.json" with { type: "json" };
import sv from "../messages/sv.json" with { type: "json" };
import type { Contact } from "./contacts.ts";
import type { Env } from "./env.ts";
import { log } from "./log.ts";

const messages: Record<Language, typeof en> = { sv, en };

// The emails we send, through Cloudflare: https://developers.cloudflare.com/email-service/api/send-emails/workers-api/
// Only as text. Nothing in them may tell anyone who opens them, or when: the law wants a yes before that.
//
// `name` is the one under "Email" in messages/, and `values` go into its text. Each ends with the company, its number
// and its seat, as the law wants.
//
// They never say what is in a report, only that there is one, and if it can't wait. They have no links either, as nobody
// should get used to clicking in emails about logging in. Gives whether Cloudflare took it.
type Email = Exclude<keyof typeof en.Email, "from">;
type Values = Record<string, string>;
async function send(
  env: Env,
  { email, language, replyTo }: Contact & { replyTo?: string },
  name: Email,
  values?: Values,
  timeout = 10_000,
) {
  const t = createTranslator({
    locale: language,
    messages: messages[language],
    namespace: "Email",
  });
  const subject = t(`${name}.subject`, values);
  const from = t("from", { company, ...registration });
  const text = `${t(`${name}.text`, values)}\n${from}`;

  // On your own computer they show in the terminal.
  if (env.SITE.startsWith("http:")) {
    console.log(`To: ${email}\nSubject: ${subject}\n\n${text}`);
    return true;
  }

  const sender = { name: "Uhoh", email: env.SENDER };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise((_, reject) => {
    timer = setTimeout(reject, timeout, { name: "TimeoutError" });
  });
  try {
    await Promise.race([env.EMAIL.send({ from: sender, to: email, replyTo, subject, text }), late]);
    return true;
  } catch (error) {
    // Cloudflare's own `code` for why. Not its message: that could hold the address.
    const { name: reason, code } = error as { name: string; code?: string };
    log.error("mail_fail", code ? { code } : { name: reason });
    return false;
  } finally {
    clearTimeout(timer);
  }
}

// One of our pages, as people would type it.
const addressOf = (env: Env, path: string) => new URL(env.SITE).host + path;

// `contact` is who gets it.
export const sendCode = (env: Env, contact: Contact, code: string) =>
  send(env, contact, "code", { code });

export const sendNews = (env: Env, contact: Contact) =>
  send(env, contact, "news", { address: addressOf(env, "/manager") });

// There are new terms to accept. It says what is new, in the same words as the page that asks for the yes.
export const sendNotice = (env: Env, contact: Contact) =>
  send(env, contact, "notice", {
    news: messages[contact.language].NewTerms.news,
    terms: addressOf(env, "/terms"),
    address: addressOf(env, "/manager"),
  });

// To one of us, from someone who wrote in the form on the start page: see message.ts. An answer goes straight to them.
type Message = Contact & { inbox: string; name: string; text: string };
export const sendMessage = (env: Env, { inbox, name, email, language, text }: Message) =>
  send(env, { email: inbox, language, replyTo: email }, "message", { name, email, text });

// For what can't wait for the night. Tries three times, within the Worker's background lifetime. Gives whether it was
// sent.
async function insist(env: Env, contact: Contact, name: Email, values?: Values) {
  for (const delay of [0, 1000, 3000]) {
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    if (await send(env, contact, name, values, 5_000)) return true;
  }
  return false;
}

// Someone has reported a problem that can't wait: see urgent.ts.
export const sendUrgent = (env: Env, contact: Contact) =>
  insist(env, contact, "urgent", { address: addressOf(env, "/manager") });

// A manager has one more passkey. If it wasn't them, someone else can get in, so the email says what to do then.
export const sendAdded = (env: Env, contact: Contact) =>
  insist(env, contact, "added", { address: addressOf(env, "/manager"), email: ours });

// To all managers: see changes.ts. `people` are the email addresses of whoever did it, `by`, and of the one who joined,
// came back or was removed, `who`.
export const sendChange = (env: Env, contact: Contact, name: Email, people: Values) =>
  insist(env, contact, name, { ...people, email: ours });

// Once deleted, there is no address left to write to tomorrow. It is kept in memory only.
export async function sendGone(env: Env, contact: Contact) {
  if (!(await insist(env, contact, "gone"))) log.error("deletion_mail_failed");
}
