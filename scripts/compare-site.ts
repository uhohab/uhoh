// Compares the site on the internet with the one built from this code, file by file, so nobody has to take our word for
// what it does. `npm run compare` builds first. docs/security.md says what it proves, and what it doesn't.
import { readdir, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { site, stickerSite } from "../lib/company.ts";
import { languages } from "../lib/languages.ts";

const BUILT = "out";
const [atSite = site, atStickers = stickerSite] = process.argv.slice(2); // others are for the test

// What comes along with every file tells the browser what the page may do. Cloudflare reads it from the top of _headers,
// and never shows that file.
const [, rules] = (await readFile(join(BUILT, "_headers"), "utf8")).match(
  /^\/\*\n((?: {2}.+\n)+)/m,
)!;
const expected = rules.match(/\S.*/g)!.map((line) => line.split(/: (.*)/));

const files = (await readdir(BUILT, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile() && entry.name !== "_headers")
  .map((entry) => relative(BUILT, join(entry.parentPath, entry.name)));

// Says what differs, if anything does.
const differenceAt = async (address: string, file: string, language?: string) => {
  const parts = file.replace(/\.html$/, "").split(sep); // pages have addresses without it
  if (language) parts.shift();
  const path = parts.map(encodeURIComponent).join("/"); // Cloudflare wants a $ as %24
  const headers: HeadersInit = language ? { "Accept-Language": language } : {};
  const answer = await fetch(new URL(`/${path}`, address), { headers, redirect: "manual" });
  const body = Buffer.from(await answer.arrayBuffer());
  // A browser would follow a redirect, even if its body is exactly the page we built. Refresh is another way to do that.
  if (answer.status !== 200) return `HTTP ${answer.status}`;
  if (answer.headers.has("refresh")) return "Refresh";
  const missing = expected.find(([name, value]) => answer.headers.get(name) !== value);
  if (missing) return missing[0];
  return body.equals(await readFile(join(BUILT, file))) ? null : "the file";
};

function stop(...lines: string[]): never {
  console.error(lines.join("\n"));
  process.exit(1);
}

async function compare(address: string) {
  const first = await fetch(address, { redirect: "manual" }).catch(() => null);
  await first?.body?.cancel();
  if (first?.status !== 200) {
    const reason = first ? `returned HTTP ${first.status}` : "didn't answer";
    stop(`${address} ${reason}, so the site could not be verified.`);
  }

  // Everything would still work, so nobody would notice.
  if (address !== atSite && first.headers.get("server") === "cloudflare")
    stop(`${address} leads straight to Cloudflare, which logs the internet address of each phone.`);

  // Then browsers would tell Cloudflare what goes wrong, straight from the phone. It is on there from the start.
  if (first.headers.has("nel") || first.headers.has("report-to"))
    stop(
      `${address} asks browsers to report errors, and they don't go through bunny.net.`,
      "Turn off Network Error Logging at Cloudflare.",
    );

  const different: string[] = [];
  const check = async (name: string, file: string, language?: string) => {
    const difference = await differenceAt(address, file, language);
    if (difference) different.push(`${name}: ${difference}`);
  };
  for (const file of files) {
    await check(file, file);

    // The stickers lead to addresses without a language, and there the server picks the file.
    const language = languages.find(
      (name) => file === `${name}.html` || file.startsWith(name + sep),
    );
    if (language && file.endsWith(".html") && !file.endsWith("404.html"))
      await check(`${file}, without the language`, file, language);
  }

  if (different.length)
    stop(
      `At ${address}, ${different.length} of the answers differ from this code:`,
      ...different,
      ...(different.some((line) => line.endsWith(".woff2: the file"))
        ? ["\nThe fonts differ too. Google may have changed them since, and then most files do."]
        : []),
    );
  console.log(
    `All ${files.length} files at ${address} are the same as this code, with and without a language.`,
  );
}

// Phones get the site from the address on the stickers, so what is there counts just as much.
for (const address of new Set([atSite, atStickers])) await compare(address);
