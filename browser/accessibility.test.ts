// Goes through every page and most steps by the rules of WCAG 2.2, level AA. The page about accessibility says that we do.
import type { Locator, Page } from "@playwright/test";
import { globSync } from "node:fs";
import { languages } from "../lib/languages.ts";
import { stops } from "../lib/risks.ts";
import { expect, test } from "./fixtures.ts";
import {
  barriersOn,
  cutOffOn,
  press,
  screensOf,
  settingsOf,
  start,
  t,
  words,
  write,
  choose,
} from "./helpers.ts";

// As much space as someone may need between the letters, words, lines and paragraphs: rule 1.4.12.
const SPACE = `
  * { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }
  p { margin-bottom: 2em !important; }
`;

// The other tests look at the pages as they are. Here they are as narrow as when someone makes everything four times as
// large, which is rule 1.4.10, or have more space in the text.
const ways = {
  "on a narrow screen": async (page: Page) =>
    await page.setViewportSize({ width: 320, height: 640 }),
  "with more space in the text": async (page: Page) =>
    await page.route("**/*.css", async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()) + SPACE });
    }),
};

const lookAt = async (page: Page, name: string) => {
  expect(await barriersOn(page), name).toEqual([]);
  expect(await cutOffOn(page), name).toEqual([]);
};

for (const [way, prepare] of Object.entries(ways)) {
  test(`every page can be read ${way}`, async ({ page }) => {
    await prepare(page);
    const pages = languages.flatMap((language) => [`${language}.html`, `${language}/**/*.html`]);
    for (const file of globSync(pages, { cwd: "out" })) {
      await page.goto(`/${file.replace(".html", "")}`);
      await lookAt(page, file);
    }
  });

  test(`everyone can report ${way}`, async ({ page }) => {
    const on = screensOf(page);
    await prepare(page);
    await page.goto("/en/report");
    await start(page);
    await lookAt(page, "danger");
    const field = await on("danger").getByRole("textbox").boundingBox();
    const left = await on("danger").getByText("140", { exact: true }).boundingBox();
    expect(left!.y).toBeGreaterThan(field!.y + field!.height); // or the number could cover some of the words
    await write(on("danger"), "Report.danger.ask", "Everyone props the door open");
    await press(on("danger"), "Report.danger.button");
    await lookAt(page, "risk");
    for (const answer of stops) {
      await choose(on("risk"), `Risk.answers.${answer}`);
      await expect(on("stop")).toBeVisible();
      await lookAt(page, answer);
      await press(page.getByRole("main"), "Report.back");
    }
    await choose(on("risk"), "Risk.answers.low");
    await lookAt(page, "place");
    await write(on("place"), "Report.place.ask", "The storage room");
    await press(on("place"), "Report.place.button");
    await lookAt(page, "when");
    await choose(on("when"), "Report.when.now.label");
    await lookAt(page, "check");
    await press(on("check"), "Report.check.button");
    await expect(on("sent")).toBeVisible();
    await lookAt(page, "sent");

    await page.goto("/en");
    await page.getByRole("button", { name: t("Write.button", { name: "Vanja" }) }).click();
    await lookAt(page, "write");
  });

  test(`a manager can do everything ${way}`, async ({ page }) => {
    const main = page.getByRole("main");
    const firstReport = main.getByRole("listitem").getByRole("button").first();
    await prepare(page);
    await page.goto("/en/manager/demo");
    await main.getByRole("searchbox").fill("nothing like this");
    await lookAt(page, "no reports");
    await main.getByRole("searchbox").fill("");
    await firstReport.click();
    await lookAt(page, "report");
    await press(main, "Manager.fix.button");
    await lookAt(page, "note");
    await press(main, "Manager.cancel");
    await press(main, "Manager.remove.button");
    await lookAt(page, "delete");
    await page.goto("/en/manager/demo?tab=fixed");
    await firstReport.click();
    await lookAt(page, "fixed");

    // All that can be open in the settings at once.
    await page.goto("/en/manager/demo?view=settings");
    const settings = settingsOf(page);
    await press(settings("managers").part, "Settings.invite.button");
    for (const name of ["managers", "passkeys"])
      await settings(name).rows.last().getByRole("button").click();
    await press(settings("customer").part, "Settings.customer.button");
    await press(settings("leave").part, "Settings.leave.button");
    await lookAt(page, "settings");

    await press(settings("key").part, "Settings.key.button");
    await press(page, "Settings.key.lost.button");
    await lookAt(page, "lost key");
    await press(page, "Manager.cancel");
    await write(page, "Settings.key.current.label", "the wrong words");
    await press(page, "Settings.key.current.button");
    await expect(main.getByRole("alert")).toBeVisible();
    await lookAt(page, "wrong key");
    await write(page, "Settings.key.current.label", words);
    await press(page, "Settings.key.current.button");
    await expect(page.getByRole("heading", { name: t("Account.newKey.title") })).toBeFocused();
    await lookAt(page, "new key");
    await press(page, "Account.newKey.button");
    await page.getByRole("textbox").fill("wrong");
    await press(page, "Account.paper.button");
    await expect(main.getByRole("alert")).toBeVisible();
    await lookAt(page, "another paper");
  });
}

// What has the focus when someone goes there with Tab has to be in view, with a ring or a frame around it that shows.
test("the keyboard reaches everything, and it shows where it is", async ({ page, browserName }) => {
  if (browserName === "webkit") return; // Safari only goes to links with Tab if people have asked for it
  await page.emulateMedia({ reducedMotion: "reduce" }); // or it could still be on its way into view
  for (const path of ["/en", "/en/report", "/en/signup", "/en/manager/demo"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeAttached();
    let reached: string[] = [];
    for (;;) {
      await page.keyboard.press("Tab");
      const at = await page.evaluate(async () => {
        await new Promise(requestAnimationFrame); // Firefox scrolls a moment later
        await new Promise(requestAnimationFrame);
        const element = document.activeElement as HTMLElement | null;
        if (!element || element === document.body) return null;
        element.dataset.tabbed ??= String(Math.random());
        const { left, top, bottom, width } = element.getBoundingClientRect();
        // The middle of what is inside the window, as Firefox doesn't scroll if a little of it shows.
        const middle = (Math.max(top, 0) + Math.min(bottom, innerHeight)) / 2;
        const there = document.elementFromPoint(left + width / 2, middle);
        const ring = element.closest("li:has(h3 a)")?.querySelector("h3 a") ?? element;
        const styles = [getComputedStyle(ring), getComputedStyle(ring, "::after")];
        return {
          id: element.dataset.tabbed,
          html: element.outerHTML.slice(0, 200),
          isInView: Boolean(there && (element.contains(there) || there.contains(element))),
          hasRing: styles.some(
            ({ outlineStyle, outlineWidth }) =>
              outlineStyle !== "none" && parseFloat(outlineWidth) > 1,
          ),
        };
      });
      if (!at || reached.includes(at.id)) break;
      reached = [...reached, at.id];
      expect([at.isInView, at.hasRing], `${path}: ${at.html}`).toEqual([true, true]);
    }
    expect(reached.length, path).toBeGreaterThan(3);
  }
});

test("those who can't see the page hear what happens on it", async ({ page, chooseInMenu }) => {
  const main = page.getByRole("main");
  await page.goto("/en/manager/demo");
  await expect(page).toHaveTitle(`Uhoh: ${t("Manager.name")}`);
  const news = main.locator("[aria-live]");
  await expect(news).toBeEmpty();
  await main.getByRole("searchbox").fill("nothing like this");
  await expect(news).toHaveText(t("Manager.empty.filtered"));

  // The focus goes along when one page takes the place of another.
  await chooseInMenu(page, "Account.settings");
  await expect(page).toHaveTitle(`Uhoh: ${t("Settings.title")}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await press(page, "Manager.back");
  await expect(page).toHaveTitle(`Uhoh: ${t("Manager.name")}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
});

// Windows can take over the colors, and then backgrounds and shadows go.
test("what is chosen shows without our colors", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  const frameOf = (element: Locator) =>
    element.evaluate((one) => getComputedStyle(one).outlineStyle);
  await page.goto("/en/manager/demo");
  const tabs = page.getByRole("main").getByRole("button", { name: /^(Open|Fixed) \d/ });
  await expect(tabs).toHaveCount(2);
  if (!(await page.evaluate(() => matchMedia("(forced-colors: active)").matches))) return;
  expect(await frameOf(tabs.first())).toBe("solid");
  expect(await frameOf(tabs.last())).toBe("none");
});
