// Before the server starts on your own computer: makes its secret and its database the first time. The site is there
// only after `npm run build`, but its folder has to be.
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { unstable_readConfig as readConfig } from "wrangler";
import { newToken } from "../secrets.ts";
import { ask, d1 } from "./database.ts";

const FILE = ".dev.vars";

mkdirSync("out", { recursive: true });
try {
  writeFileSync(FILE, "SITE=http://localhost:3000\n", { flag: "wx", mode: 0o600 });
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
}

// Every name that the real server needs. Where the form on the start page sends messages stays empty, as emails only show
// in the terminal here. The secrets are made: one, or two when the real one is being replaced.
type Names = { secrets: { required: string[] }; vars: { SECRETS: string[] } };
const { secrets, vars } = readConfig(
  { config: "wrangler.jsonc" },
  { hideWarnings: true },
) as unknown as Names;
if (!readFileSync(FILE, "utf8").endsWith("\n")) appendFileSync(FILE, "\n");
const saved = readFileSync(FILE, "utf8");
for (const name of new Set([...secrets.required, ...vars.SECRETS]))
  if (!new RegExp(`^${name}=`, "m").test(saved))
    appendFileSync(FILE, `${name}=${vars.SECRETS.includes(name) ? newToken() : ""}\n`);

d1("migrations", "apply", "DB", "--local");
// Keep codes that are still in the mail across restarts.
ask(`DELETE FROM login_codes WHERE expires <= ${Date.now()}`);
