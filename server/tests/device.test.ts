// Tries to get at the key that a manager's browser has saved, when the login has ended.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { keysFromPhrase, newPhrase } from "../../lib/phrase.ts";
import { contextOf, type Keys, open, seal } from "../../lib/seal.ts";
import { forgetKeys, keepOldKeys, recallKeys, rememberKeys } from "../../manager/key/keys.ts";
import type { Account } from "../../manager/useAccount.ts";
import type { Secret } from "../env.ts";
import { deviceKeys, newToken } from "../secrets.ts";
import {
  call,
  inviteFrom,
  join,
  listOf,
  logIn,
  SECRET,
  send,
  sql,
  start,
  type Started,
  statusOf,
  words,
} from "./helpers.ts";

// The browser's storage, played here: as much of IndexedDB as the page uses.
const saved = new Map<string, string>();
const answer = (result?: unknown) => {
  const request: { result: unknown; onsuccess?: () => void } = { result };
  queueMicrotask(() => request.onsuccess!());
  return request;
};
const store = {
  get: (name: string) => answer(saved.get(name)),
  put: (value: string, name: string) => saved.set(name, structuredClone(value)),
  delete: (name: string) => saved.delete(name),
  get transaction() {
    return answer();
  },
};
globalThis.indexedDB = {
  open: () => answer({ transaction: () => ({ objectStore: () => store }) }),
} as unknown as IDBFactory;
beforeEach(() => saved.clear());

const isActive = () => true; // the page still shows
const accountOf = async (cookie: string) =>
  (await call("manager/account", { cookie })).json<Account>();
const canRead = async (one: Started, keys?: Keys | null) => {
  const { id } = await send(one);
  const { sealed } = (await listOf(one)).reports.find((report) => report.id === id)!;
  return open<typeof words>(keys!, sealed, contextOf.report(one.organization, id)).then(
    ({ danger }) => danger === words.danger,
    () => false,
  );
};

test("what the browser has saved opens with a login of the same manager, and nothing else", async (t) => {
  const eva = await start("eva@example.com");
  t.after(() => sql("DELETE FROM organizations WHERE id = ?", eva.organization));
  const account = await accountOf(eva.cookie);
  assert.equal(await recallKeys(account, isActive), null);
  await assert.rejects(rememberKeys(newPhrase(), account, isActive));
  assert.ok(await canRead(eva, await rememberKeys(`1. ${eva.phrase}`, account, isActive)));

  // Only a locked text, and never a key that works by itself.
  const isLocked = (value: string) => (Buffer.from(value, "base64url").length - 81) % 1024 === 0;
  assert.deepEqual([...saved.keys()], [account.manager]);
  const [text] = saved.values();
  assert.match(text, /^[\w-]+$/);
  assert.ok(isLocked(text));

  // The next login opens it, without the words.
  const { manager, expires } = account;
  const logOut = { method: "DELETE", cookie: eva.cookie, data: { manager, expires } };
  assert.equal(await statusOf("session", logOut), 204);
  assert.doesNotMatch(await (await call("manager/account", eva)).text(), /deviceKeys/);
  eva.cookie = await logIn(eva.email);
  assert.ok(await canRead(eva, await recallKeys(await accountOf(eva.cookie), isActive)));

  // Another manager there who finds it has a login too, but not the right one.
  const cookie = await join("frida@example.com", await inviteFrom(eva));
  const frida = await accountOf(cookie);
  assert.equal(frida.publicKey, account.publicKey);
  assert.equal(await recallKeys(frida, isActive), null);
  assert.equal(await recallKeys({ ...frida, manager }, isActive), null);

  // Each has their own, and it is gone when they log out. Whoever is removed gets no answer that opens theirs.
  await rememberKeys(eva.phrase, frida, isActive);
  await forgetKeys(account);
  assert.deepEqual([...saved.keys()], [frida.manager]);
  const remove = { method: "DELETE", cookie: eva.cookie, organization: eva.organization };
  assert.equal(await statusOf(`manager/managers/${frida.manager}`, remove), 204);
  assert.equal(await statusOf("manager/account", { cookie }), 401);
});

test("a key that somebody has replaced has to be typed again, and still opens what is older", async (t) => {
  const eva = await start("eva@example.com");
  const { organization, cookie } = eva;
  t.after(() => sql("DELETE FROM organizations WHERE id = ?", organization));
  const account = await accountOf(cookie);
  await rememberKeys(eva.phrase, account, isActive);

  const phrase = newPhrase();
  const { publicKey } = await keysFromPhrase(phrase);
  const keyring = await keepOldKeys(eva.phrase, account);
  const sealedKeyring = await seal(publicKey, keyring, contextOf.keyring(organization));
  const data = { publicKey, sealedKeyring, replaces: account.publicKey };
  const status = await statusOf("manager/key", { method: "PUT", organization, cookie, data });
  assert.equal(status, 204);

  const changed = await accountOf(cookie);
  assert.equal(await recallKeys(changed, isActive), null);
  await rememberKeys(phrase, changed, isActive);
  const keys = (await recallKeys(changed, isActive))!;
  assert.equal(keys.publicKey, publicKey);
  const older = await seal(account.publicKey!, words, contextOf.report(organization, "older"));
  assert.deepEqual(await open(keys, older, contextOf.report(organization, "older")), words);

  // Someone logs out in another tab while this one is opening it.
  saved.clear();
  assert.equal(await rememberKeys(phrase, changed, () => false), undefined);
  assert.equal(saved.size, 0);
  // A damaged one is as good as none.
  saved.set(changed.manager, "x");
  assert.equal(await recallKeys(changed, isActive), null);
});

test("the saved key is still there when the server's secret has been replaced", async (t) => {
  const eva = await start("eva@example.com");
  t.after(() => sql("DELETE FROM organizations WHERE id = ?", eva.organization));
  const account = await accountOf(eva.cookie);
  await rememberKeys(eva.phrase, account, isActive);
  const secrets = { SECRET, SECRET_2: newToken() };
  const isRemembered = async (...names: Secret[]) => {
    const keys = deviceKeys({ ...secrets, SECRETS: names }, account.manager);
    return Boolean(await recallKeys({ ...account, deviceKeys: keys }, isActive));
  };
  assert.equal(await isRemembered("SECRET_2"), false);
  assert.equal(await isRemembered("SECRET_2", "SECRET"), true);
  assert.equal(await isRemembered("SECRET_2"), true);
  assert.equal(await isRemembered("SECRET"), false);
});
