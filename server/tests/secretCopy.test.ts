// Our copy of the server's secret: only the twelve words open it, and the secret never shows on the way.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { keysFromPhrase, newPhrase } from "../../lib/phrase.ts";
import { contextOf, seal } from "../../lib/seal.ts";

const folder = mkdtempSync(join(tmpdir(), "uhoh-secret-"));
const run = (args: string[], input = "") =>
  spawnSync(process.execPath, ["server/scripts/secret.ts", ...args], { input, encoding: "utf8" });

test("a new secret has a locked copy, which is never written over", () => {
  const file = join(folder, "new");
  const { status, stdout, stderr } = run(["new", "SECRET", file]);
  assert.equal(status, 0, stderr);
  assert.match(stdout, /^[\w-]{43}$/);
  assert.equal(stderr, "");
  const copy = readFileSync(file, "utf8");
  assert.ok(!copy.includes(stdout));
  assert.equal(statSync(file).mode & 0o777, 0o600);

  const again = run(["new", "SECRET", file]);
  assert.notEqual(again.status, 0);
  assert.equal(again.stdout, "");
  assert.equal(readFileSync(file, "utf8"), copy);
});

test("only the right words open the copy, and only as the secret it is", async () => {
  const words = newPhrase();
  const file = join(folder, "old");
  const { publicKey } = await keysFromPhrase(words);
  writeFileSync(file, await seal(publicKey, "the secret", contextOf.secret("SECRET")));
  const opened = run(["open", "SECRET", file], `${words}\n`);
  assert.equal(opened.stdout, "the secret", opened.stderr);
  for (const [name, typed] of [
    ["SECRET", newPhrase()],
    ["SECRET", "not a key"],
    ["SECRET_2", words],
  ]) {
    const { status, stdout } = run(["open", name, file], `${typed}\n`);
    assert.equal(status, 1);
    assert.equal(stdout, "");
  }
});
