// What a test server needs, so that no emails go out. They end up in `sent` instead.
import { experimental_readRawConfig as readRawConfig, type Unstable_RawConfig } from "wrangler";

export type Email = {
  from: { name: string; email: string };
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
  html?: string;
};
export const sent: Email[] = [];

// What Cloudflare says: the `code` it refuses an email with, and a promise to `wait` for before it answers.
type Answer = { code: string | null; wait: Promise<unknown> | null };
export const mailer: Answer = { code: null, wait: null };

const { fetch } = globalThis;
globalThis.fetch = async (url, request) => {
  if (new URL(url as string).hostname !== "mailer.test") return fetch(url, request);
  sent.push(await (request as Request).json());
  await mailer.wait;
  return Response.json({ code: mailer.code });
};

// Our server as it really is, but with a worker of our own that takes the emails. `more` changes the settings.
const { rawConfig } = readRawConfig({ config: "wrangler.jsonc" });
export const sender = rawConfig.vars!.SENDER as string;
type Settings = Omit<Unstable_RawConfig, "secrets"> & { secrets: Record<string, string> };
export const workersWith = ({ vars, secrets, ...more }: Settings) => [
  {
    config: {
      ...rawConfig,
      send_email: [],
      services: [{ binding: "EMAIL", service: "mailer" }],
      ...more,
    },
    vars,
    secrets: { INBOX_HENRIC: "henric@example.com", INBOX_VANJA: "vanja@example.com", ...secrets },
  },
  {
    config: {
      name: "mailer",
      main: "server/tests/mailer.ts",
      compatibility_date: rawConfig.compatibility_date,
    },
  },
];
