// Runs before publishing, and stops it until the details of the company are there, as the site has to say who is behind
// it. Without the key for the list of customers, nobody could sign up.
import { registration } from "../lib/company.ts";
import { customersKey } from "../lib/customersKey.ts";

const missing = (["number", "address", "seat"] as const).filter((detail) => !registration[detail]);
if (missing.length) {
  console.error(`Not published. First fill in ${missing.join(", ")} in lib/company.ts.`);
  process.exit(1);
}
if (!customersKey) {
  console.error(
    "Not published. First make the key for the list of customers: npm run customers new",
  );
  process.exit(1);
}
