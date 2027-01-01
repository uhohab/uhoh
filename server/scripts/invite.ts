// Makes a link for an organization that nobody can log in to any more. It works once, for a week. With the address of a
// manager who has lost their passkey it lets them back in, and with any other it makes a new manager. All managers
// there get an email when it is used, and it says that we made the invite.
//
//   npm run invite 7K4M-92XF                 on your own computer
//   npm run invite -- --remote 7K4M-92XF     for real
//
// First make sure that whoever asks belongs there, and never by email alone: a stranger may be in the mailbox. They
// still need the printed key to read anything.
import { site } from "../../lib/company.ts";
import { ID } from "../../lib/sticker.ts";
import { INVITE_LASTS } from "../managers.ts";
import { hash, newToken } from "../secrets.ts";
import { ask } from "./database.ts";

const options = process.argv.slice(2);
const isReal = options.includes("--remote");
const organization = options.find((option) => ID.test(option));
if (!organization) {
  console.error(
    "Which organization? Give its ID, such as 7K4M-92XF. New ones sign up on the site.",
  );
  process.exit(1);
}

const token = newToken();
ask(
  `INSERT INTO invites (token_hash, organization, expires)
   VALUES ('${hash(token)}', '${organization}', ${Date.now() + INVITE_LASTS})`,
  isReal,
);

const address = isReal ? site : "http://localhost:3000";
console.log(`\n  Organization: ${organization}\n  Invite: ${address}/manager#${token}\n`);
