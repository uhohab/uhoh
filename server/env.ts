import type { D1Database, RateLimit, SendEmail } from "@cloudflare/workers-types";
import type { Context } from "hono";

// What the server gets from Cloudflare: see wrangler.jsonc. There is more than one secret only while it is being
// replaced, and an inbox for each of us: see message.ts.
export type Secret = "SECRET" | `SECRET_${string}`;
export type Env = Record<Secret | `INBOX_${string}`, string> & {
  SECRETS?: Secret[];
  SITE: string;
  SENDER: string;
  EMAIL: SendEmail;
  DB: D1Database;
  ASSETS: { fetch: typeof fetch };
  LOGIN_LIMIT: RateLimit;
  REPORT_LIMIT: RateLimit;
  MANAGER_LIMIT: RateLimit;
};

export type Manager = { id: string; organization: string };
export type Login = Manager & {
  passkey: string;
  expires: number;
  unusedUntil: number;
  session: string;
};

// What login.ts finds out about a request, where the server asks for it: `browser` with `inBrowser`, and `manager` with
// `requireManager`.
export type App = { Bindings: Env; Variables: { browser: string; manager: Login } };
export type Asked = Context<App>;
