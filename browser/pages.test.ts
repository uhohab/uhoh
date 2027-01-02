import { globSync, readFileSync } from "node:fs";
import { email, source } from "../lib/company.ts";
import { languages } from "../lib/languages.ts";
import { people } from "../lib/people.ts";
import pkg from "../package.json" with { type: "json" };
import { drawShare } from "../scripts/draw-share.ts";
import { expect, test } from "./fixtures.ts";
import { barriersOn, press, t, write } from "./helpers.ts";

// Every page that was built, in each language: out/sv.html is /sv, and out/sv/privacy.html is /sv/privacy.
for (const language of languages)
  test(`every page in ${language} opens`, async ({ page }) => {
    const pages = globSync([`${language}.html`, `${language}/**/*.html`], { cwd: "out" });
    expect(pages.length).toBeGreaterThan(7);
    for (const file of pages) {
      await page.goto(`/${file.replace(".html", "")}`);
      await expect(page.locator("html"), file).toHaveAttribute("lang", language);
      await expect(page.getByRole("heading", { level: 1 }), file).toBeVisible();
      const isTooWide = await page.evaluate(() => {
        const { scrollWidth, clientWidth } = document.documentElement;
        return scrollWidth > clientWidth;
      });
      expect(isTooWide, `${file} is wider than the window`).toBe(false);
      const isTooHigh = await page.evaluate(() => {
        const { scrollHeight, clientHeight } = document.documentElement;
        const end = document.body.getBoundingClientRect().bottom + window.scrollY;
        return scrollHeight > Math.max(clientHeight, end) + 1;
      });
      expect(isTooHigh, `${file} goes on below its last part`).toBe(false);
      expect(await barriersOn(page), file).toEqual([]);
    }
  });

for (const [language, address] of [
  ["sv", "/report"],
  ["en", "/manager/demo"],
])
  test(`/${language}${address} says so if our code breaks, and works on the next try`, async ({
    page,
  }) => {
    // Both pages sort something as they open. This breaks that, but only the first time.
    await page.addInitScript(() => {
      if (sessionStorage.broke) return;
      sessionStorage.broke = "yes";
      console.error = () => {}; // or React tells the test, which fails from it
      String.prototype.localeCompare = () => {
        throw new Error("Broken on purpose");
      };
    });
    const { Crash } = JSON.parse(readFileSync(`messages/${language}.json`, "utf8"));
    await page.goto(`/${language}${address}`);
    await expect(page.getByRole("alert").filter({ hasText: Crash.text })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: Crash.title })).toBeVisible();
    expect(await barriersOn(page)).toEqual([]);

    await page.getByRole("button", { name: Crash.button, exact: true }).click();
    await expect(page.getByText(Crash.text)).toBeHidden();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

test("the page for what doesn't exist has a drawing, and leads back", async ({ page }) => {
  await page.goto("/sv/404");
  const { NotFound } = JSON.parse(readFileSync("messages/sv.json", "utf8"));
  await expect(page.getByRole("heading", { level: 1, name: NotFound.title })).toBeVisible();
  const drawing = page.getByRole("main").locator("img");
  await expect(drawing).toBeInViewport({ ratio: 1 });
  await expect
    .poll(() => drawing.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
  await page.getByRole("link", { name: NotFound.home, exact: true }).click();
  await expect(page).toHaveURL(/\/sv$/);
});

test("the start page says which problem we solve, and where the number is from", async ({
  page,
}) => {
  for (const language of languages) {
    const { Hero } = JSON.parse(readFileSync(`messages/${language}.json`, "utf8"));
    await page.goto(`/${language}`);
    const text = page.locator("#top > p");
    await expect(text).toHaveText(Hero.text.replace(/<.*?>/g, ""));
    const study = text.getByRole("link", { name: /^AV\s2025:11$/ });
    await expect(study).toHaveAttribute("href", /^https:\/\/www\.av\.se\/.*\.pdf$/);
  }
});

test("the drops on the start page fall until someone clicks on the drawing", async ({ page }) => {
  await page.goto("/en");
  const drawing = page.locator("#top > div:has(> img)");
  const pause = drawing.getByRole("checkbox", { name: t("Hero.pause"), exact: true });
  const drops = () =>
    drawing
      .locator("div img")
      .evaluateAll((all) => all.flatMap((drop) => drop.getAnimations()).map((a) => a.playState));

  await expect.poll(drops).toEqual(["running", "running"]);
  await drawing.click();
  await expect(pause).toBeChecked(); // so a screen reader says it too
  await expect.poll(drops).toEqual(["paused", "paused"]);
  await drawing.click();
  await expect.poll(drops).toEqual(["running", "running"]);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(drops).toEqual([]);
  await expect(pause).toBeHidden(); // there is nothing to pause
});

// If this fails, run `npm run share` and look at the new picture.
test("the picture for shared links has our latest drawings", async ({
  page,
  browserName,
  isMobile,
}) => {
  if (browserName !== "chromium" || isMobile) return; // it is drawn in Chrome's engine, on a computer
  expect(await drawShare(page)).toMatchSnapshot("share.png", { maxDiffPixels: 20 });
});

test("the stamp beside the drawing leads to the code", async ({ page }) => {
  for (const language of languages) {
    const { Hero } = JSON.parse(readFileSync(`messages/${language}.json`, "utf8"));
    const name = Hero.stamp.replace(/<.*?>/g, "");
    await page.goto(`/${language}`);
    const stamp = page.getByRole("main").getByRole("link", { name, exact: true });
    await expect(stamp).toHaveAttribute("href", source);
    await expect(stamp).toBeInViewport({ ratio: 1 }); // all of it, without scrolling
  }
});

test("the start page shows who we are", async ({ page }) => {
  await page.goto("/en");
  const photos = page.locator("#people article img"); // with an envelope on each
  await expect(photos).toHaveCount(4);
  for (const photo of await photos.all()) {
    await photo.scrollIntoViewIfNeeded();
    await expect(photo).not.toHaveJSProperty("naturalWidth", 0);
  }
  for (const name of ["Vanja Romlin, PhD", "Henric Romlin"])
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  const phones = page.locator("#people").getByRole("link", { name: /^\+46 7\d \d{3} \d\d \d\d$/ });
  await expect(phones).toHaveCount(2);
  for (const phone of await phones.all())
    await expect(phone).toHaveAttribute("href", /^tel:\+467\d{8}$/);
});

test("the start page leads to each of us on LinkedIn", async ({ page }) => {
  await page.goto("/en");
  for (const { name, linkedIn } of people)
    await expect(
      page.getByRole("link", { name: t("People.linkedIn.label", { name }) }),
    ).toHaveAttribute("href", linkedIn);
});

test("anyone can write to one of us, and what they wrote stays until it is sent", async ({
  page,
  server,
}) => {
  await page.goto("/en");
  // The address of each of us is secret, also in the code of the page. These two are our shared one, and an example.
  const addresses = (await page.content()).match(/[\w.+-]+@[\w.-]+\w/g);
  expect(new Set(addresses)).toEqual(new Set([email, "name@example.com"]));
  const open = page.getByRole("button", { name: t("Write.button", { name: "Vanja" }) });
  const form = page.getByRole("dialog");
  await open.click();
  expect(await barriersOn(page)).toEqual([]);
  await write(form, "Write.message", "Do you have room for a school?");
  await page.keyboard.press("Escape");
  await expect(form).toBeHidden();
  await expect(open).toBeFocused();

  await open.click();
  await write(form, "Write.email", "lo@example.com");
  await press(form, "Write.send");
  await expect(form.getByText(t("Write.sent.title"), { exact: true })).toBeVisible();
  const { replyTo, text } = await server.toUs("vanja@example.com");
  expect(replyTo).toBe("lo@example.com");
  expect(text.includes("Do you have room for a school?")).toBe(true);
  await form
    .getByRole("button", { name: t("Write.close") })
    .first()
    .click();
  await expect(form).toBeHidden();
});

// A phone that reports would show them its internet address.
test("no page may load anything from someone else", async () => {
  const pages = globSync("**/*.html", { cwd: "out" }).map((file) => `out/${file}`);
  const policy = /Content-Security-Policy(?:" content="|: )(default-src 'self'[^"\n]*)/;
  const policies = ["out/_headers", ...pages].map((file) =>
    readFileSync(file, "utf8")
      .match(policy)?.[1]
      .match(/[\w-]*:(?!;| |$)[^ ;]*/g),
  );
  expect(policies.length).toBeGreaterThan(20);
  expect([...new Set(policies.flat())]).toEqual([null]);
});

test("the licenses of what we build on come along", async () => {
  const licenses = readFileSync("out/licenses.txt", "utf8");
  const names = [...Object.keys(pkg.dependencies), "Figtree", "Gabarito", "Source Serif 4"];
  expect(names.filter((name) => !licenses.includes(name))).toEqual([]);
});

test("where people sign up and log in, the header and the footer are those of the start page", async ({
  page,
}) => {
  const bars = async () => {
    const found = [];
    for (const role of ["banner", "contentinfo"] as const) {
      const logo = page.getByRole(role).getByRole("link", { name: "Uhoh", exact: true });
      await expect(logo).toBeVisible();
      const { height } = (await logo.boundingBox())!;
      found.push(await page.getByRole(role).innerText(), Math.round(height)); // Firefox is a hair off at times
    }
    return found;
  };
  await page.goto("/en");
  const wanted = await bars();
  for (const address of ["/en/signup", "/en/manager"]) {
    await page.goto(address);
    expect(await bars(), address).toEqual(wanted);
    const terms = page.getByRole("contentinfo").getByRole("link", { name: t("Footer.terms") });
    await expect(terms).toHaveAttribute("target", "_blank"); // what someone is writing there stays
  }
});

test("whoever is invited keeps the invite when they skip the header", async ({ page }) => {
  await page.goto("/en/manager#invite");
  await expect(page.getByRole("heading", { name: t("Account.invited.title") })).toBeVisible();
  const skip = page.getByRole("link", { name: t("Header.skip") });
  await skip.focus();
  await expect(skip).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await expect(page).toHaveURL(/#invite$/);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("textbox", { name: t("Account.invited.label") })).toBeFocused();
});

test("the footers lead to the code", async ({ page }) => {
  const footer = page.getByRole("contentinfo");
  const link = footer.getByRole("link", { name: t("Footer.source"), exact: true });
  await page.goto("/en");
  await expect(link).toHaveAttribute("href", source);

  await page.goto("/en/manager/demo");
  await expect(link).toHaveAttribute("href", source);
  await expect(link).toHaveAttribute("target", "_blank"); // what someone is writing there stays
});
