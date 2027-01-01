// Who our customers are. The site can only write to the list. Reading it takes the twelve words on our paper.
//
//   npm run customers new                          once: makes the words, for you to write down
//   npm run customers save                         saves the list in customers.json, still locked
//   npm run customers open                         opens that file. Turn off the network first
//   npm run customers change 7K4M-92XF             when something about a customer has changed
//
// `save` and `change` are about your own computer. For the real ones: npm run customers -- save --remote
import { readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { inBatches } from "../../lib/batches.ts";
import { type Customer, lockCustomer, nobody, openCustomer } from "../../lib/customers.ts";
import { customersKey } from "../../lib/customersKey.ts";
import { cleanPhrase, keysFromPhrase, newPhrase } from "../../lib/phrase.ts";
import { ID } from "../../lib/sticker.ts";
import { ask } from "./database.ts";
import { readPhrase } from "./readPhrase.ts";

const FILE = "customers.json";
const KEY_FILE = "lib/customersKey.ts";

const [command, ...options] = process.argv.slice(2);
const isReal = options.includes("--remote");
const stop = (reason: string) => {
  console.error(reason);
  process.exit(1);
};

// Asks in the terminal, so that nothing ends up in its history.
async function answersTo(...questions: string[]) {
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  const answers: string[] = [];
  for (const question of questions) answers.push((await terminal.question(`${question}: `)).trim());
  terminal.close();
  return answers;
}

type Row = { id: string; sealed: string | null };

const commands = {
  // Only once: what is locked with a key needs the words of that same key.
  async new() {
    if (customersKey) stop(`There is a key already, in ${KEY_FILE}.`);
    const phrase = newPhrase();
    const { publicKey } = await keysFromPhrase(phrase);
    const words = phrase.split(" ");
    const numbered = words.map((word, index) => `  ${index + 1}. ${word}`);
    console.log(
      `\nWrite these down twice, by hand, and keep them in two places:\n\n${numbered.join("\n")}\n`,
    );
    console.log("They are saved nowhere. Never type them into a chat, an email or a website.\n");
    for (;;) {
      const typed = cleanPhrase(
        await readPhrase("Type them from your paper, to see that they are right"),
      );
      if (typed === phrase) break;
      const typedWords = typed.split(" ");
      const wrong = words.findIndex((word, index) => word !== typedWords[index]);
      console.log(
        wrong < 0 ? "Those are too many words." : `Word ${wrong + 1} isn’t right. Try again.`,
      );
    }
    console.clear(); // so that nobody sees the words, or copies them by mistake
    const file = readFileSync(KEY_FILE, "utf8");
    const saved = file.replace(/customersKey =\s*""/, `customersKey =\n  "${publicKey}"`);
    if (saved === file) stop(`Nothing was saved: there is no empty customersKey in ${KEY_FILE}.`);
    writeFileSync(KEY_FILE, saved);
    console.log(`Right. The part that locks is in ${KEY_FILE}. Close this window now.`);
  },

  save() {
    const list = ask<Row>("SELECT id, sealed_customer AS sealed FROM organizations", isReal);
    writeFileSync(FILE, JSON.stringify(list), { mode: 0o600 });
    console.log(`${list.length} in ${FILE}, still locked.`);
  },

  // Shows them, and saves nothing.
  async open() {
    const list: Row[] = JSON.parse(readFileSync(FILE, "utf8"));
    const isRow = (row: Row) =>
      ID.test(row?.id) && (row.sealed === null || typeof row.sealed === "string");
    if (!Array.isArray(list) || !list.every(isRow)) stop(`Invalid customer list in ${FILE}.`);
    const typed = await readPhrase("The twelve words");
    const keys = await keysFromPhrase(cleanPhrase(typed)).catch(() =>
      stop("Not the words of a key."),
    );
    // After the key has been replaced, the old words still open what was locked before that.
    if (keys.publicKey !== customersKey)
      console.log("These aren’t the words of the key in use. What they don’t open shows as ?.");
    const rows = await inBatches(list, async ({ id, sealed }) => {
      const customer = sealed && (await openCustomer(keys, sealed).catch(() => ({ name: "?" })));
      const row: Partial<Customer> & { id: string } = { id };
      // Nothing else: they could have sent another ID along.
      for (const detail of [...Object.keys(nobody), "email"] as (keyof Customer)[])
        row[detail] = (customer as Partial<Customer> | null)?.[detail];
      return row;
    });
    console.table(rows);
    console.log(`Delete ${FILE} when you are done.`);
  },

  async change() {
    const organization = options.find((option) => ID.test(option));
    if (!organization) stop("Which one? Give its ID, such as 7K4M-92XF.");
    const [name, address, person, position, email] = await answersTo(
      "Name",
      "Postal address",
      "Contact person",
      "Their position",
      "Their email address",
    );
    const sealed = await lockCustomer({ name, address, person, position, email });
    const changed = ask(
      `UPDATE organizations SET sealed_customer = '${sealed}' WHERE id = '${organization}' RETURNING id`,
      isReal,
    );
    console.log(changed.length ? "Changed." : "There is no such organization.");
  },
};

if (!Object.hasOwn(commands, command ?? ""))
  stop("Use new, save, open or change: see the top of this file.");
await commands[command as keyof typeof commands]();
