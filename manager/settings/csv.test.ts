// Anyone who has the sticker can write something that ends up in this file, and a manager opens it in a spreadsheet.
import assert from "node:assert/strict";
import { test } from "node:test";
import csv from "papaparse";
import { toCsv } from "./csv.ts";

const fileWith = (words: string, separator: string) =>
  toCsv(["Problem", "Place"], [[words, "The office"]], separator);

test("nothing in the file is a formula, wherever the spreadsheet splits it", () => {
  const formulas = [
    "=1+1",
    "+1",
    "-1",
    "@SUM(1)",
    "＝1+1",
    '"=1+1"',
    " =1+1",
    "\0=1+1",
    "\u200B=1+1",
  ];
  const before = ["", "The lamp;", "The lamp,", "The lamp\t", "The lamp\n", "The lamp, or\r\n;"];
  for (const words of before.flatMap((start) => formulas.map((formula) => start + formula)))
    for (const ours of [",", ";"])
      for (const theirs of [",", ";", "\t"])
        for (const cell of csv
          .parse<string[]>(fileWith(words, ours), { delimiter: theirs })
          .data.flat())
          assert.doesNotMatch(
            cell,
            /^[\s"\p{C}]*[=+\-@＝＋－＠]/u,
            JSON.stringify({ words, ours, theirs }),
          );
});

test("what people normally write is the same in the file", () => {
  for (const words of [
    'The "new" shelf, 5 m up; it leans',
    "Open 8-17 = too late",
    "First\nsecond",
    "",
  ])
    for (const separator of [",", ";"]) {
      const { data } = csv.parse(fileWith(words, separator), { delimiter: separator });
      assert.deepEqual(data[1], [words, "The office"]);
    }
});

test("junk can't make the file take long", () => {
  const start = performance.now();
  toCsv(["Problem"], Array(5_000).fill(["\n".repeat(2_000)]), ",");
  assert.ok(performance.now() - start < 10_000); // the other way around it takes far longer: see csv.ts
});
