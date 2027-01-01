// GitHub can't show the logo from components/Logo.tsx, so the README has copies of it. They must not fall behind.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const shapesIn = async (file: string) =>
  (await readFile(new URL(file, import.meta.url), "utf8")).match(
    /(?<=\s)(viewBox|transform|d|cx|cy|r)="[^"]+"/g,
  );

for (const file of ["logo.svg", "logo-dark.svg"]) {
  test(`${file} is the same logo as on the site`, async () => {
    assert.deepEqual(await shapesIn(file), await shapesIn("../components/Logo.tsx"));
  });
}
