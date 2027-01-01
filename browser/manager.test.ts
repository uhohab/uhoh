import type { Page } from "@playwright/test";
import { DEMO_ID } from "../lib/sticker.ts";
import { expect, test } from "./fixtures.ts";
import { barriersOn, keepKey, press, remove, settingsOf, t, words, write } from "./helpers.ts";

test("a manager works with a report until it is deleted", async ({ page }) => {
  const main = page.getByRole("main");
  const rows = main.getByRole("listitem").getByRole("button");
  const row = rows.filter({ hasText: t("Examples.cable.danger") });
  const report = main.getByRole("article");
  const showTab = (name: "open" | "fixed") =>
    main.getByRole("button", { name: new RegExp(`^${t(`Manager.tabs.${name}`)} \\d+$`) }).click();
  await page.goto("/en/manager/demo");

  await main.getByRole("searchbox").fill("cable");
  await expect(rows).toHaveCount(1);
  await row.click();
  await expect(report.getByRole("heading", { level: 2 })).toHaveText(t("Examples.cable.danger"));

  const comment = report.getByRole("listitem").filter({ hasText: "It comes on Monday" });
  await write(report, "Manager.comments.label", "It comes on Monday");
  await press(report, "Manager.comments.button");
  await expect(comment).toBeVisible();
  await page.reload();
  await expect(comment).toBeVisible();
  expect(await barriersOn(page)).toEqual([]);

  await press(report, "Manager.fix.button");
  await write(report, "Manager.note.title", "The cable is new");
  await press(report, "Manager.fix.button");
  await expect(main.getByRole("status")).toHaveText(t("Manager.fix.done"));

  await expect(main).toContainText(t("Manager.below.open"));
  await showTab("fixed");
  await expect(main).toContainText(t("Manager.below.fixed"));
  await row.click();
  await expect(report).toContainText("The cable is new");
  await press(report, "Manager.reopen.button");
  await expect(main.getByRole("status")).toHaveText(t("Manager.reopen.done"));

  await showTab("open");
  await row.click();
  await press(report, "Manager.remove.button");
  await press(report, "Manager.remove.confirm");
  await expect(main.getByRole("status")).toHaveText(t("Manager.remove.done"));
  await expect(row).toHaveCount(0);
  await expect(main).toContainText(t("Report.fixed.deleted", { count: 1 }));
});

test("what a manager is writing stays, whatever happens to the list", async ({
  page,
  isMobile,
}) => {
  const elsewhere = await page.context().newPage();
  for (const each of [page, elsewhere]) await each.goto("/en/manager/demo");
  const reportOn = (each: Page) => each.getByRole("article");
  const row = (each: Page) => each.getByRole("button", { name: t("Examples.cable.danger") });
  if (isMobile) await row(page).click(); // on a large screen it shows from the start, and nobody has picked it
  await write(reportOn(page), "Manager.comments.label", "It comes on Monday");

  await row(elsewhere).click();
  await press(reportOn(elsewhere), "Manager.fix.button");
  await press(reportOn(elsewhere), "Manager.fix.button");
  await expect(reportOn(page)).toContainText(t("Manager.status.fixed"));
  if (!isMobile) await page.getByRole("searchbox").fill("nothing like this");
  await press(reportOn(page), "Manager.comments.button");
  await expect(reportOn(page).getByRole("listitem").last()).toContainText("It comes on Monday");
});

// Such as junk from someone who has got hold of the sticker.
test("a manager deletes many reports at once", async ({ page }) => {
  const main = page.getByRole("main");
  const rows = main.getByRole("listitem").getByRole("button", { pressed: false });
  const chosen = main.getByRole("listitem").getByRole("button", { pressed: true });
  const search = main.getByRole("searchbox");
  const news = main.getByRole("status").filter({ hasText: /./ });
  await page.goto("/en/manager/demo");
  await press(main, "Manager.choose.start");
  await expect(main.getByRole("button", { name: t("Manager.cancel") })).toBeFocused();
  await expect(news).toHaveText(t("Manager.choose.count", { count: 0 }));
  await expect(main.getByRole("button", { name: t("Manager.choose.button") })).toBeDisabled();

  // What they have chosen stays when they search, and those they want to keep can be taken out.
  const all = await rows.count();
  await press(main, "Manager.choose.all");
  await expect(chosen).toHaveCount(all);
  await search.fill("cable");
  await expect(chosen).toHaveCount(1);
  await expect(news).toContainText(t("Manager.choose.hidden", { count: all - 1 }));
  await chosen.click();
  await expect(rows).toHaveCount(1);
  expect(await barriersOn(page)).toEqual([]);
  await search.fill("");
  await expect(chosen).toHaveCount(all - 1);

  await press(main, "Manager.choose.button");
  await press(main, "Manager.cancel");
  await expect(main.getByRole("button", { name: t("Manager.cancel") })).toBeFocused();
  await expect(chosen).toHaveCount(all - 1);
  await press(main, "Manager.choose.button");
  expect(await barriersOn(page)).toEqual([]);
  await main.getByRole("button", { name: t("Manager.choose.confirm", { count: all - 1 }) }).click();
  await expect(news).toHaveText(t("Manager.choose.done", { count: all - 1 }));
  await expect(
    main.getByRole("listitem").filter({ hasText: t("Examples.cable.danger") }),
  ).toBeVisible();
  await expect(main).toContainText(t("Report.fixed.deleted", { count: all - 1 }));
  await expect(main.getByRole("button", { name: t("Manager.choose.start") })).toBeHidden(); // only one is left
});

test("choosing many goes on when another manager deletes one of them", async ({ page }) => {
  const elsewhere = await page.context().newPage();
  for (const each of [page, elsewhere]) {
    await each.goto("/en/manager/demo");
    const tab = new RegExp(`^${t("Manager.tabs.fixed")} \\d+$`);
    await each.getByRole("button", { name: tab }).click();
    await press(each.getByRole("main"), "Manager.choose.start");
  }
  const main = page.getByRole("main");
  const other = elsewhere.getByRole("main");
  await press(main, "Manager.choose.all");
  await expect(main).toContainText(t("Manager.choose.count", { count: 2 }));

  await other.getByRole("listitem").getByRole("button").first().click();
  await press(other, "Manager.choose.button");
  await other.getByRole("button", { name: t("Manager.choose.confirm", { count: 1 }) }).click();
  await expect(main).toContainText(t("Manager.choose.count", { count: 1 }));
  await press(main, "Manager.cancel");
  await expect(main.getByRole("listitem").getByRole("button", { pressed: true })).toHaveCount(0);
});

test("a manager changes who can get in, and the key", async ({ page, chooseInMenu }) => {
  const settings = settingsOf(page);
  await page.goto("/en/manager/demo");
  await chooseInMenu(page, "Account.settings");

  const managers = settings("managers");
  const link = managers.part.getByRole("textbox", { name: t("Settings.invite.label") });
  await expect(managers.rows).toHaveCount(3);
  expect(await barriersOn(page)).toEqual([]);
  await press(managers.part, "Settings.invite.button");
  await expect(link).toHaveValue(/\/manager\/demo#./);
  await expect(managers.rows).toHaveCount(4);
  await remove(managers.rows.last());
  await expect(managers.rows).toHaveCount(3);
  await expect(link).toBeHidden();
  await expect(page.getByText(`Demo ID ${DEMO_ID}`).first()).toBeVisible(); // or someone could hang it up
  await remove(managers.rows.filter({ hasText: "alex@example.com" }));
  await expect(managers.rows).toHaveCount(2);
  await expect(managers.part).not.toContainText("alex@example.com");

  const passkeys = settings("passkeys");
  await press(passkeys.part, "Settings.passkeys.button");
  await expect(passkeys.rows).toHaveCount(3);
  await remove(passkeys.rows.last());
  await expect(passkeys.rows).toHaveCount(2);

  const logins = settings("logins");
  await expect(logins.rows).toHaveCount(2);
  await press(logins.part, "Settings.logins.button");
  await expect(logins.rows).toHaveCount(1);
  await expect(logins.rows).toContainText(t("Settings.logins.this"));

  // With the words of the old key, the reports can still be read afterwards.
  await press(settings("key").part, "Settings.key.button");
  await write(page, "Settings.key.current.label", words);
  await press(page, "Settings.key.current.button");
  await keepKey(page);
  await press(page, "Manager.back");
  await expect(page.getByRole("button", { name: t("Examples.cable.danger") })).toBeVisible();
});
