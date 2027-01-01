import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import en from "../messages/en.json" with { type: "json" };
import sv from "../messages/sv.json" with { type: "json" };
import { is } from "../server/check.ts";
import { problemWith } from "./fields.ts";

test("spaces are no answer, and an empty field is left to the browser", () => {
  assert.equal(problemWith("  ", { required: true }), "empty");
  assert.equal(problemWith("  ", { rule: "email" }), undefined);
  assert.equal(problemWith("", { required: true }), undefined);
  assert.equal(problemWith("Storgatan 1", { required: true }), undefined);
});

test("the page takes the same email addresses as the server", () => {
  const long = `${"a".repeat(250)}@example.com`;
  const wrong = ["anna@example", "anna", "a..b@example.com", ".a@example.com", "a@-x.se", long];
  for (const email of ["anna@example.com", "Anna.Ek+uhoh@mail.example.se", ...wrong]) {
    const problem = problemWith(email, { rule: "email" });
    assert.equal(problem, wrong.includes(email) ? "email" : undefined, email);
    assert.equal(is.email.safeParse(email).success, !problem, email);
  }
});

test("a code has eight digits, with or without spaces", () => {
  for (const code of ["12345678", " 1234 5678 "])
    assert.equal(problemWith(code, { rule: "code" }), undefined);
  for (const code of ["1234567", "123456789", "abcdefgh"])
    assert.equal(problemWith(code, { rule: "code" }), "code");
});

test("whoever signs up sees that it is made for organizations in Sweden, and the terms say so", () => {
  for (const [texts, words] of [
    [sv, "organisationer i Sverige"],
    [en, "organizations in Sweden"],
  ] as const)
    for (const text of [texts.SignUp.text, texts.Terms.who.parties])
      assert.ok(text.includes(words), text);
});

test("there is a text for everything that can be wrong, on each page with fields", async () => {
  assert.deepEqual(Object.keys(en.Fields).sort(), ["code", "email", "empty"]);
  for (const page of [
    "app/[locale]/signup/page.tsx",
    "app/[locale]/manager/layout.tsx",
    "sections/People.tsx",
  ])
    assert.match(await readFile(new URL(`../${page}`, import.meta.url), "utf8"), /"Fields"/);
});
