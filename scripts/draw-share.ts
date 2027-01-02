// Makes public/share.png, the picture that shows when someone shares a link: the hero, two falling drops and the logo.
// Run `npm run share` when any of them has changed. The browser tests say if the picture has fallen behind.
import { readFile, writeFile } from "node:fs/promises";
import { chromium, type Page } from "@playwright/test";

const read = (file: string) => readFile(file, "utf8");
const shapesIn = (svg: string) => svg.replace(/^<svg[^>]*>|<\/svg>\s*$/g, "");

export async function drawShare(page: Page) {
  const [hero, drop, logo] = await Promise.all(
    ["public/hero.svg", "public/drop.svg", "drawings/logo.svg"].map(read),
  );

  // 1200 by 630 is the size that social networks ask for. Everything in it is measured as in drawings/hero.py, so the
  // hero needs no place of its own. The drop hangs from the tap, so it is moved down, as far as on the page when motion
  // is off. The background is --paper in app/globals.css.
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.setContent(`
    <body style="margin: 0; background: #faf9f4">
      <svg viewBox="-133.8 -39.7 1200 630">
        ${shapesIn(hero)}
        <g transform="translate(0 19)">${shapesIn(drop)}</g>
        <g transform="translate(0 55)">${shapesIn(drop)}</g>
        ${logo.replace("<svg", '<svg x="320" y="438.3" width="292.4" height="84"')}
      </svg>`);
  return page.screenshot();
}

if (import.meta.main) {
  const browser = await chromium.launch();
  await writeFile("public/share.png", await drawShare(await browser.newPage()));
  await browser.close();
  console.log("Saved public/share.png");
}
