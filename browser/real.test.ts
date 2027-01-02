import type { Page, Route } from "@playwright/test";
import { expect, type PerWorker, test } from "./fixtures.ts";
import {
  barriersOn,
  fillIn,
  keepKey,
  paste,
  press,
  remove,
  scan,
  screensOf,
  settingsOf,
  start,
  t,
  write,
} from "./helpers.ts";

// The steps that are the same for everyone who becomes a manager.
async function join(page: Page, server: PerWorker["server"], email: string) {
  await write(page, "Account.code.label", await server.codeFor(email));
  expect(await barriersOn(page)).toEqual([]);
  await press(page, "Account.code.button");
  await expect(page.getByRole("heading", { name: t("Account.passkey.title") })).toBeFocused();
  expect(await barriersOn(page)).toEqual([]);
  await press(page, "Account.passkey.button");
}

async function signUp(page: Page, server: PerWorker["server"], email: string) {
  await page.goto("/en/signup");
  await write(page, "SignUp.label", email);
  await write(page, "SignUp.name", "The Bakery");
  await write(page, "SignUp.address", "Storgatan 1, 111 22 Stockholm");
  await write(page, "SignUp.person", "Anna Ek");
  await write(page, "SignUp.position", "CEO");
  await page.getByRole("checkbox").check();
  await press(page, "SignUp.button");
  await join(page, server, email);
}

// The server does what it is asked to, but nobody gets to know.
const loseAnswer = async (route: Route) => {
  await route.fetch();
  await route.abort();
};

const lookAway = (page: Page) =>
  page.evaluate(() =>
    Object.defineProperty(document, "hidden", { value: true }).dispatchEvent(
      new Event("visibilitychange"),
    ),
  );

// The real thing, from start to end. Only the emails, the passkeys, the next morning and a few answers are played.
test("an organization signs up, gets a report and invites another manager", async ({
  newPerson,
  server,
  chooseInMenu,
}) => {
  const danger = "Everyone props the door open";

  const enterKey = async (page: Page) => {
    await write(page, "Account.key.label", words);
    expect(await barriersOn(page)).toEqual([]);
    await press(page, "Account.key.button");
  };
  const makeInvite = async (page: Page) => {
    await press(page, "Settings.invite.button");
    await press(page, "Settings.invite.copy");
    await expect(page.getByText(t("Manager.copied"))).toBeVisible();
    return paste(page);
  };
  const openInvite = async (page: Page, link: string, email: string) => {
    await page.goto(link);
    await write(page, "Account.invited.label", email);
    await press(page, "Account.invited.button");
  };

  // Anna signs up, and gets the key and the sticker.
  const anna = await newPerson();
  await signUp(anna, server, "anna@example.com");
  await expect(anna.getByRole("heading", { name: t("Account.newKey.title") })).toBeFocused();
  expect(await barriersOn(anna)).toEqual([]);
  await expect(anna.getByRole("contentinfo").getByRole("link")).toHaveCount(0); // or they could lose it
  const words = await keepKey(anna);
  const sticker = await scan(anna, words);
  const [, secret] = sticker.split("#");
  expect((await anna.content()).includes(secret)).toBe(false); // or she could copy the link and send it to everyone

  // Someone scans the sticker, and loses the connection just before they send. The next try gets there, but the answer
  // doesn't. The page can't tell one from the other, so nothing can be changed, only sent again. In the end nothing of
  // what they wrote is left on the phone.
  const phone = await newPerson();
  const on = screensOf(phone);
  await phone.goto(sticker);
  await start(phone);
  await fillIn(phone, { danger, place: "The storage room", risk: "medium" });
  await phone.context().setOffline(true);
  await press(on("check"), "Report.check.button");
  await expect(on("failed.unsure")).toContainText(t("Report.failed.unsure.text"));
  await expect(phone.getByRole("button", { name: t("Report.back") })).toBeHidden();
  expect(await barriersOn(phone)).toEqual([]);
  await phone.context().setOffline(false);
  await phone.route("**/api/report", loseAnswer, { times: 1 });
  await press(on("failed.unsure"), "Report.failed.button");
  await expect(on("failed.unsure")).toBeVisible();
  await press(on("failed.unsure"), "Report.failed.button");
  await expect(on("sent")).toContainText(t("Report.sent.morning"));
  await expect(phone.getByText(danger)).toHaveCount(0);
  for (const field of await phone.locator("textarea, input[type=text]").all())
    await expect(field).toHaveValue("");

  // They look at something else. The phone could load the page again later, on the wifi at work, so the tab is empty.
  await lookAway(phone);
  await expect(phone).toHaveURL("about:blank");

  // Anna sees it the next morning, and not before. It is only there once. She tells everyone when it is fixed.
  const reports = anna.getByRole("main");
  await press(anna, "Manager.back");
  await expect(reports).toContainText(t("Manager.empty.open"));
  await server.nextMorning();
  await anna.reload();
  await expect(reports.getByRole("button", { name: danger })).toHaveCount(1);
  await reports.getByRole("button", { name: danger }).click();
  await expect(reports.getByRole("article")).toContainText("The storage room");
  await press(reports, "Manager.fix.button");
  await write(reports, "Manager.note.title", "The door shuts by itself now");
  await press(reports, "Manager.fix.button");
  await expect(reports).toContainText(t("Manager.fix.done"));
  await phone.goto(sticker);
  await expect(phone.getByRole("main")).toContainText("The door shuts by itself now");

  // Managers can write anything there, so everyone who reads it has a way to tell us.
  await phone.locator("a[href$='/terms#illegal']").click();
  await expect(phone.getByRole("heading", { name: t("Terms.illegal.title") })).toBeInViewport();
  await phone.goto(sticker);

  // The next problem can't wait, so Anna sees it on the same day.
  const urgent = {
    danger: "The bucket is almost full",
    place: "The office",
    risk: "medium",
    when: "now",
  } as const;
  await start(phone);
  await fillIn(phone, urgent);
  await phone.route("**/api/report", (route) => route.fulfill({ status: 429 }), { times: 1 });
  await press(on("check"), "Report.check.button");
  await expect(on("failed.refused")).toContainText(t("Report.failed.refused.text"));
  await expect(phone.getByRole("button", { name: t("Report.back") })).toBeVisible();
  await press(on("failed.refused"), "Report.failed.button");
  await expect(on("sent")).toContainText(t("Report.sent.now"));
  await phone.getByRole("link", { name: t("Report.privacy") }).click();
  await expect(phone).toHaveURL(/\/en\/privacy$/);
  await anna.reload();
  await expect(reports.getByRole("button", { name: urgent.danger })).toBeVisible();

  // After a report they begin another one, and change their mind. The tab is empty then too, but never while they write.
  await phone.goto(sticker);
  await start(phone);
  await fillIn(phone, urgent);
  await phone.route("**/api/report", (route) => route.fulfill({ status: 204 }), { times: 1 });
  await press(on("check"), "Report.check.button");
  await press(on("sent"), "Report.sent.button");
  await start(phone);
  const field = on("danger").getByRole("textbox");
  await field.fill("The");
  await lookAway(phone);
  await expect(field).toHaveValue("The");
  await field.fill("");
  await lookAway(phone);
  await expect(phone).toHaveURL("about:blank");

  // Bo gets an invite, and can open the same report with the words of the key.
  const bo = await newPerson();
  const { rows } = settingsOf(anna)("managers");
  await chooseInMenu(anna, "Account.settings");
  await expect(rows).toHaveCount(1); // the button under the list moves when the list comes
  await openInvite(bo, await makeInvite(anna), "bo@example.com");
  await join(bo, server, "bo@example.com");
  await enterKey(bo);
  await bo.getByRole("button", { name: `${t("Manager.tabs.fixed")} 1` }).click();
  await expect(bo.getByRole("button", { name: danger })).toBeVisible();

  // Anna makes another invite, and changes her mind. Whoever has the link can't use it.
  const cleo = await newPerson();
  await anna.reload(); // it still shows the link that Bo used
  await expect(rows).toHaveCount(2);
  const link = await makeInvite(anna);
  await expect(rows).toHaveCount(3);
  await remove(rows.last());
  await expect(rows).toHaveCount(2);
  await openInvite(cleo, link, "cleo@example.com");
  expect(await barriersOn(cleo)).toEqual([]);
  await expect(cleo.getByText(t("Account.invited.failed"))).toBeVisible();
  await cleo.goto("/en/manager");
  await expect(cleo.getByRole("button", { name: t("Account.login.button") })).toBeVisible();
  expect(await barriersOn(cleo)).toEqual([]);

  // Logging out takes the key off Anna's device, so afterwards she needs both her passkey and the words.
  await chooseInMenu(anna, "Account.logOut");
  await press(anna, "Account.login.button");
  await enterKey(anna);
  await expect(rows).toHaveCount(2);

  // Our terms have changed since they signed up. The page asks for a yes, and everything else is there as usual.
  const account = "**/api/manager/account";
  await anna.route(account, async (route) => {
    const response = await route.fetch();
    const { terms, ...json } = await response.json();
    await route.fulfill({ response, json: { ...json, terms: { ...terms, version: "earlier" } } });
  });
  await anna.reload();
  const question = anna.getByRole("complementary", { name: t("NewTerms.title") });
  await expect(question).toContainText(t("NewTerms.news"));
  await expect(rows).toHaveCount(2);
  expect(await barriersOn(anna)).toEqual([]);
  await press(question, "NewTerms.button"); // the browser says that the box is empty
  await question.getByRole("checkbox").check();
  await anna.unroute(account);
  await press(question, "NewTerms.button");
  await expect(anna.getByText(t("NewTerms.done"))).toBeFocused();
  await anna.reload();
  await expect(rows).toHaveCount(2);
  await expect(question).toBeHidden();

  // The reports don't come. She has logged in all the same, so the page isn't the one for those who haven't.
  await anna.route("**/api/manager/reports*", (route) => route.abort());
  await anna.goto("/en/manager");
  await expect(anna.getByRole("heading", { name: t("Account.offline.title") })).toBeVisible();
  await expect(anna.getByRole("button", { name: t("Account.logOut") })).toBeVisible();
  await expect(anna.getByRole("banner")).toHaveCount(0);
  expect(await barriersOn(anna)).toEqual([]);
});

// Not everyone is quick, so nothing that takes a while may be lost: rule 2.2.1 of WCAG 2.2.
test("nobody loses what they do because they need more time", async ({
  page,
  server,
  chooseInMenu,
}) => {
  const account = "**/api/manager/account";
  const MINUTE = 60_000;
  await page.clock.install();
  await signUp(page, server, "slow@example.com");

  // They have another paper than they think: nobody printed this one, or the page has loaded again since then and made
  // other words. Then it says so before the key is used.
  await press(page, "Account.newKey.button");
  await page.getByRole("textbox").fill("uhoh");
  await press(page, "Account.paper.button");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("isn’t word number");
  expect(await barriersOn(page)).toEqual([]);
  await press(page, "Account.paper.back");

  // The answer gets lost, so nobody knows if the key was saved. They can try again with the same words.
  await page.route("**/api/manager/key", loseAnswer, { times: 1 });
  const words = await keepKey(page);
  await expect(page.getByText(t("Account.paper.notSaved"))).toBeVisible();
  await press(page, "Account.paper.button");
  await expect(page.getByRole("heading", { name: t("Settings.title") })).toBeVisible();

  // The server says that the login is about to end. They get a question, and what they have typed is still there.
  await page.route(account, async (route) => {
    const response = await route.fetch();
    const json = { ...(await response.json()), unusedUntil: Date.now() + 3 * MINUTE };
    await route.fulfill({ response, json });
  });
  // One of the lists comes late too. Nothing shows without it, or a button could move away just as they press it.
  const late = Promise.withResolvers<void>();
  await page.route("**/api/manager/logins", async (route) => {
    await late.promise;
    await route.continue();
  });
  const others = page.waitForResponse("**/api/manager/passkeys");
  await page.reload();
  await others;
  await expect(page.getByText(t("Account.loading"))).toBeVisible();
  await expect(page.getByRole("heading", { name: t("Settings.title") })).toBeHidden();
  await late.resolve();
  const { part } = settingsOf(page)("customer");
  await press(part, "Settings.customer.button");
  const name = part.getByRole("textbox", { name: t("SignUp.name") });
  await name.fill("The Slower Bakery");
  await page.clock.fastForward(MINUTE); // it asks when two minutes are left
  const question = page.getByRole("alertdialog", { name: t("Account.still.title") });
  await expect(question).toBeVisible();
  expect(await barriersOn(page)).toEqual([]);
  await page.unroute(account);
  await press(question, "Account.still.button");
  await expect(question).toBeHidden();
  await expect(name).toHaveValue("The Slower Bakery");
  await expect(name).toBeFocused();

  // It takes them 40 minutes to write down the words of a new key. Then they show who they are, and the same words
  // work.
  await press(settingsOf(page)("key").part, "Settings.key.button");
  await write(page, "Settings.key.current.label", words);
  await press(page, "Settings.key.current.button");
  await expect(page.getByRole("heading", { name: t("Account.newKey.title") })).toBeFocused();
  const login = page.waitForRequest("**/api/session");
  await page.clock.fastForward(40 * MINUTE);
  const next = await keepKey(page);
  expect(next === words).toBe(false);
  await login;
  await expect(page.getByRole("heading", { name: t("Settings.title") })).toBeVisible();

  // The browser has no room for the key the next time, and it still opens everything.
  await chooseInMenu(page, "Account.logOut");
  await press(page, "Account.login.button");
  await write(page, "Account.key.label", next);
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException("Full", "QuotaExceededError");
    };
  });
  await press(page, "Account.key.button");
  await expect(page.getByRole("heading", { name: t("Settings.title") })).toBeVisible();
});

// A login lasts an hour if nobody uses it. By a clock that is ahead it would seem to be over as soon as it began, and by
// one that is behind, the reports would stay on the screen afterwards.
for (const hours of [3, -3])
  test(`a login lasts as long as it should when the computer's clock is ${hours} hours wrong`, async ({
    page,
    server,
  }) => {
    const HOUR = 3_600_000;
    await page.clock.install({ time: Date.now() + hours * HOUR });
    // Cloudflare says what time it is in each answer, but not the server here.
    await page.route("**/api/**", async (route) => {
      const response = await route.fetch();
      const headers = { ...response.headers(), date: new Date().toUTCString() };
      await route.fulfill({ response, headers });
    });
    await signUp(page, server, `wrong${hours}@example.com`);
    await keepKey(page);
    await press(page, "Settings.invite.button"); // takes a new login
    await expect(page.getByRole("textbox", { name: t("Settings.invite.label") })).toBeVisible();
    await page.clock.fastForward(0.9 * HOUR);
    await expect(page.getByRole("heading", { name: t("Settings.title") })).toBeVisible();
    await page.clock.fastForward(0.2 * HOUR);
    await expect(page.getByRole("button", { name: t("Account.login.button") })).toBeVisible();
  });
