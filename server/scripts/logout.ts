// Ends logins from our side, for when a manager can't, or when something has leaked. They can log in again at once, so
// another manager also has to remove whoever shouldn't.
//
//   npm run logout 7K4M-92XF                 everyone in an organization, on your own computer
//   npm run logout 0b7e…                     one manager. Their ID is in the log
//   npm run logout everyone                  all managers everywhere
//   npm run logout -- --remote 7K4M-92XF     for real
import { ID } from "../../lib/sticker.ts";
import { ask } from "./database.ts";

const MANAGER = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

const options = process.argv.slice(2);
const isReal = options.includes("--remote");
const [whose] = options.filter((option) => option !== "--remote");

const where =
  whose === "everyone"
    ? "true"
    : ID.test(whose)
      ? `manager IN (SELECT id FROM managers WHERE organization = '${whose}')`
      : MANAGER.test(whose) && `manager = '${whose}'`;
if (!where) {
  console.error("Whose? Give an organization's ID, such as 7K4M-92XF, a manager's ID or everyone.");
  process.exit(1);
}

const ended = ask(`DELETE FROM sessions WHERE ${where} RETURNING manager`, isReal);
console.log(`Logins that ended: ${ended.length}.`);
