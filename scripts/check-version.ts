// Runs before publishing, after the build. Each version is one set of files, or nobody would know which code to compare
// the site with. So it stops if the site already has this version, but with other files. It can't see changes in the
// server: nobody can from the outside.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { site } from "../lib/company.ts";
import { fallback } from "../lib/languages.ts";
import pkg from "../package.json" with { type: "json" };

const [address = site] = process.argv.slice(2); // another is for the test

// Without a site there is nothing to mix it up with, as the first time.
const answer = await fetch(new URL(`/${fallback}`, address)).catch(() => null);
const page = answer?.ok ? await answer.text() : "";

// It comes from lib/version.ts.
if (page.includes(`>v${pkg.version}<`)) {
  const compare = fileURLToPath(new URL("compare-site.ts", import.meta.url));
  const { status, stderr } = spawnSync(process.execPath, [compare, address, address], {
    encoding: "utf8",
  });
  if (status !== 0) {
    console.error(
      `${stderr}\nNot published. ${address} already has version ${pkg.version}, and it isn't the same as this code.\n` +
        "Raise the number first: `npm version patch` for a small change, `npm version minor` for something new.",
    );
    process.exit(1);
  }
}
