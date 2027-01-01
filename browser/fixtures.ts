// What the tests start with: the site as it was built, with our own server behind it, and people who visit it in a
// real browser. `give` hands over what a test asks for, and what comes after that is done when the test is over.
// Playwright calls it `use`, which ESLint takes for one of React's hooks.
import {
  type BrowserContext,
  type ConsoleMessage,
  expect,
  type Page,
  test as base,
} from "@playwright/test";
import { randomInt } from "node:crypto";
import { createTestHarness } from "wrangler";
import { newToken } from "../server/secrets.ts";
import { type Email, sent, workersWith } from "../server/tests/playMail.ts";
import { type Label, press } from "./helpers.ts";

export { expect };

// The server says no on purpose now and then. To the browser every such answer is an error.
const isAnswer = (message: ConsoleMessage) => message.location().url.includes("/api/");

// A device that makes passkeys, and always says that it is them. Chrome's engine can play one itself, and then it also
// notices if our headers forbid passkeys. In the others Playwright answers in the browser's place.
async function givePasskeys(page: Page, browserName: string) {
  const person = page.context();
  if (browserName !== "chromium") return person.credentials.install();
  const device = await person.newCDPSession(page);
  await device.send("WebAuthn.enable");
  return device.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
    },
  });
}

type PerTest = {
  newPerson: () => Promise<Page>;
  chooseInMenu: (page: Page, label: Label) => Promise<void>;
};
export type PerWorker = {
  secrets: { SECRET: string };
  server: {
    site: string;
    codeFor: (email: string) => Promise<string>;
    toUs: (inbox: string) => Email;
    nextMorning: () => Promise<unknown>;
  };
};
export const test = base.extend<PerTest, PerWorker>({
  secrets: [{ SECRET: newToken() }, { scope: "worker" }],

  // Each process that runs tests has a server of its own, with an empty database. Two browsers never share one, so the
  // same person can sign up in both.
  server: [
    async ({ secrets }, give) => {
      // It has encryption, or Safari wouldn't keep our cookies. And a name, as passkeys don't work at 127.0.0.1.
      const dev = { local_protocol: "https", upstream_protocol: "https" } as const;
      const at = (SITE: string) => ({ workers: workersWith({ dev, vars: { SITE }, secrets }) });
      const server = createTestHarness(at("https://localhost"));
      const { port } = (await server.listen()).url;
      const site = `https://localhost:${port}`;
      await server.update(at(site));
      const worker = server.getWorker();
      await worker.applyD1Migrations("DB");

      await give({
        site,

        // The code in the latest email to that address.
        codeFor: async (email) => {
          const find = () => sent.findLast(({ to }) => to === email)?.text.match(/^\d{8}$/m)?.[0];
          await expect.poll(find).toBeTruthy();
          return find()!;
        },

        // The latest email that went to one of us.
        toUs: (inbox) => sent.findLast(({ to }) => to === inbox)!,

        // Plays what happens early every morning.
        nextMorning: () =>
          worker.scheduled({ cron: "17 4 * * *", scheduledTime: new Date(Date.now() + 864e5) }),
      });
      await server.close();
    },
    { scope: "worker" },
  ],
  baseURL: ({ server }, give) => give(server.site),

  // Gives the page of someone new, with a browser and an internet address of their own: the server only lets so many
  // logins a minute come from the same one. An error on any of their pages fails the test, also one that doesn't show.
  newPerson: async ({ browser, browserName }, give) => {
    const people: BrowserContext[] = [];
    const errors: unknown[] = [];
    await give(async () => {
      const person = await browser.newContext({
        extraHTTPHeaders: { "CF-Connecting-IP": `2001:db8:${randomInt(65_536).toString(16)}::1` },
        permissions: browserName === "chromium" ? ["clipboard-write"] : [], // it asks first, and nobody is there
      });
      people.push(person);
      person.on("weberror", (error) => errors.push(error.error().stack));
      person.on("console", (message) => {
        if (message.type() === "error" && !isAnswer(message)) errors.push(message.text());
      });
      const page = await person.newPage();
      await givePasskeys(page, browserName);
      return page;
    });
    // Before they leave, as Playwright then takes pictures in a way that Safari's engine says is wrong.
    expect(errors).toEqual([]);
    for (const person of people) await person.close();
  },
  page: async ({ newPerson }, give) => give(await newPerson()),

  // The manager's menu. On a phone it is behind a button.
  chooseInMenu: ({ isMobile }, give) =>
    give(async (page, label) => {
      if (isMobile) await press(page, "Header.menu");
      await press(page, label);
    }),
});
