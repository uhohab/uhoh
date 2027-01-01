// What is the same in every language. The logo itself is drawn in components/Logo.tsx.
export const brand = "Uhoh";
export const slogan = ["No name,", "no blame."]; // never translated. The second half gets the italic font in the headline
export const site = "https://uhoh.app"; // the server's own copy is SITE in wrangler.jsonc

// Where the stickers lead: the same site, but at an address that can go through someone else, who hides the internet
// address of the phone. It is on every sticker, so it can never change. The README says more under "Anonymity".
export const stickerSite = "https://go.uhoh.app";

export const email = "hello@uhoh.app";

// Where anyone can read the code. Whoever runs a changed version has to lead to their own: the license says so.
export const source = "https://github.com/uhohab/uhoh";

// The company behind the brand. The year is when the site was made: leave it.
export const company = "Grundbulten 164970 AB";
export const copyright = `© 2026 ${company}`;

// What the law wants on the site (aktiebolagslagen, chapter 28, section 5, and e-handelslagen, section 8). It shows on
// the pages with the terms, the GDPR agreement and what we save. The number is in the footer too, and every email
// has the number and the seat. Without the first three, `npm run deploy` stops.
export const registration = {
  number: "559616-7154",
  address: "Herrestadsvägen 9, 241 34 Eslöv",
  seat: "Eslöv", // the town where the board has its seat
  vat: "", // such as "SE559123456701", if the company is registered for VAT
};

// Whom to ask about the GDPR agreement: the EU wants a name and a position there.
export const contact = "Henric Romlin, CTO";

// The day of the wording that people accept when they sign up. A change only applies to those who have said yes to it, so
// the managers who have accepted an older one are asked: see manager/NewTerms.tsx. Change it each time something changes
// in the terms or the GDPR agreement, and write what is new in `news`, under "NewTerms" in messages/.
export const termsDate = "2027-01-01";

// When someone last went through every page and step for people with disabilities: see "Accessibility" in messages/.
export const accessibilityDate = "2026-12-31";
