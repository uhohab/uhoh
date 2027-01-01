// Takes the place of Cloudflare's email in the tests: see playMail.ts, which gets each email and says how it goes.
// @ts-expect-error Its types only come with all of Cloudflare's, which clash with those of a browser.
import { WorkerEntrypoint } from "cloudflare:workers";
import type { Email } from "./playMail.ts";

export default class Mailer extends WorkerEntrypoint {
  async send(email: Email) {
    const answer = await fetch("https://mailer.test", {
      method: "POST",
      body: JSON.stringify(email),
    });
    const { code } = (await answer.json()) as { code: string | null };
    if (code) throw Object.assign(new Error(`Not sent to ${email.to}`), { code });
    return { messageId: "<1@example.com>" };
  }
}
