// Whoever signs up says who they are, and the settings ask the same once more when it has changed.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { nobody } from "../../lib/customers.ts";

const read = (file: string) => readFile(new URL(file, import.meta.url), "utf8");

test("both forms ask for all that the agreement needs, and nothing may be left out", async () => {
  const fields = await read("CustomerFields.tsx");
  const asked = [...fields.matchAll(/\{\.\.\.field\("(\w+)"\)\}/g)].map(([, name]) => name);
  assert.deepEqual(asked, Object.keys(nobody));
  assert.deepEqual(asked, ["name", "address", "person", "position"]);
  assert.match(fields, /required: true/);
  assert.doesNotMatch(fields, /required=/);
  for (const form of ["../Join.tsx", "../settings/Customer.tsx"])
    assert.match(await read(form), /<CustomerFields [^>]*value=\{who\} onChange=\{setWho\}/);
});
