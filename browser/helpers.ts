// What people do on our pages, and what the tests look for there.
import { expect, type Locator, type Page } from "@playwright/test";
import type Axe from "axe-core";
import { readFileSync } from "node:fs";
import { encode } from "uqr";
import { createTranslator } from "use-intl/core";
import { keysFromPhrase } from "../lib/phrase.ts";
import type { Risk } from "../lib/risks.ts";
import { contextOf, open } from "../lib/seal.ts";
import { stickerLink } from "../lib/sticker.ts";
import type { Keyring } from "../manager/key/keys.ts";
import messages from "../messages/en.json" with { type: "json" };

export const t = createTranslator({ locale: "en", messages });

// The words of the key that the demo starts with: see manager/demo/data.ts.
export const words =
  "gadget multiply romance topple awful buddy dismiss power market globe cross gesture";

// `where` is a page, or a part of it. `label` is the name in messages/ of what it says there, so the tests still find
// it when someone changes the words.
type Where = Page | Locator;
export type Label = Parameters<typeof t>[0];
export const press = async (where: Where, label: Label) =>
  where.getByRole("button", { name: t(label), exact: true }).click();
export const write = async (where: Where, label: Label, text: string) =>
  where.getByRole("textbox", { name: t(label), exact: true }).fill(text);

// A new key has to be on paper before it is used, and a word from there shows that it is. Gives the words.
export async function keepKey(page: Page) {
  const key = page.locator('ol[translate="no"]').getByRole("listitem"); // other words would open nothing
  await expect(key).toHaveCount(12);
  const words = await key.allTextContents();
  await press(page, "Account.newKey.button");
  const [number] = (await page.locator("label").innerText()).match(/\d+/)!;
  await page.getByRole("textbox").fill(words[Number(number) - 1]);
  await press(page, "Account.paper.button");
  return words.join(" ");
}

// What they have copied. It takes a page to paste it in, as most browsers don't let a test read it.
export async function paste(page: Page) {
  const notes = await page.context().newPage();
  await notes.setContent("<textarea></textarea>");
  await notes.getByRole("textbox").press("ControlOrMeta+V");
  const text = await notes.getByRole("textbox").inputValue();
  await notes.close();
  return text;
}

// What a phone finds when it scans the sticker in a manager's settings. The page has the link nowhere else than in the QR
// code. So this makes it in the same way, from the `words` of the key and what the server has saved, and sees that it is
// the one in the code.
export async function scan(page: Page, words: string) {
  const code = page.getByRole("img", { name: t("Settings.sticker.code") }).locator("path");
  await expect(code).toBeVisible(); // not until then has the server saved the key
  const account = await (await page.request.get("/api/manager/account")).json();
  const { organization, sealedKeyring } = account;
  const keys = await keysFromPhrase(words);
  const { noteSecret } = await open<Keyring>(keys, sealedKeyring, contextOf.keyring(organization));
  const link = stickerLink(new URL(page.url()).origin, { ...account, noteSecret });
  const { data } = encode(link, { ecc: "M", border: 0 });
  const dark = data.flatMap((row, y) => row.flatMap((isDark, x) => (isDark ? `${x} ${y}` : [])));
  expect((await code.getAttribute("d"))!.match(/(?<=M)\d+ \d+/g)).toEqual(dark);
  return link;
}

// The screens of the widget. All of them are in the page, and one shows at a time.
export const screensOf = (page: Page) => (name: string) =>
  page.getByRole("group", { name: t(`Report.${name}.title` as Label) });

// One of the answers to choose from. The button also says more, so the label is only a part of its name.
export const choose = async (where: Where, label: Label) =>
  where.getByRole("button", { name: t(label) }).click();

// What comes before the first question.
export async function start(page: Page) {
  const before = screensOf(page)("before");
  await before.getByRole("checkbox", { name: t("Report.before.read") }).check();
  await press(before, "Report.before.button");
}

// All the questions there, up to the last look before the report is sent.
type Answers = { danger: string; place: string; risk: Risk; when?: "now" | "morning" };
export async function fillIn(page: Page, { danger, place, risk, when = "morning" }: Answers) {
  const on = screensOf(page);
  await write(on("danger"), "Report.danger.ask", danger);
  await press(on("danger"), "Report.danger.button");
  await choose(on("risk"), `Risk.answers.${risk}`);
  await write(on("place"), "Report.place.ask", place);
  await press(on("place"), "Report.place.button");
  await choose(on("when"), `Report.when.${when}.label`);
  await expect(on("check")).toBeVisible();
}

// The parts of the settings, such as "managers", and the rows in the list of each.
export const settingsOf = (page: Page) => (name: string) => {
  const title = page.getByRole("heading", {
    name: t(`Settings.${name}.title` as Label),
    exact: true,
  });
  const part = page.locator("section").filter({ has: title });
  return { part, rows: part.getByRole("listitem") };
};

// The button in a row only asks. Then there is another one, which does it.
export async function remove(row: Locator) {
  await row.getByRole("button").click();
  await press(row, "Settings.managers.remove");
}

// What stands in the way of people who can't see well, or don't use a mouse, by the rules of WCAG 2.2, level AA. It
// finds what a machine can find, which isn't everything.
const axe = readFileSync("node_modules/axe-core/axe.min.js", "utf8");
// What that adds to the page.
declare const window: { axe: typeof Axe };
export async function barriersOn(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" }); // or the colors could still be fading in
  await page.evaluate(axe);
  const { violations } = await page.evaluate(() =>
    window.axe.run({
      runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
      rules: { "target-size": { enabled: true } }, // off unless someone asks for it
    }),
  );
  return violations.map(({ help, nodes }) => `${help}: ${nodes.map(({ html }) => html).join(" ")}`);
}

// The texts that don't fit where they are, so that a part of them can't be read. Those that only screen readers get
// don't count, such as the word inside the ring that shows while something loads.
export const cutOffOn = (page: Page) =>
  page.evaluate(() => {
    const { clientWidth } = document.documentElement;
    const isCutOff = (element: Element) => {
      const { left, right, width } = element.getBoundingClientRect();
      const isTooWide =
        getComputedStyle(element).display !== "inline" &&
        element.scrollWidth > element.clientWidth + 1;
      return width > 1 && (isTooWide || left < -1 || right > clientWidth + 1);
    };
    return [...document.querySelectorAll("body *")]
      .filter((element) => element.checkVisibility({ visibilityProperty: true }))
      .filter((element) => !element.closest(".sr-only, .spin, svg, [aria-hidden=true]"))
      .filter(({ childNodes }) =>
        [...childNodes].some((node) => node.nodeType === 3 && (node as Text).data.trim()),
      )
      .filter(isCutOff)
      .map(({ outerHTML }) => outerHTML.slice(0, 200));
  });
