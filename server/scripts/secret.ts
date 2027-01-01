// A new secret for the server, and a copy of it that only our twelve words on paper open. Cloudflare never shows it
// again, and without it no manager can log in.
//
//   node server/scripts/secret.ts new SECRET FILE    makes one, and saves the copy in FILE
//   node server/scripts/secret.ts open SECRET FILE   opens the copy. Turn off the network first
//
// Both write the secret to whatever comes after | or >, and never on the screen.
import { readFileSync, writeFileSync } from "node:fs";
import { customersKey } from "../../lib/customersKey.ts";
import { cleanPhrase, keysFromPhrase } from "../../lib/phrase.ts";
import { contextOf, open, seal } from "../../lib/seal.ts";
import { newToken } from "../secrets.ts";
import { readPhrase } from "./readPhrase.ts";

const stop = (reason: string) => {
  console.error(reason);
  process.exit(1);
};

const commands = {
  // The copy comes first: a secret without one is what this is here to stop. An old copy is never written over.
  async new(name: string, file: string) {
    if (!customersKey) stop("First make our twelve words: npm run customers new");
    const secret = newToken();
    const copy = await seal(customersKey, secret, contextOf.secret(name));
    writeFileSync(file, copy, { flag: "wx", mode: 0o600, flush: true });
    return secret;
  },

  async open(name: string, file: string) {
    const copy = readFileSync(file, "utf8").trim();
    const typed = await readPhrase("The twelve words", process.stderr);
    const keys = await keysFromPhrase(cleanPhrase(typed)).catch(() =>
      stop("Not the words of a key."),
    );
    return open<string>(keys, copy, contextOf.secret(name)).catch(() =>
      stop(`Those words don’t open ${file} as ${name}.`),
    );
  },
};

const [command, name, file] = process.argv.slice(2);
if (!Object.hasOwn(commands, command ?? "") || !file)
  stop("Use new or open, with a name and a file: see the top of this file.");
if (process.stdout.isTTY) stop("The secret would show here. Send it on with | or >.");
process.stdout.write(await commands[command as keyof typeof commands](name, file));
