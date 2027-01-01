// The demo has to be the real widget, or people try something else than what they get.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const codeOf = (file: string) => readFile(new URL(file, import.meta.url), "utf8");

test("the demo is the same widget as the real one", async () => {
  for (const file of ["DemoReport.tsx", "Scanned.tsx"])
    assert.match(await codeOf(file), /<Report\s/);

  // This is all that they give it, and none of it changes what is on the screens. Something new could, and then only
  // one of them might have it. Only the real one has `onLeave`, as there is nothing to hide in the demo.
  const [, given] = (await codeOf("Report.tsx")).match(/function Report\(\{([^}]*)\}: Props\)/)!;
  const names = given.split(",").map((one) => one.trim().split(" ")[0]);
  const all = ["heading", "organization", "onSend", "onLeave", "children"];
  assert.deepEqual(names.filter(Boolean), all);
});
