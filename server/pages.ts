import { Hono } from "hono";
import { languageDetector } from "hono/language";
import { fallback, languages } from "../lib/languages.ts";
import type { App } from "./env.ts";

// The site is plain files, which Cloudflare sends without asking us. What ends up here is an address without a
// language, such as the one on the stickers, or one that doesn't exist. Visitors get the page in their own language
// right where they are. Never send them on to another address: iPhones may then lose what comes after #, and that is
// the key on the sticker, or the invite.
const pages = new Hono<App>();

pages.use(
  languageDetector({
    order: ["path", "header"],
    supportedLanguages: languages,
    fallbackLanguage: fallback,
    caches: false, // saves no cookie
  }),
);

pages.get("*", async (c) => {
  const { ASSETS } = c.env;
  const addressOf = (path: string) => new URL(`/${c.var.language}${path}`, c.req.url);

  let page = await ASSETS.fetch(
    new Request(addressOf(c.req.path === "/" ? "" : c.req.path), c.req.raw),
  );
  const isMissing = page.status === 404;
  if (isMissing) page = await ASSETS.fetch(addressOf("/404"));

  const headers = new Headers(page.headers);
  headers.append("Vary", "Accept-Language"); // the same address isn't the same page for everyone
  return new Response(page.body, { status: isMissing ? 404 : page.status, headers });
});

export default pages;
