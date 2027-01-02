import type { Page } from "@playwright/test";
import { keysFromPhrase } from "../lib/phrase.ts";
import { expect, test } from "./fixtures.ts";
import { fillIn, press, screensOf, start, t, words } from "./helpers.ts";

const { publicKey } = await keysFromPhrase(words);
const sticker = `7K4M-92XG.${publicKey}.${"A".repeat(43)}`; // nobody's, but it looks right

// Writes down everything that changes place or size from the moment it shows, one picture at a time. What comes later
// may show up below the rest, but never push it.
declare const window: { moved?: string[] };
const watch = (page: Page) =>
  page.addInitScript(() => {
    const places = new Map<Element, string>();
    const look = () => {
      window.moved = [...(window.moved ?? []), ...findMoved()];
      return requestAnimationFrame(look);
    };
    const findMoved = () =>
      [...document.querySelectorAll("h1, h2, h3, p, a, label, button, textarea")]
        .filter((element) => element.checkVisibility({ visibilityProperty: true }))
        .filter((element) => {
          const { x, y, width, height } = element.getBoundingClientRect();
          const place = [x, y, width, height].map(Math.round).join();
          const before = places.get(element) ?? place;
          return places.set(element, place) && before !== place;
        })
        .map(({ outerHTML }) => outerHTML.slice(0, 120));
    return look();
  });

// Long enough for what glides in, and for what comes late.
async function expectStill(page: Page) {
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => window.moved)).toEqual([]);
}

for (const address of ["", "/report", "/signup", "/terms", "/manager/demo?view=settings"])
  test(`nothing moves when /sv${address} opens, even if the fonts are late`, async ({ page }) => {
    const fonts = Promise.withResolvers<void>();
    await page.route("**/*.woff2", async (route) => {
      await fonts.promise;
      await route.continue();
    });
    await watch(page);
    await page.goto(`/sv${address}`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForTimeout(500); // longer than any browser waits for a font before it shows another
    await fonts.resolve();
    await expectStill(page);
  });

// As where the connection is bad. It doesn't show at once, and waits for those who want nothing to move too.
test("the report says so if our code never gets there", async ({ browser }) => {
  const person = await browser.newContext({ javaScriptEnabled: false, reducedMotion: "reduce" });
  const page = await person.newPage();
  const message = page.getByText(t("Report.late.text"));
  await page.goto("/en/report");
  await expect(message).toBeHidden();
  await expect(message).toBeVisible({ timeout: 10_000 });
  await person.close();
});

test("the report stays where it is when the server has answered", async ({ page }) => {
  const answer = Promise.withResolvers<void>();
  await page.route("**/api/notes", async (route) => {
    await answer.promise;
    await route.fulfill({
      json: { notes: [], next: null, counts: { open: 2, fixed: 1, deleted: 3 } },
    });
  });
  await watch(page);
  await page.goto(`/en/report#${sticker}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await answer.resolve();
  const counts = page.locator("section", { hasText: t("Report.counts.title") });
  for (const [kind, count, share] of [
    ["open", 2, 2 / 3],
    ["fixed", 1, 1 / 3],
    ["deleted", 3, 1],
  ] as const) {
    const row = counts.locator("dl > div", { hasText: t(`Report.counts.${kind}`) });
    await expect(row.locator("dt")).toHaveText(t(`Report.counts.${kind}`));
    await expect(row.getByRole("definition")).toHaveText(`${count}`);
    await expect(row.locator("[data-empty]")).toHaveCSS("--share", `${share}`);
  }
  await expectStill(page);
});

// On bad wifi a browser can wait for minutes before it says that there is no answer.
test("nobody has to wait for long when a report gets no answer", async ({ page }) => {
  await page.addInitScript(() => {
    const { timeout } = AbortSignal;
    AbortSignal.timeout = (time) => timeout.call(AbortSignal, time / 30); // a second
  });
  await page.route("**/api/notes", (route) =>
    route.fulfill({ json: { notes: [], counts: { open: 0, fixed: 0, deleted: 0 } } }),
  );
  await page.route("**/api/report", () => {});
  const on = screensOf(page);
  await page.goto(`/en/report#${sticker}`);
  await start(page);
  await fillIn(page, { danger: "The bucket is almost full", place: "The office", risk: "low" });
  await press(on("check"), "Report.check.button");
  await expect(on("sending")).toBeVisible();
  await expect(on("failed.unsure")).toBeVisible();
});
