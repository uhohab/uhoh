import type { ScheduledController } from "@cloudflare/workers-types";
import { Hono, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { csrf } from "hono/csrf";
import { HTTPException } from "hono/http-exception";
import { matchedRoutes } from "hono/route";
import { secureHeaders } from "hono/secure-headers";
import account from "./account.ts";
import type { App, Asked, Env } from "./env.ts";
import join from "./join.ts";
import { log, logCrash, who } from "./log.ts";
import login, { requireManager } from "./login.ts";
import logins from "./logins.ts";
import managers from "./managers.ts";
import message from "./message.ts";
import { nightly } from "./nightly.ts";
import pages from "./pages.ts";
import passkeys from "./passkeys.ts";
import phone from "./phone.ts";
import reports from "./reports.ts";

// The server, built with Hono. It receives locked reports and gives them to the managers who can open them. It has
// no way of opening them itself. The rules it must keep:
// - Nothing that someone wrote, and no address of a phone or a person, in a log.
// - Only what is in migrations/ is saved. A new column needs a good reason.
const api = new Hono<App>();

// Nothing under /api is a page, so a browser may load nothing for it. The site has its own in public/_headers.
const headers = secureHeaders({
  strictTransportSecurity: "max-age=63072000; includeSubDomains",
  contentSecurityPolicy: {
    defaultSrc: ["'none'"],
    baseUri: ["'none'"],
    objectSrc: ["'none'"],
    frameAncestors: ["'none'"],
  },
});

// Nothing without encryption, as others could read it on the way. It is refused and not sent on to https, or nobody
// would notice that the address is wrong. On your own computer there is none, and SITE says so.
const requireHttps: MiddlewareHandler<App> = async ({ req, env }, next) => {
  if (req.url.startsWith("http:") && !env.SITE.startsWith("http:"))
    throw new HTTPException(403, { message: "Use https" });
  await next();
};

api.use(headers, requireHttps, csrf(), bodyLimit({ maxSize: 200_000 }));
api.use(async (c, next) => {
  await next();
  c.header("Cache-Control", "no-store");
});

// For a service that checks that we are up.
api.get("/health", async (c) => {
  await c.env.DB.prepare("SELECT 1").run();
  return c.json({ ok: true });
});

api.route("/", phone);
api.route("/", login);
api.route("/", join);
api.route("/", message);

// Everything under /manager needs a login.
api.use("/manager/*", requireManager);
api.route("/manager", account);
api.route("/manager", logins);
api.route("/manager", managers);
api.route("/manager", passkeys);
api.route("/manager", reports);

const app = new Hono<App>();
app.route("/api", api);
app.route("/", pages);

const isFromPhone = ({ path }: Asked["req"]) =>
  phone.routes.some((route) => path === `/api${route.path}`);

// Whoever tries to get in leaves a line for each refusal: what they tried and who they are logged in as. Never the
// address, as it can hold an ID, only the pattern that it fits. A wrong code or passkey, or a message that didn't go
// out, has "logged" as its cause, and like every 429 it has a line of its own already.
//
// Never for a phone. The line would show when someone tried to report.
function logRefusal({ status, cause }: HTTPException, c: Asked) {
  if (status === 429 || cause === "logged" || isFromPhone(c.req)) return;
  const event = [400, 413].includes(status) ? "input_validation_fail" : "authz_fail";
  const route = matchedRoutes(c).findLast(({ path }) => !path.endsWith("*"))?.path ?? "unknown";
  log.warn(event, { status, method: c.req.method, route, ...who(c.var.manager) });
}

app.onError((error, c) => {
  if (error instanceof HTTPException) {
    logRefusal(error, c);
    return error.getResponse();
  }
  logCrash(error);
  return c.text("Something went wrong", 500);
});

// The app itself, so that a test can see everything it answers to.
export default Object.assign(app, {
  scheduled: ({ scheduledTime }: ScheduledController, env: Env) => nightly(env, scheduledTime),
});
