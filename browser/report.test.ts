import { stickerSite } from "../lib/company.ts";
import { stops } from "../lib/risks.ts";
import { DEMO_ID } from "../lib/sticker.ts";
import pkg from "../package.json" with { type: "json" };
import { expect, test } from "./fixtures.ts";
import { barriersOn, fillIn, press, screensOf, start, t, write, choose } from "./helpers.ts";

test("a report that is sent the morning after gets that day, or it would show when it was sent", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2027-01-10T20:00:00Z") });
  const on = screensOf(page);
  await page.goto("/en/report");
  await start(page);
  await fillIn(page, { danger: "The lamp flickers", place: "The stairs", risk: "low" });
  await expect(on("check")).toContainText("2027-01-10");
  await page.clock.fastForward("12:00:00");
  await press(on("check"), "Report.check.button");
  await expect(on("sent")).toBeVisible();
  const saved = await page.evaluate(() => Object.values(localStorage).join());
  expect(/The lamp flickers[^}]*2027-01-11/.test(saved)).toBe(true);
});

test("a report can be changed on the way, and shows all that will be sent", async ({ page }) => {
  const on = screensOf(page);
  const back = () => press(page, "Report.back");
  const bar = page.getByRole("progressbar");
  await page.goto("/en/report");
  for (const notice of ["urgent", "before.text.sensitive", "before.text.traces"] as const)
    await expect(on("before")).toContainText(t.markup(`Report.${notice}`, { b: (words) => words }));
  const next = on("before").getByRole("button", { name: t("Report.before.button") });
  await expect(next).toBeDisabled(); // nobody has said that they read it
  await expect(bar).toBeHidden(); // it would be empty
  await start(page);
  await expect(on("danger").getByRole("button")).toBeDisabled(); // nothing is written yet
  await expect(on("danger").getByText("140", { exact: true })).toBeVisible(); // how much they can write
  await write(on("danger"), "Report.danger.ask", "The door");
  await expect(on("danger").getByText("132", { exact: true })).toBeVisible();
  for (const field of await page.locator("textarea, input[type=text]").all()) {
    await expect(field).toHaveAttribute("autocomplete", "off"); // or the phone could remember what they wrote
    await expect(field).toHaveAttribute("spellcheck", "false"); // or the browser could send it to who made it
  }
  await expect(page.getByText(`v${pkg.version}`, { exact: true })).toBeVisible();
  await fillIn(page, {
    danger: "Everyone props the door open",
    place: "The storage room",
    risk: "low",
  });
  await expect(bar).toHaveAttribute("aria-valuenow", "5");

  // Back to the start. All the answers are still there, and one of them changes.
  await back();
  await expect(on("when").getByRole("button", { pressed: true })).toContainText(
    t("Report.when.morning.label"),
  );
  await back();
  await expect(on("place").getByRole("textbox")).toHaveValue("The storage room");
  await back();
  await expect(on("risk").getByRole("button", { pressed: true })).toContainText(
    t("Risk.answers.low"),
  );
  await back();
  await expect(on("danger").getByRole("textbox")).toHaveValue("Everyone props the door open");
  await back();
  await expect(on("before").getByRole("checkbox")).toBeChecked();
  await expect(bar).toBeHidden();
  await press(on("before"), "Report.before.button");
  await press(on("danger"), "Report.danger.button");
  await choose(on("risk"), "Risk.answers.medium");
  await write(on("place"), "Report.place.ask", "The garage");
  await press(on("place"), "Report.place.button");
  await choose(on("when"), "Report.when.now.label");

  await expect(on("check").getByRole("definition")).toHaveText([
    `ID ${DEMO_ID}`,
    "Everyone props the door open",
    t("Risk.answers.medium"),
    "The garage",
    t("Report.when.now.short"),
    /^\d{4}-\d\d-\d\d$/,
    t("Report.check.none"), // the name
  ]);
  const notTranslated = on("check").locator('[translate="no"]'); // or a browser could send it to Google
  await expect(notTranslated).toHaveText(["Everyone props the door open", "The garage"]);
  expect(await barriersOn(page)).toEqual([]);
  await press(on("check"), "Report.check.button");
  await expect(on("sent")).toContainText(t("Report.sent.now"));

  // The next one starts from nothing, and the manager's demo has got this one.
  await press(on("sent"), "Report.sent.button");
  await expect(on("before").getByRole("checkbox")).not.toBeChecked();
  await start(page);
  await expect(on("danger").getByRole("textbox")).toHaveValue("");
  const hint = page.getByText(t.markup("Report.demo.hint", { manager: (words) => words }));
  await hint.getByRole("link").click();
  await expect(
    page.getByRole("button", { name: "Everyone props the door open The garage" }),
  ).toBeVisible();
});

// Someone may have typed only the first part, or an app has cut it off. A demo there would look like the real thing.
test("the sticker's link is no demo without its end, unless it is the demo's own", async ({
  page,
  server,
}) => {
  await page.route(`${stickerSite}/**`, async (route) => {
    const url = route.request().url().replace(stickerSite, server.site);
    await route.fulfill({ response: await route.fetch({ url }) });
  });
  const demo = page.getByText(t.markup("Report.demo.hint", { manager: (words) => words }));
  await page.goto(`${stickerSite}/en/report`);
  const broken = page.getByRole("alert").filter({ hasText: t("Report.broken.text") });
  await expect(broken).toBeVisible();
  await expect(demo).toBeHidden();
  await page.goto(`${stickerSite}/en/report#${DEMO_ID}.B${"A".repeat(86)}.${"A".repeat(43)}`);
  await expect(demo).toBeVisible();
  await page.unrouteAll({ behavior: "wait" }); // or the test could end while a file is on its way
});

// The second tap lands on the next screen. There it would choose to send the report at once, which can give people away.
test("a double tap never answers the next question too", async ({ page }) => {
  const on = screensOf(page);
  await page.goto("/en/report");
  await start(page);
  await write(on("danger"), "Report.danger.ask", "The bucket is almost full");
  await press(on("danger"), "Report.danger.button");
  await choose(on("risk"), "Risk.answers.low");
  await write(on("place"), "Report.place.ask", "The office");
  await on("place").getByRole("button").dblclick();
  await expect(on("when")).toBeVisible();
  await page.waitForTimeout(1_000); // it would have gone on by now
  await expect(on("when").getByRole("button", { pressed: false })).toHaveCount(2);
  await expect(on("when")).toBeVisible();
});

test("the phone rings until someone stops it, and the card is as high as what it shows", async ({
  page,
}) => {
  const on = screensOf(page);
  const phone = on("before").getByRole("button", { name: t("Report.before.still") });
  const ringing = () => phone.locator("img").evaluate((image) => image.getAnimations().length);
  const card = page.getByRole("group", { name: t("Report.name") }).locator("> div");
  const height = () => card.evaluate((element: HTMLElement) => element.offsetHeight);
  await page.goto("/en/report");
  expect(await ringing()).toBe(1);
  await phone.click();
  expect(await ringing()).toBe(0);

  const first = await height();
  await start(page);
  await expect(on("danger")).toBeVisible();
  expect(first).toBeGreaterThan(await height());
});

// On a small phone, the first screen and what has been fixed are longer than the window. The questions are shorter.
test("the next question shows, however far down the button was", async ({ page }) => {
  const on = screensOf(page);
  await page.setViewportSize({ width: 375, height: 480 });
  await page.goto("/en/report");
  await on("before").getByRole("checkbox").check();
  const next = on("before").getByRole("button", { name: t("Report.before.button") });
  await next.evaluate((button) => button.scrollIntoView({ block: "start" }));
  await next.click();
  await expect(on("danger").getByRole("heading")).toBeInViewport({ ratio: 1 });
});

test("nobody gets to the questions without ticking that they have read", async ({ page }) => {
  const on = screensOf(page);
  const box = on("before").getByRole("checkbox");
  const next = on("before").getByRole("button", { name: t("Report.before.button") });
  const isStopped = async () => {
    await expect(box).not.toBeChecked();
    await expect(next).toBeDisabled();
    await expect(on("danger")).toBeHidden();
  };
  await page.goto("/en/report");
  await isStopped();
  await box.press("Enter");
  await next.click({ force: true });
  // Not even with the buttons on the screens that don't show yet, as someone who knows how the page is made could.
  await page
    .locator("[data-current=false] button")
    .evaluateAll((buttons: HTMLElement[]) => buttons.forEach((button) => button.click()));
  await page.waitForTimeout(400); // longer than the pause after an answer
  await isStopped();
  await start(page);
  await expect(on("danger")).toBeVisible();
  await press(page, "Report.back");
  await box.uncheck(); // whoever goes back can change their mind
  await isStopped();
  await box.check();
  await page.reload();
  await isStopped();
});

test("what isn't for Uhoh can't be sent, and the page says where to turn", async ({ page }) => {
  const on = screensOf(page);
  await page.goto("/en/report");
  await start(page);
  await write(on("danger"), "Report.danger.ask", "The scaffolding is coming down");
  await press(on("danger"), "Report.danger.button");
  for (const answer of stops) {
    await choose(on("risk"), `Risk.answers.${answer}`);
    const stop = on("stop");
    await expect(stop).toBeFocused();
    await expect(stop).toContainText("112");
    await expect(stop.getByRole("link")).toHaveAttribute("href", /^https:\/\/www\.av\.se\//);
    await expect(stop.getByRole("button")).toHaveCount(0);
    await expect(on("place")).toBeHidden();
    await expect(on("check")).toBeHidden();
    expect(await barriersOn(page)).toEqual([]);
    await press(page.getByRole("main"), "Report.back"); // for whoever tapped wrong
  }
  await choose(on("risk"), "Risk.answers.low");
  await expect(on("place")).toBeVisible();
});
