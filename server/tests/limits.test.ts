// Tries to keep the managers out, to fill the server up, and to do things without leaving a trace.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mock, test } from "node:test";
import { email as support, termsDate } from "../../lib/company.ts";
import { people } from "../../lib/people.ts";
import { keysFromPhrase, newPhrase } from "../../lib/phrase.ts";
import { contextOf, seal } from "../../lib/seal.ts";
import { SESSION_LASTS, UNUSED_LASTS } from "../../lib/session.ts";
import type { Env } from "../env.ts";
import { measure } from "../nightly.ts";
import { hash, newToken } from "../secrets.ts";
import {
  addPasskey,
  anna,
  ask,
  askForCode,
  bo,
  mailer,
  call,
  change,
  emailsTo,
  inviteFrom,
  join,
  logged,
  logIn,
  noticesTo,
  organizationOf,
  passkeys,
  removeReport,
  sealedCustomer,
  seenWith,
  send,
  server,
  sql,
  start,
  statusOf,
  typeCode,
  tryLogIn,
  waitFor,
  worker,
} from "./helpers.ts";
import { newPasskey } from "./newPasskey.ts";

// Nobody may be able to keep out someone who has an invite, by asking for codes to them or by guessing. Codes that went
// to one browser are no use in another. The managers who are in already take no code at all.
test("a stranger can neither spoil nor use up the codes of someone with an invite", async () => {
  await sql("DELETE FROM login_codes");
  const email = "ida@example.com";
  const invite = await inviteFrom(anna);
  const isRight = async (code: string, browser: string, invite?: string) =>
    (await typeCode(email, code, invite, browser)).status === 200;

  const code = await askForCode(email, invite);
  const toStranger = await askForCode(email, undefined, "stranger");
  for (let tries = 0; tries < 6; tries++) assert.ok(!(await isRight("99999999", "stranger")));
  for (const browser of ["stranger", "one without a cookie"]) {
    assert.ok(!(await isRight(code, browser)));
    assert.ok(!(await isRight(code, browser, invite)));
  }
  assert.ok(!(await isRight(toStranger, email)));
  assert.ok(await isRight(code, email, invite));

  // The stranger has used up what one address gets by signing up, and then what everyone gets.
  const before = emailsTo(email).length;
  for (const [sent, status] of [
    [20, 204],
    [150, 429],
  ]) {
    await sql("UPDATE login_codes SET expires = 1");
    await sql("UPDATE login_codes SET sent = ? WHERE terms_hash IS NOT NULL", sent);
    assert.equal(await ask(email, undefined, "another stranger"), status);
    await askForCode(email, invite);
  }
  assert.equal(emailsTo(email).length, before + 2);

  // Nor does it help to do both in the same browser: each has a count of its own.
  const counts = () =>
    sql("SELECT terms_hash IS NULL AS invited, sent FROM login_codes ORDER BY invited");
  await sql("DELETE FROM login_codes");
  await askForCode(email, invite);
  await sql("UPDATE login_codes SET sent = 15");
  await askForCode(email);
  assert.deepEqual(await counts(), [
    { invited: 0, sent: 1 },
    { invited: 1, sent: 15 },
  ]);
  assert.equal(emailsTo(email).length, before + 4);

  // With an invite there is a limit too.
  await sql("DELETE FROM login_codes WHERE terms_hash IS NOT NULL");
  await sql("UPDATE login_codes SET sent = 20, expires = 1");
  assert.equal(await ask(email, invite), 204);
  await askForCode("jon@example.com", invite); // sent after it
  assert.equal(emailsTo(email).length, before + 4);
  await sql("DELETE FROM login_codes");
});

// Each new passkey gives an email, and Cloudflare only sends so many a day.
test("adding and removing passkeys all day doesn't use up the emails", async (t) => {
  await sql("DELETE FROM login_codes");
  const nils = await start("nils@example.com");
  const { organization, email } = nils;
  t.after(() => sql("DELETE FROM organizations WHERE id = ?", organization));
  const add = async () => {
    const passkey = newPasskey();
    const status = await addPasskey(email, nils, passkey);
    await statusOf(`manager/passkeys/${passkey.id}`, { method: "DELETE", ...nils });
    return status;
  };
  const statuses = [];
  for (let times = 0; times < 22; times++) statuses.push(await add());
  assert.deepEqual(statuses, [...Array(20).fill(204), 429, 429]);
  await waitFor(() => noticesTo(email).length === 20);
  assert.equal((await tryLogIn(email)).status, 204);

  // They count together with the codes for those with an invite, but what a stranger asks for doesn't count as his.
  await sql("DELETE FROM login_codes");
  const elsewhere = await inviteFrom(bo);
  await askForCode(email, elsewhere, "stranger");
  await sql("UPDATE login_codes SET sent = 99");
  assert.equal(await add(), 204);
  assert.equal(await ask("ines@example.com"), 204); // anyone can still sign up
  const before = (await sql("SELECT id FROM passkeys")).length;
  server.clearLogs();
  assert.equal(await addPasskey(email, nils), 429);
  assert.equal(await addPasskey(bo.email, bo), 429);
  assert.equal((await sql("SELECT id FROM passkeys")).length, before);
  assert.deepEqual(
    logged("excess_rate_limit_exceeded").map(({ at, organization }) => [at, organization]),
    [
      ["invited", undefined], // an error, as nobody can get back in with an invite either
      ["passkeys", organization],
      ["invited", undefined],
      ["passkeys", bo.organization],
    ],
  );
  assert.equal(logged("excess_rate_limit_exceeded")[0].level, "error");
  server.clearLogs();
  assert.equal(await ask("ines@example.com", elsewhere, "another"), 204); // no email comes
  await waitFor(() => logged("excess_rate_limit_exceeded").length === 1);

  // The night starts a new day.
  await worker.scheduled({ cron: "17 4 * * *" });
  assert.equal((await sql("SELECT 1 FROM login_codes WHERE code_hash = ''")).length, 0);
  await sql("DELETE FROM login_codes");
  assert.equal(await add(), 204);
  assert.equal(noticesTo(bo.email).filter(({ subject }) => /passkey/.test(subject)).length, 0);
});

// Whoever gets in with somebody else's login could otherwise take over the organization, and the others wouldn't know.
test("all managers hear about it when someone joins or is removed, or the key is replaced", async (t) => {
  await sql("DELETE FROM login_codes");
  const olle = await start("olle@example.com");
  const { organization, email, keys, sealedKeyring } = olle;
  t.after(() => sql("DELETE FROM organizations WHERE id = ?", organization));
  const frida = "annafrida@example.com"; // on the page in Swedish
  const pia = "pia@example.com";
  const told = () => [email, frida, pia].map((one) => noticesTo(one).map(({ subject }) => subject));
  const hasTold = (count: number) => waitFor(() => told().flat().length === count);
  const remove = (one: string) =>
    statusOf(`manager/managers/${passkeys.get(one)!.manager}`, { method: "DELETE", ...olle });
  const replace = (data: object) =>
    statusOf("manager/key", { method: "PUT", ...olle, data: { sealedKeyring, ...data } });

  const cookie = await join(frida, await inviteFrom(olle));
  await hasTold(2); // so signing up gave none, and nor did the first key or the invite
  await join(pia, await inviteFrom({ cookie, organization }));
  await hasTold(5);
  assert.equal(await remove(email), 403);
  assert.equal(await remove(bo.email), 404);
  assert.equal(await remove(pia), 204);
  await hasTold(8);

  // The same key once more, as when the first answer got lost. And the old one never comes back.
  const { publicKey } = await keysFromPhrase(newPhrase());
  const isNew = { publicKey, replaces: keys.publicKey };
  assert.deepEqual([await replace(isNew), await replace(isNew)], [204, 204]);
  assert.equal(await replace({ publicKey: keys.publicKey, replaces: publicKey }), 409);
  await hasTold(10);
  assert.equal(await remove(frida), 204);
  await hasTold(12);
  const [joined, removed, newKey] = [
    ["A new manager in Uhoh", "Ny ansvarig i Uhoh"],
    ["A manager is removed in Uhoh", "En ansvarig är borttagen i Uhoh"],
    ["A new key in Uhoh", "Ny nyckel i Uhoh"],
  ];
  assert.deepEqual(told(), [
    [joined[0], joined[0], removed[0], newKey[0], removed[0]],
    [joined[1], joined[1], removed[1], newKey[1], removed[1]],
    [joined[0], removed[0]],
  ]);

  const texts = noticesTo(email).map(({ text }) => text);
  assert.match(texts[0], /^olle@example\.com has invited annafrida@example\.com, /);
  assert.match(texts[1], /^annafrida@example\.com has invited pia@example\.com, /);
  assert.match(texts[2], /^olle@example\.com has removed pia@example\.com, /);
  assert.match(texts[3], /^olle@example\.com has made a new key\. /);
  assert.match(texts[4], /^olle@example\.com has removed annafrida@example\.com, /);
  for (const { text } of [email, frida, pia].flatMap(noticesTo)) {
    assert.match(text, /^(olle|annafrida)@example\.com ha[rs] [^]*\n\nUhoh /);
    assert.ok(text.includes(`${support}\n\nUhoh `));
    assert.doesNotMatch(text, /https?:|[{}?]/);
  }
  assert.ok(!noticesTo(bo.email).some(({ text }) => /olle|frida|pia/.test(text)));
});

// Someone could fool us into it, so the managers hear about that too.
test("all managers hear about it when it is we who let someone in", async (t) => {
  await sql("DELETE FROM login_codes");
  const { organization, email } = await start("annatora@example.com"); // on the page in Swedish
  t.after(() => sql("DELETE FROM organizations WHERE id = ?", organization));
  const unn = "unn@example.com";
  const token = newToken();
  await sql(
    "INSERT INTO invites (token_hash, organization, expires) VALUES (?, ?, ?)", // as `npm run invite` does
    hash(token),
    organization,
    Date.now() + 60_000,
  );
  await join(unn, token);
  await waitFor(() => noticesTo(email).length && noticesTo(unn).length);
  const [[one, ...more], [other, ...others]] = [email, unn].map(noticesTo);
  assert.deepEqual([more, others], [[], []]);
  assert.equal(one.subject, "Vi har släppt in en ansvarig i Uhoh");
  assert.match(one.text, /^unn@example\.com kan nu [^]* Det är vi som har bjudit in, /);
  assert.equal(other.subject, "We let a manager into Uhoh");
  assert.match(other.text, /^unn@example\.com can now [^]* We made the invite, /);
  for (const { text } of [one, other]) {
    assert.ok(text.includes(`${support}\n\nUhoh `));
    assert.doesNotMatch(text, /https?:|[{}?]/);
  }
});

// Whoever is in a manager's mailbox can delete the email about it there. So the others have to know too.
test("all managers hear about it when an invite has replaced someone's passkeys", async (t) => {
  const rita = await start("rita@example.com");
  const { organization, email } = rita;
  t.after(() => sql("DELETE FROM organizations WHERE id = ?", organization));
  const moa = "moa@example.com";
  const nils = "annanils@example.com"; // on the page in Swedish
  const hasTold = (...counts: number[]) =>
    waitFor(() => [email, moa, nils].every((one, i) => noticesTo(one).length === counts[i]));
  const letIn = async (one: string, invite: string) => {
    await sql("DELETE FROM login_codes");
    await join(one, invite);
  };
  // The subjects and the first lines of the last emails.
  const last = () =>
    [email, moa, nils].map((one) => {
      const { subject, text } = noticesTo(one).at(-1)!;
      return [subject, text.split("\n")[0]];
    });
  await letIn(moa, await inviteFrom(rita));
  await letIn(nils, await inviteFrom(rita));
  await hasTold(2, 2, 1);

  const hers = [
    "Your passkey in Uhoh is replaced",
    "Someone made a new passkey for you, with an invite and a code that we sent here. Your old ones no longer work.",
  ];
  await letIn(moa, await inviteFrom(rita));
  await hasTold(3, 3, 2);
  assert.deepEqual(last(), [
    [
      "A manager has a new passkey in Uhoh",
      "moa@example.com has a new passkey in Uhoh, after an invite from rita@example.com. The old ones no longer work.",
    ],
    hers,
    [
      "En ansvarig har en ny inloggningsnyckel i Uhoh",
      "moa@example.com har en ny inloggningsnyckel i Uhoh, efter en inbjudan från rita@example.com. De gamla fungerar inte längre.",
    ],
  ]);

  // With an invite from us, as `npm run invite` makes it.
  const ours = newToken();
  await sql(
    "INSERT INTO invites (token_hash, organization, expires) VALUES (?, ?, ?)",
    hash(ours),
    organization,
    Date.now() + 60_000,
  );
  await letIn(moa, ours);
  await hasTold(4, 4, 3);
  const [ritas, moas, nilss] = last();
  assert.deepEqual(moas, hers);
  assert.equal(ritas[0], "We let a manager into Uhoh");
  assert.match(ritas[1], /^moa@example\.com can now log in [^]* We made the invite, /);
  assert.equal(nilss[0], "Vi har släppt in en ansvarig i Uhoh");

  // When there are no more emails that day, she still hears, and so does the one who made the invite.
  server.clearLogs();
  await sql("UPDATE organizations SET told = 98 WHERE id = ?", organization);
  await letIn(moa, await inviteFrom(rita));
  await hasTold(5, 5, 3);
  assert.deepEqual(
    logged("excess_rate_limit_exceeded").map(({ at, manager }) => [at, manager]),
    [["changes", passkeys.get(email)!.manager]],
  );
  await worker.scheduled({ cron: "17 4 * * *" });
  await letIn(moa, await inviteFrom(rita));
  await hasTold(6, 6, 4);

  for (const { text } of [email, moa, nils].flatMap(noticesTo)) {
    assert.ok(text.includes(`${support}\n\nUhoh `));
    assert.doesNotMatch(text, /https?:|[{}?]/);
  }
});

test("letting in, removing and replacing all day doesn't use up the emails", async (t) => {
  await sql("DELETE FROM login_codes");
  const rut = await start("rut@example.com");
  const { organization, email, sealedKeyring } = rut;
  t.after(() => sql("DELETE FROM organizations WHERE id = ?", organization));
  const [siv, tage] = ["siv@example.com", "tage@example.com"];
  const countIs = (told: number) =>
    sql("UPDATE organizations SET told = ? WHERE id = ?", told, organization);
  const hasTold = (...counts: number[]) =>
    waitFor(() => [email, siv, tage].every((one, i) => noticesTo(one).length === counts[i]));
  const refused = () =>
    logged("excess_rate_limit_exceeded").map(({ at, organization }) => `${at} ${organization}`);
  let { publicKey: replaces } = rut.keys;
  const replace = async () => {
    const { publicKey } = await keysFromPhrase(newPhrase());
    const data = { publicKey, sealedKeyring, replaces };
    assert.equal(await statusOf("manager/key", { method: "PUT", ...rut, data }), 204);
    replaces = publicKey;
  };
  const remove = async (one: string) => {
    const path = `manager/managers/${passkeys.get(one)!.manager}`;
    assert.equal(await statusOf(path, { method: "DELETE", ...rut }), 204);
  };

  // Someone new only takes the first 50. After that the one who made the invite hears, and the others don't. They do
  // when one of them is removed.
  server.clearLogs();
  await countIs(48);
  await join(siv, await inviteFrom(rut));
  await hasTold(1, 1, 0);
  await join(tage, await inviteFrom(rut));
  await hasTold(2, 1, 0);
  assert.match(noticesTo(email)[1].text, /has invited tage@example\.com/);
  assert.equal(refused().length, 1);
  await remove(tage);
  await hasTold(3, 2, 1);

  // There are 100 in all. After that only whoever is removed hears, as nobody else would tell them.
  await countIs(98);
  await replace();
  await hasTold(4, 3, 1);
  await replace();
  await waitFor(() => refused().length === 2);
  await remove(siv);
  await hasTold(4, 4, 1);
  assert.match(noticesTo(siv)[3].text, /has removed siv@example\.com/);
  assert.deepEqual(refused(), Array(3).fill(`changes ${organization}`));

  await worker.scheduled({ cron: "17 4 * * *" });
  await replace();
  await hasTold(5, 4, 1);
});

test("the answer doesn't show whether an address is known, and the browser's cookie is as short as it can be", async () => {
  await sql("DELETE FROM login_codes");
  const answerTo = async (email: string) => {
    const data = { email, language: "en", terms: termsDate };
    const response = await call("signup", { method: "POST", data });
    const [cookie, ...rest] = response.headers.getSetCookie();
    assert.equal(rest.length, 0);
    return [response.status, cookie.replace(/=[\w-]{43};/, "=TOKEN;")];
  };
  const answer = await answerTo(bo.email);
  assert.deepEqual(await answerTo("nobody@example.com"), answer);
  assert.deepEqual(answer, [
    204,
    "__Host-browser=TOKEN; Max-Age=600; Path=/; HttpOnly; Secure; SameSite=Strict",
  ]);
});

test("a login ends when nobody uses it, but not while the first key is being printed", async (t) => {
  const cookie = await join("nils@example.com");
  const organization = await organizationOf(cookie);
  t.after(() => sql("DELETE FROM organizations WHERE id = ?", organization));
  type Row = { expires: number; unused_until: number };
  const row = async () =>
    (await sql<Row>("SELECT * FROM sessions WHERE token_hash = ?", hash(cookie.split("=")[1])))[0];
  const unusedFor = (minutes: number) =>
    sql(
      "UPDATE sessions SET unused_until = ? WHERE token_hash = ?",
      Date.now() + UNUSED_LASTS - minutes * 60_000,
      hash(cookie.split("=")[1]),
    );
  const isAnHourFromNow = (time: number) => Math.abs(time - Date.now() - UNUSED_LASTS) < 30_000;

  const first = await row();
  assert.equal(first.unused_until, first.expires);
  const { publicKey } = await keysFromPhrase(newPhrase());
  const sealedKeyring = await seal(publicKey, { old: [] }, contextOf.keyring(organization));
  const data = { publicKey, sealedKeyring, replaces: null };
  assert.equal(await statusOf("manager/key", { method: "PUT", cookie, organization, data }), 204);
  assert.ok(isAnHourFromNow((await row()).unused_until));

  await unusedFor(59);
  const account = await (
    await call("manager/account", { cookie })
  ).json<{ expires: number; unusedUntil: number }>();
  assert.ok(isAnHourFromNow(account.unusedUntil));
  assert.equal(account.expires, first.expires); // but never longer than a day
  assert.ok(isAnHourFromNow((await row()).unused_until));

  // Refused requests don't count as use.
  await unusedFor(59);
  const elsewhere = { cookie, organization: anna.organization };
  assert.equal(await statusOf("manager/account", elsewhere), 409);
  assert.ok(!isAnHourFromNow((await row()).unused_until));

  await unusedFor(61);
  assert.equal(await statusOf("manager/account", { cookie }), 401);
  await worker.scheduled({ cron: "17 4 * * *" });
  assert.equal(await row(), undefined);
});

test("managers see their own logins and can end the others, and only ten last", async (t) => {
  const tove = await start("tove@example.com");
  const { organization, cookie, email } = tove;
  t.after(() => sql("DELETE FROM organizations WHERE id = ?", organization));
  const uffe = await join("uffe@example.com", await inviteFrom(tove)); // a colleague, who must be left alone
  const phone = await logIn(email, "phone");
  type Login = { isThis: boolean; began: number; used: number };
  const listOf = async (cookie: string) =>
    (await call("manager/logins", { cookie })).json<Login[]>();

  const list = await listOf(cookie);
  assert.deepEqual(
    list.map(({ isThis }) => isThis),
    [true, false],
  );
  for (const { began, used, ...rest } of list) {
    assert.deepEqual(Object.keys(rest), ["isThis"]); // nothing that could be used to get in
    assert.ok(Math.abs(began - Date.now()) < 60_000 && Math.abs(used - Date.now()) < 60_000);
  }

  // An old login could be one that somebody found. It mustn't throw out the owner.
  const end = (cookie: string) =>
    statusOf("manager/logins", { method: "DELETE", cookie, organization });
  const loggedInFor = (minutes: number) =>
    sql(
      "UPDATE sessions SET expires = ? WHERE token_hash = ?",
      Date.now() + SESSION_LASTS - minutes * 60_000,
      hash(cookie.split("=")[1]),
    );
  await loggedInFor(31);
  assert.equal(await end(cookie), 403);
  assert.equal((await listOf(phone)).length, 2);
  await loggedInFor(1);
  server.clearLogs();
  assert.equal(await end(cookie), 204);
  assert.equal(logged("authn_logout_others")[0].ended, 1);
  assert.equal(await statusOf("manager/account", { cookie: phone }), 401);
  assert.equal((await listOf(cookie)).length, 1);
  assert.equal((await listOf(uffe)).length, 1);

  // Ten at most. The first to go is the one that has been unused the longest, and never the new one.
  const { manager, passkey } = passkeys.get(email)!;
  for (let minutes = 1; minutes <= 9; minutes++)
    await sql(
      `INSERT INTO sessions (token_hash, manager, passkey, expires, unused_until)
       VALUES (?, ?, ?, ?, ?)`,
      `unused for ${minutes}`,
      manager,
      passkey.id,
      Date.now() + SESSION_LASTS,
      Date.now() + UNUSED_LASTS - minutes * 60_000,
    );
  const eleventh = await logIn(email, "tablet");
  assert.equal((await listOf(eleventh)).length, 10);
  const isLeft = async (hash: string) =>
    (await sql("SELECT 1 FROM sessions WHERE token_hash = ?", hash)).length === 1;
  assert.deepEqual([await isLeft("unused for 9"), await isLeft("unused for 8")], [false, true]);
  assert.equal(await statusOf("manager/account", { cookie }), 200);
});

test("an organization has room for fifty managers and open invites, and no more", async (t) => {
  const stina = await start("stina@example.com");
  const { organization } = stina;
  t.after(() => sql("DELETE FROM organizations WHERE id = ?", organization));
  const invite = () => statusOf("manager/invites", { method: "POST", ...stina });
  const add = (count: number, expires: number) =>
    sql(
      `INSERT INTO invites (token_hash, organization, expires)
       SELECT value, ?, ? FROM json_each(?)`,
      organization,
      expires,
      JSON.stringify(Array.from({ length: count }, newToken)),
    );
  await add(60, 1); // too old to count
  await add(44, Date.now() + 60_000);

  server.clearLogs();
  const statuses = await Promise.all(Array.from({ length: 20 }, invite)); // at once, and still no more than fifty
  assert.equal(statuses.filter((status) => status === 201).length, 5);
  assert.equal(statuses.filter((status) => status === 429).length, 15);
  const lines = logged("excess_rate_limit_exceeded");
  assert.equal(lines.length, 15);
  assert.deepEqual([lines[0].at, lines[0].organization], ["invites", organization]);
  // Each one that is removed leaves room for another.
  const [open] = await (await call("manager/invites", stina)).json<{ id: string }[]>();
  const remove = { method: "DELETE", ...stina };
  assert.equal(await statusOf(`manager/invites/${open.id}`, remove), 204);
  assert.deepEqual([await invite(), await invite()], [201, 429]);
});

test("comments can't fill the database, but what is there can still be handled", async (t) => {
  const rolf = await start("rolf@example.com");
  const { organization } = rolf;
  t.after(() => sql("DELETE FROM organizations WHERE id = ?", organization));
  const { id } = await send(rolf);
  const other = await send(rolf);
  // 12 reports with 1.8 MB each are just over the limit.
  await sql(
    `INSERT INTO reports (id, organization, sealed, sealed_state, written)
     SELECT 'big ' || value, ?, 'x', hex(zeroblob(900000)), 1800000 FROM json_each(?)`,
    organization,
    JSON.stringify(Array.from({ length: 12 }, (_, i) => i)),
  );
  server.clearLogs();
  assert.equal(await change(rolf, id, null), 429);
  const [line] = logged("excess_rate_limit_exceeded");
  assert.deepEqual([line.level, line.at, line.organization], ["error", "comments", organization]);
  assert.equal(await change(rolf, id, randomUUID()), 409); // still the right answer to an old version
  assert.equal((await send(rolf)).status, 204); // new reports have room of their own
  assert.equal(await change(anna, (await send(anna)).id, null), 204); // and so do others

  // Something that doesn't grow is fine, or nothing could be marked as fixed.
  await sql(
    "UPDATE reports SET sealed_state = hex(zeroblob(2000)), written = 4000 WHERE id = ?",
    id,
  );
  assert.equal(await change(rolf, id, null), 204);
  await sql("DELETE FROM reports WHERE id = 'big 0'");
  assert.equal(await change(rolf, other.id, null, true), 204);

  // What counts is as much as there is.
  const counted = await sql(
    `SELECT written, octet_length(sealed_state) + coalesce(octet_length(sealed_note), 0) AS really
     FROM reports WHERE organization = ? AND sealed_state IS NOT NULL`,
    organization,
  );
  assert.equal(counted.length, 13);
  for (const { written, really } of counted) assert.equal(written, really);
});

test("a home counts as one place, whatever address it takes", async () => {
  const minute = () => Math.floor(Date.now() / 60_000);
  const tryFrom = (addresses: string[]) =>
    Promise.all(
      addresses.map((address) =>
        statusOf("challenge", { method: "POST", headers: { "CF-Connecting-IP": address } }),
      ),
    );
  const list = (makeOne: (i: number) => string) =>
    Array.from({ length: 90 }, (_, i) => makeOne(i + 10));

  // The start is the same, however it is written.
  const first = minute();
  server.clearLogs();
  const forms = [
    (i: number) => `2001:db8::${i}`,
    (i: number) => `2001:db8:0:${i}:a:b:c:d`,
    () => "2001:db8:0:ff::",
  ];
  const statuses = await tryFrom(list((i) => forms[i % 3](i)));
  const accepted = statuses.filter((status) => status === 200).length;
  assert.ok(accepted >= 30 && accepted <= 30 * (minute() - first + 1), String(accepted));
  assert.equal(statuses.filter((status) => status === 429).length, 90 - accepted);
  assert.equal(logged("excess_rate_limit_exceeded")[0].at, "login");

  // The neighbors count for themselves, and so does each address with IPv4.
  for (const others of [
    list((i) => `2001:db8:0:${i}00::1`),
    list((i) => `2001:db8::${i}00:a:b:c:d`),
    list((i) => `192.0.2.${i}`),
  ])
    assert.deepEqual([...new Set(await tryFrom(others))], [200]);
});

test("one manager can't keep the server busy for the others", async (t) => {
  const vide = await start("vide@example.com");
  t.after(() => sql("DELETE FROM organizations WHERE id = ?", vide.organization));
  const minute = () => Math.floor(Date.now() / 60_000);
  const first = minute();
  server.clearLogs();
  const statuses = [];
  for (let batch = 0; batch < 13; batch++)
    statuses.push(
      ...(await Promise.all(
        Array.from({ length: 100 }, () => statusOf("manager/logins", { cookie: vide.cookie })),
      )),
    );
  const accepted = statuses.filter((status) => status === 200).length;
  assert.ok(accepted >= 590 && accepted <= 600 * (minute() - first + 1), String(accepted));
  assert.equal(statuses.filter((status) => status === 429).length, 1_300 - accepted);
  assert.equal(logged("excess_rate_limit_exceeded")[0].at, "manager");
  assert.equal(await statusOf("manager/account", { cookie: anna.cookie }), 200);
});

test("the size of the database is in the log each night, and is an error when it gets large", async () => {
  server.clearLogs();
  await worker.scheduled({ cron: "17 4 * * *" });
  const [line] = logged("database_size");
  assert.equal(line.level, "info");
  assert.ok((line.megabytes as number) >= 1 && (line.megabytes as number) < 1_000);

  const errors = mock.method(console, "error", () => {});
  const run = async () => ({ meta: { size_after: 1_000_000_001 } });
  await measure({ DB: { prepare: () => ({ bind: () => ({ run }) }) } } as unknown as Env);
  errors.mock.restore();
  assert.deepEqual(
    errors.mock.calls.map(({ arguments: [text] }) => JSON.parse(text)),
    [{ event: "database_size", megabytes: 1_001 }],
  );
});

test("anyone can write to us, but not use up the emails, and neither page nor log says where it goes", async () => {
  await sql("DELETE FROM messages");
  const data = {
    to: "henric",
    email: "lo@example.com",
    language: "en",
    text: "Hi {name} <b>\n'you'",
  };
  const write = (more?: object) => call("message", { method: "POST", data: { ...data, ...more } });
  const ours = () => emailsTo("henric@example.com");
  const before = ours().length;
  server.clearLogs();

  const answer = await write();
  assert.deepEqual([answer.status, await answer.text()], [204, ""]);
  const { subject, replyTo, text } = ours().at(-1)!;
  assert.equal(subject, `Message to ${people.find(({ id }) => id === data.to)!.name} from Uhoh`);
  assert.equal(replyTo, data.email);
  assert.ok(text.includes(data.text));
  const others = emailsTo("vanja@example.com").length;
  assert.equal((await write({ to: "vanja" })).status, 204);
  assert.equal(emailsTo("vanja@example.com").length, others + 1);
  for (const wrong of [{ to: "vanja@example.com" }, { email: "junk" }, { text: " " }, { more: 1 }])
    assert.equal((await write(wrong)).status, 400);
  assert.equal((await write({ text: "A".repeat(5_001) })).status, 400);
  assert.equal(ours().length, before + 1);

  // They get to know if it didn't go away.
  mailer.code = "E_INTERNAL_SERVER_ERROR";
  assert.equal((await write()).status, 502);
  mailer.code = null;

  // Many at once don't get past the limit either. The next day there is room again.
  await sql("UPDATE messages SET sent = 18");
  const crowd = await Promise.all(Array.from({ length: 5 }, () => write()));
  assert.equal(crowd.filter(({ status }) => status === 204).length, 2);
  assert.equal(crowd.filter(({ status }) => status === 429).length, 3);
  assert.equal(logged("excess_rate_limit_exceeded").length, 3);
  assert.doesNotMatch(JSON.stringify(logged()), /@|Hi/);
  await sql("UPDATE messages SET day = '2020-01-01'");
  assert.equal((await write()).status, 204);
  await worker.scheduled({ cron: "17 4 * * *" });
  assert.deepEqual(await sql("SELECT sent FROM messages"), [{ sent: 1 }]);
});

// The log has to show who tried to get in where. But never an address, what someone wrote, or that a phone was there.
test("each refusal leaves a line, but never one for a phone", async () => {
  const { id } = await send(anna);
  const [me] = await (await call("manager/managers", bo)).json<{ id: string }[]>();
  const by = { manager: me.id, organization: bo.organization };
  const foreign = { "Sec-Fetch-Site": "cross-site", Origin: "https://evil.example" };
  const one = "/api/manager/reports/:id";
  type Line = [event: string, status: number, method: string, route: string, who?: object];
  const cases: [...Parameters<typeof statusOf>, Line][] = [
    ["manager/reports", {}, ["authz_fail", 401, "GET", "/api/manager/reports"]],
    [`manager/reports/${id}`, { method: "PUT" }, ["authz_fail", 401, "PUT", one]],
    [
      "manager/reports",
      { ...bo, organization: anna.organization },
      ["authz_fail", 409, "GET", "/api/manager/reports", by],
    ],
    [
      `manager/managers/${me.id}`,
      { ...bo, method: "DELETE" },
      ["authz_fail", 403, "DELETE", "/api/manager/managers/:id", by],
    ],
    [
      "manager/reports?after=junk",
      bo,
      ["input_validation_fail", 400, "GET", "/api/manager/reports", by],
    ],
    [
      "session",
      { method: "DELETE", headers: foreign },
      ["authz_fail", 403, "DELETE", "/api/session"],
    ],
    [
      "session",
      { method: "DELETE", scheme: "http" },
      ["authz_fail", 403, "DELETE", "/api/session"],
    ],
    [
      "signup",
      { method: "POST", data: { email: "junk" } },
      ["input_validation_fail", 400, "POST", "/api/signup"],
    ],
    [
      "invite",
      { method: "POST", data: { email: bo.email, language: "en", invite: newToken() } },
      ["authz_fail", 404, "POST", "/api/invite"],
    ],
    [
      "manager/customer",
      { ...bo, method: "PUT", data: { customer: "A".repeat(300_000) } },
      ["input_validation_fail", 413, "PUT", "/api/manager/customer"],
    ],
  ];
  for (const [path, options, [event, status, method, route, who = {}]] of cases) {
    server.clearLogs();
    assert.equal(await statusOf(path, options), status, path);
    assert.deepEqual(logged(), [{ level: "warn", event, status, method, route, ...who }], path);
  }
  // Another organization's report, with everything else right.
  server.clearLogs();
  assert.equal(await change(bo, id, null), 409);
  assert.equal(await removeReport(bo, id, null), 409);
  assert.deepEqual(
    logged("authz_fail").map(({ status, organization }) => [status, organization]),
    [
      [409, bo.organization],
      [409, bo.organization],
    ],
  );

  server.clearLogs();
  const { organization } = anna;
  for (const [path, method] of [
    ["notes", "POST"],
    ["report", "PUT"],
  ]) {
    assert.equal(await statusOf(path, { method, data: { organization } }), 400, path);
    assert.equal(
      await statusOf(path, { method, data: "A".repeat(300_000) as unknown as object }),
      413,
      path,
    );
    assert.equal(await statusOf(path, { method, scheme: "http" }), 403, path);
    assert.equal(await statusOf(path, { method, headers: foreign }), 403, path);
  }
  assert.equal((await seenWith({ organization, keys: bo.keys })).status, 404);
  assert.equal((await send({ organization, keys: bo.keys })).status, 404);
  assert.equal((await send(anna)).status, 204);
  assert.deepEqual(logged(), []);
});

test("the log says who did what, with IDs and nothing else", async (t) => {
  await sql("DELETE FROM login_codes");
  server.clearLogs();
  const sven = await start("sven@example.com");
  const { organization, email } = sven;
  t.after(() => sql("DELETE FROM organizations WHERE id = ?", organization));
  const { manager, expires } = await (
    await call("manager/account", sven)
  ).json<{ manager: string; expires: number }>();
  await join("tyra@example.com", await inviteFrom(sven));
  const tyra = passkeys.get("tyra@example.com")!.manager;
  await inviteFrom(sven);
  const [open] = await (await call("manager/invites", sven)).json<{ id: string }[]>();
  await statusOf(`manager/invites/${open.id}`, { method: "DELETE", ...sven });
  await sql("DELETE FROM login_codes");
  await join("tyra@example.com", await inviteFrom(sven)); // she has lost her passkey
  const { id } = await send(sven);
  await change(sven, id, null);
  const [{ version }] = await sql<{ version: string }>(
    "SELECT version FROM reports WHERE id = ?",
    id,
  );
  await removeReport(sven, id, version);
  const data = { customer: await sealedCustomer };
  await statusOf("manager/customer", { method: "PUT", ...sven, data });
  const second = newPasskey();
  await addPasskey(email, sven, second);
  await statusOf(`manager/passkeys/${second.id}`, { method: "DELETE", ...sven });
  await statusOf(`manager/managers/${tyra}`, { method: "DELETE", ...sven });
  await typeCode(email, "99999999");
  await tryLogIn(email, { lie: { flags: 0 } });
  await statusOf("session", { method: "DELETE", ...sven, data: { manager, expires } });
  await ask("nobody@example.com");
  await waitFor(() => logged("authn_code_sent").length === 4);
  await ask("nobody@example.com"); // too soon
  await waitFor(() => logged("authn_code_refused").length);
  const by = { manager, organization };
  const hers = { manager: tyra, organization };

  const lines = server
    .getLogs()
    .filter(({ message }) => message.startsWith("{"))
    .map(({ message }) => JSON.parse(message));
  assert.deepEqual(
    lines.sort((a, b) => a.event.localeCompare(b.event)),
    [
      { event: "authn_code_fail", ...by },
      { event: "authn_code_refused" },
      { event: "authn_code_sent" },
      { event: "authn_code_sent" },
      { event: "authn_code_sent", ...hers },
      { event: "authn_code_sent" },
      { event: "authn_login_fail", ...by },
      { event: "authn_login_success", ...by },
      { event: "authn_login_success", ...hers },
      { event: "authn_login_success", ...hers },
      { event: "authn_logout", manager },
      { event: "customer_changed", ...by },
      { event: "invite_created", ...by },
      { event: "invite_created", ...by },
      { event: "invite_created", ...by },
      { event: "invite_removed", ...by },
      { event: "key_created", ...by },
      { event: "key_created", ...by }, // `start` sends it twice
      { event: "organization_created", ...by },
      { event: "passkey_added", ...by },
      { event: "passkey_removed", ...by },
      { event: "passkeys_replaced", ...hers },
      { event: "report_changed", ...by },
      { event: "report_deleted", ...by, count: 1 },
      { event: "user_created", ...hers },
      { event: "user_deleted", ...by, removed: tyra },
    ],
  );
});
