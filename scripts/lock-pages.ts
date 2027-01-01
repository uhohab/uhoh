// Runs after every build. Gives each page a Content-Security-Policy: the browser then only loads what comes from
// ourselves, and only runs the scripts that were in the page when it was built. So a script that someone manages to
// sneak in does nothing.
//
// Next.js starts its pages with small scripts in the HTML itself. The policy names each of them by its hash, which
// is the standard way for pages that are built in advance.
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const SITE = "out";
const START = '<meta charSet="utf-8"/>'; // has to come first, and the policy before any script
const SCRIPT = /<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g;

const hashOf = (script: string) =>
  `'sha256-${createHash("sha256").update(script).digest("base64")}'`;

const policyFor = (html: string) => {
  const scripts = [...html.matchAll(SCRIPT)].map(([, script]) => hashOf(script));
  return [
    "default-src 'self'",
    ["script-src 'self'", ...new Set(scripts)].join(" "),
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join("; ");
};

const files = await readdir(SITE, { recursive: true });
const pages = files.filter((file) => file.endsWith(".html"));
for (const page of pages) {
  const file = join(SITE, page);
  const html = await readFile(file, "utf8");
  if (!html.includes(START)) throw new Error(`${page} doesn't start as expected`);
  const policy = `<meta http-equiv="Content-Security-Policy" content="${policyFor(html)}"/>`;
  await writeFile(file, html.replace(START, START + policy));
}
console.log(`Locked ${pages.length} pages`);
