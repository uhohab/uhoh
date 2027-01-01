// Every language must have the same texts, or something would be missing on the page or in an email. There are also
// things that the texts have to say, or may never say.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { test } from "node:test";
import { termsDate } from "../lib/company.ts";
import { fallback, languages } from "../lib/languages.ts";

const read = async (language: string) =>
  JSON.parse(await readFile(new URL(`${language}.json`, import.meta.url), "utf8"));

// The name of each text, with what the code puts into it: "Report.fixed.deleted {count". What comes after "one" and
// "other" is text.
const INSERTED = /(?<!one |other )\{\w+|<\w+>/g;
type Texts = { [name: string]: string | Texts };
const namesOf = (part: Texts, path = ""): string[] =>
  Object.entries(part).flatMap(([name, value]) =>
    typeof value === "string"
      ? [`${path}${name} ${[...new Set(value.match(INSERTED))].sort().join(" ")}`]
      : namesOf(value, `${path}${name}.`),
  );

// Every text in a part, or in a few of them.
const textsIn = (part: string | Texts | null): string[] =>
  typeof part === "object" ? Object.values(part ?? {}).flatMap(textsIn) : [part];

test("there is a file for each language", async () => {
  const files = (await readdir(new URL(".", import.meta.url))).filter((file) =>
    file.endsWith(".json"),
  );
  assert.deepEqual(files.sort(), languages.map((language) => `${language}.json`).sort());
});

// What it takes to remain anonymous, besides the way that the reports go.
const ADVICE = {
  en: ["own phone", "wifi off", "next morning", "what you write"],
  sv: ["egen mobil", "utan wifi", "nästa morgon", "vad du skriver"],
};
const IN_SHORT = { en: "give yourself away", sv: "avslöjar dig" }; // the last one, on the start page

for (const language of languages) {
  test(`"${language}" has every text, and nothing else`, async () => {
    const texts = await read(language);
    assert.deepEqual(namesOf(texts), namesOf(await read(fallback)));
    assert.doesNotMatch(JSON.stringify(texts), /'/); // it means something else there: write ’ instead
  });

  // Only the start page says that people remain anonymous, and what it takes. One of the questions there says more.
  // The menu only names the part about it.
  test(`"${language}" says what it takes to remain anonymous`, async () => {
    const texts = await read(language);
    assert.match(texts.Safe.text, /anonym/i);
    for (const words of [...ADVICE[language].slice(0, 3), IN_SHORT[language]])
      assert.ok(texts.Safe.text.includes(words), words);
    for (const words of ADVICE[language])
      assert.ok(texts.Questions.who.answer.includes(words), words);
    assert.doesNotMatch(JSON.stringify({ ...texts, Nav: null, Safe: null }), /anonym/i);
  });
}

// There is a code in the emails too, and the source code. So the one on the sticker is always called a QR code, with
// what keeps the two words on the same line. Only its name for screen readers is without it.
const ONLY_CODE = { en: /(?<!QR\u00a0)\bcodes?\b/i, sv: /(?<!QR-\u2060)\bkod(en|er|erna)?\b/i };
test("the code on the sticker is a QR code", async () => {
  for (const language of languages) {
    const texts = await read(language);
    const { Try, Steps, Facts, Cards, Questions, Contact, Report, Manager, Settings } = texts;
    Settings.sticker.code = null;
    const parts = { Try, Steps, Facts, Cards, Questions, Contact, Report, Manager, Settings };
    for (const text of textsIn(parts)) assert.doesNotMatch(text, ONLY_CODE[language]);
  }
});

// What can show people's work that they opened the page. A link can be opened on a computer from work.
const SEEN = { en: ["wifi", "VPN", "phone", "computer"], sv: ["wifi", "VPN", "mobil", "dator"] };

// When the page shows, the workplace's wifi has already seen that the phone went there. So the page says what to do then.
// Email and chat can show who opened a link, also on their own phone. So the managers get none to send, and the page
// warns whoever got one.
const LINK = { en: "link", sv: "länk" };
test("the page says what can show that someone was there, and the sticker is the only way in", async () => {
  for (const language of languages) {
    const { Settings, Report } = await read(language);
    const before = textsIn(Report.before.text).join(" ").toLowerCase();
    for (const word of SEEN[language]) assert.ok(before.includes(word.toLowerCase()), word);
    assert.ok(before.includes(LINK[language]));
    for (const text of textsIn(Settings.sticker)) assert.ok(!text.includes(LINK[language]), text);
  }
});

// A report is something that someone has to read, also when it is sent at once. So never leave an emergency to us. And
// whoever sends it at once has to know what that can show.
const AT_ONCE = { en: /(at once|now)\b/, sv: /direkt/ };
const WRITE = {
  en: /Don’t write what only you could know/,
  sv: /Skriv inget som bara du kan veta/,
};
const GUESS = { en: /guess/, sv: /gissa/ };
test("it says what to do when it is urgent, and what sending at once can show", async () => {
  const codeOf = (file: string) => readFile(new URL(`../${file}`, import.meta.url), "utf8");
  assert.match(await codeOf("manager/settings/Sticker.tsx"), /report\.rich\("urgent"/);
  assert.match(await codeOf("widget/Report.tsx"), /<Before [^]*<Danger /);
  assert.match(await codeOf("widget/Before.tsx"), /t\.rich\("urgent"[^]*t\.rich\(`before\.text\./);
  for (const language of languages) {
    const { Fits, Questions, Privacy, Terms, Report } = await read(language);
    for (const text of [Questions.urgent.answer, Terms.what.not, Report.urgent]) {
      assert.match(text, AT_ONCE[language]);
      assert.ok(text.includes("112"));
    }
    assert.ok(Fits.no.emergency.includes("112"));
    for (const text of [Terms.you.people, Report.sent.now]) assert.match(text, AT_ONCE[language]);
    for (const text of [
      Report.when.now.text,
      Questions.who.answer,
      Privacy.report.copies,
      Privacy.report.words,
    ])
      assert.match(text, GUESS[language]);
    assert.ok(Report.when.now.text.includes("wifi"));
    assert.match(Report.before.text.traces, WRITE[language]);
  }
});

// A new wording only applies to the customers once they have said yes to it, and its day is what asks them. So nobody may
// change a word without thinking of that. `print` shows if the texts are the same as on that day.
const AGREEMENT = { day: "2027-01-01", print: "3e13e9048636" };
test("a change of the agreement takes a new day, or those who are customers are never asked", async () => {
  const texts = await Promise.all(languages.map(read));
  const agreement = JSON.stringify(texts.map(({ Terms, Gdpr }) => [Terms, Gdpr]));
  const print = createHash("sha256").update(agreement).digest("hex").slice(0, 12);
  assert.deepEqual(
    { day: termsDate, print },
    AGREEMENT,
    `The agreement has changed. Give it a new termsDate in lib/company.ts, say what is new in NewTerms.news, and write
both here. Only a spelling mistake can keep the day. The print is ${print}.`,
  );
});

// GDPR wants people to know everyone who handles data for us. The privacy page has the names that they go by, and annex
// IV those of the companies.
const HELPERS = {
  "bunny.net": "BunnyWay d.o.o.",
  Cloudflare: "Cloudflare, Inc.",
};

test("the privacy page and annex IV name everyone who handles data for us", async () => {
  for (const language of languages) {
    const { Privacy, Gdpr } = await read(language);
    const companies = JSON.stringify(Gdpr.helpers).matchAll(/<b>(.+?)<\/b>/g);
    assert.deepEqual(
      [...companies].map(([, name]) => name),
      Object.values(HELPERS),
    );
    for (const name of Object.keys(HELPERS)) assert.ok(Privacy.helpers.text.includes(name), name);
  }
});

// These are words from the law, for what the customers have to report in other systems. Only the terms and one of the
// questions name them, to say that Uhoh doesn't replace those. The report and the sticker ask if there is danger, to
// send people elsewhere.
const FROM_THE_LAW = {
  en: /danger|hazard|close call/i,
  sv: /(?<!\p{L})(far(a|an|or|orna|lig\p{L}*)|tillbud\p{L}*)(?!\p{L})/iu,
};
test("what people report is a problem, and never a danger", async () => {
  for (const language of languages) {
    const texts = await read(language);
    texts.Terms.what.law = null;
    texts.Questions.system = null;
    texts.Report.urgent = null;
    for (const text of textsIn(texts)) assert.doesNotMatch(text, FROM_THE_LAW[language]);
  }
});

// What someone reports to a public authority or a school may be a public record. The managers have to know, also
// before they delete something, and so do those who report.
const PUBLIC = { en: ["a public authority", "school"], sv: ["en myndighet", "skola"] };
test("the terms, the privacy page and what asks before deleting think of public authorities and schools", async () => {
  for (const language of languages) {
    const { Terms, Privacy, Manager, Settings } = await read(language);
    for (const text of [
      Terms.you.public,
      Privacy.report.text,
      Manager.remove.text,
      Manager.choose.text,
      Settings.leave.warning,
    ])
      for (const words of PUBLIC[language]) assert.ok(text.includes(words), text);
  }
});

// What the terms call each column in the file with all reports. The EU's Data Act wants all of it there.
const COLUMNS = {
  "columns.date": { en: "the days", sv: "dagarna" },
  "columns.danger": { en: "the problems", sv: "problemen" },
  "columns.place": { en: "the places", sv: "platserna" },
  "columns.risk": { en: "what could happen", sv: "vad som kan hända" },
  "details.status": { en: "what has been fixed", sv: "vad som är åtgärdat" },
  "columns.comments": { en: "all comments", sv: "alla kommentarer" },
  "note.title": { en: "the public notes", sv: "även de offentliga" },
};

test("the terms name everything in the file with all reports", async () => {
  const code = await readFile(
    new URL("../manager/settings/SaveReports.tsx", import.meta.url),
    "utf8",
  );
  const columns = [...code.matchAll(/^ {4}\[manager\("([\w.]+)"\)\]:/gm)].map(([, name]) => name);
  assert.deepEqual(columns, Object.keys(COLUMNS));
  for (const language of languages) {
    const { file } = (await read(language)).Terms.data;
    for (const words of Object.values(COLUMNS))
      assert.ok(file.includes(words[language]), `${language}: ${words[language]}`);
  }
});
