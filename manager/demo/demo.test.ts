// The demo has to be the real page, or people try something else than what they get.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { nobody } from "../../lib/customers.ts";
import { newPhrase } from "../../lib/phrase.ts";
import { anna, call } from "../../server/tests/helpers.ts";
import { serverFor } from "../settings/server.ts";
import { Demo, startWith } from "./data.ts";
import { checkKey, demoServer, saveKey, type Store } from "./server.ts";

const WORDS = "gadget multiply romance topple awful buddy dismiss power market globe cross gesture";

const root = new URL("../../", import.meta.url);

// As useDemo.ts, but not in a browser. `Demo` throws if what is saved couldn't be read again.
function newStore() {
  let data = startWith((name) => name);
  const update: Store["update"] = (changesTo) => {
    data = Demo.parse({ ...data, ...changesTo(data) });
  };
  return { latest: () => data, update };
}

test("the demo is the same page as the real one", async () => {
  // This is all that the page gets. With something new in only one of them, they could look different.
  const given = async (file: string) => {
    const code = await readFile(new URL(file, root), "utf8");
    const [, indent, props] = code.match(/^( +)<Inside\n([\s\S]*?)\n\1\/>/m)!;
    const names = props.match(new RegExp(`(?<=^${indent}  )\\w+`, "gm"))!;
    return names.filter((name) => name !== "key");
  };
  assert.deepEqual(await given("manager/demo/DemoManager.tsx"), await given("manager/Account.tsx"));
});

test("nothing that the demo is built from can ask a server or make a passkey", async () => {
  // The privacy page promises that nothing leaves the browser there. A new setting that asks by itself would break
  // that.
  const seen = new Set();
  const look = async (file: URL) => {
    if (seen.has(file.href)) return;
    seen.add(file.href);
    // Nothing of a type is left when the code runs.
    const code = (await readFile(file, "utf8")).replace(/^import type [^;]+;/gm, "");
    assert.doesNotMatch(code, /\bfetch\(|navigator\.(credentials|sendBeacon)/, file.pathname);
    for (const [, name] of code.matchAll(/(?:from |import\()"((?:@|\.\.?)\/[^"]+)"/g)) {
      const next = name.startsWith("@/") ? new URL(name.slice(2), root) : new URL(name, file);
      if (!/\.\w+$/.test(next.pathname))
        next.pathname += existsSync(new URL(`${next.href}.tsx`)) ? ".tsx" : ".ts";
      await look(next);
    }
  };
  await look(new URL("manager/demo/DemoManager.tsx", root));
  assert.ok(seen.has(new URL("manager/settings/Passkeys.tsx", root).href)); // it has followed them all the way
});

test("the demo answers the settings in the same way as our server", async (t) => {
  globalThis.location = { origin: "https://uhoh.test" } as Location;
  t.after(() => delete (globalThis as { location?: Location }).location);
  const { organization, cookie } = anna;
  t.mock.method(globalThis, "fetch", (path: string, { method }: { method: string }) =>
    call(path.replace("/api/", ""), { method, organization, cookie }),
  );
  const real = serverFor(organization, (() => {}) as () => never);
  const demo = demoServer(newStore());
  assert.deepEqual(Object.keys(demo), Object.keys(real));

  const formOf = ([one]: object[]) =>
    Object.entries(one).map(([name, value]) => `${name}: ${typeof value}`);
  assert.deepEqual(formOf([await demo.invite()]), formOf([await real.invite()]));
  for (const list of ["managers", "invites", "passkeys", "logins"] as const)
    assert.deepEqual(formOf(await demo[list]()).sort(), formOf(await real[list]()).sort(), list);
});

test("the settings in the demo work, and nothing leaves the browser", async (t) => {
  const { mock } = t.mock.method(globalThis, "fetch", () => assert.fail("Only in the browser"));
  globalThis.location = { origin: "https://uhoh.test" } as Location;
  t.after(() => delete (globalThis as { location?: Location }).location);
  const store = newStore();
  const demo = demoServer(store);
  const idsOf = (list: { id: string }[]) => list.map(({ id }) => id);

  const [one, two] = [await demo.invite(), await demo.invite()];
  assert.match(one.link, /^https:\/\/uhoh\.test\/manager\/demo#[\w-]{43}$/);
  assert.equal((await demo.invites())[0].by, "kim@example.com");
  await demo.removeInvite(one.id);
  assert.deepEqual(idsOf(await demo.invites()), [two.id]);
  await demo.removeManager("alex");
  assert.deepEqual(idsOf(await demo.managers()), ["kim", "robin"]);
  assert.deepEqual(await demo.invites(), []); // they stop working, as on the real page

  await demo.addPasskey({ manager: "kim", email: "kim@example.com", known: [] });
  await demo.removePasskey("phone");
  const [first, added, ...others] = await demo.passkeys();
  assert.deepEqual([first.id, added.isThis, others], ["computer", false, []]);

  await demo.endOtherLogins();
  assert.deepEqual(
    (await demo.logins()).map(({ isThis }) => isThis),
    [true],
  );

  const before = store.latest();
  await demo.saveCustomer({ ...nobody, name: "Bageriet", email: "anna@example.com" });
  assert.equal(store.latest(), before); // who they are isn't even saved here
  assert.equal(mock.callCount(), 0);
});

test("a new key in the demo does what a real one does", async () => {
  const store = newStore();
  const { reports, keys } = store.latest();
  const texts = { danger: "Nobody can read this", place: "Unknown" };

  await assert.rejects(checkKey(store, newPhrase()));
  const next = newPhrase();
  await saveKey(store, next, await checkKey(store, WORDS), texts);
  await assert.rejects(checkKey(store, WORDS)); // it has been replaced
  assert.deepEqual(store.latest().reports, reports);
  assert.equal(store.latest().keys.noteSecret, keys.noteSecret);

  // Without the old one, nobody can read the reports from before.
  await saveKey(store, newPhrase(), undefined, texts);
  await assert.rejects(checkKey(store, next));
  assert.notEqual(store.latest().keys.noteSecret, keys.noteSecret);
  assert.equal(store.latest().reports.length, reports.length);
  for (const { id, fixed, ...words } of store.latest().reports) {
    const wasTouched = reports.some((one) => one.id === id && (one.fixed || one.comments.length));
    assert.equal(fixed, wasTouched ? null : false);
    const nothing = { risk: null, date: null, comments: [], shared: null, readOnly: true };
    assert.deepEqual(words, { ...texts, ...nothing });
  }
});
