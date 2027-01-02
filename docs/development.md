# Development

How Uhoh is built, for those who change the code. How to start it is in the [README](../README.md#get-started).

## Where things are

- `messages/`: all text, in one file for each language. Its [README](../messages/README.md) says how to write, and what is behind each claim
- `i18n/`: tells next-intl which language a page is in, and stops the build if a text is missing
- `app/`: the pages. `[locale]/page.tsx` is the order of the sections on the start page, `[locale]/layout.tsx` the fonts and the text for search engines, `[locale]/error.tsx` what shows if a page breaks, and `globals.css` the colors, sizes and shared styles
- `sections/`: the parts of the start page. `Document.tsx` is the page for the terms, the GDPR agreement, what we save and accessibility, and `Frame.tsx` puts the header and the footer around those, the start page, and where people sign up and log in
- `components/`: the smaller pieces that several parts share
- `widget/` and `manager/`: the product, see below
- `lib/`: code that several parts share, with nothing to show. The pages use all of it, and the server some. `seal.ts` is the lock, `phrase.ts` the twelve words, `sticker.ts` the link in the QR code and where it leads, `passkey.ts` what the browser does to make and use a passkey, `session.ts` how long a login lasts, `clock.ts` what time it is by the server's clock, `day.ts` which day a report gets, `fields.ts` what people may write in a field, and `company.ts` our addresses, who we are and which terms apply
- `server/`: the server, see below
- `browser/`: tests that click through the pages, see [below](#tests-in-a-browser)
- `public/`: the drawings, the flags, the lines under headings and the portraits. `share.png` shows when someone shares a link. `_headers` has the security headers of the site
- `scripts/`: `lock-pages.ts` runs after each build, so pages only run our own code, and `add-licenses.ts` puts the licenses of what we build on in `/licenses.txt`. `check-company.ts` and `check-version.ts` run before publishing. `compare-site.ts` compares the live site with this code. `draw-share.ts` makes the picture for shared links
- `wrangler.jsonc`: the settings of the server at Cloudflare
- `infra/`: the domain, the email, the database and the alerts at Cloudflare, and bunny.net, see [Infrastructure as code](../README.md#infrastructure-as-code)
- `drawings/`: the scripts that make the pictures, and the logo in the README. Its [README](../drawings/README.md) says how to redraw them
- `docs/`: this page, and [security](security.md), with who may do what, what we save and what someone gets who breaks in
- `.github/`: runs `npm run lint`, `npm test` and `npm run test:browser` on GitHub each time code is pushed to main and in each pull request, and looks for new versions of what we use

Each part has its own styles next to it, in a `.module.css` file with the same name. They can't affect anything else on the page.

## Languages

Each page has an address for each language: `/sv/privacy` and `/en/privacy`. The flags in the header switch between them.

Without a language in the address, as in `/privacy`, people get the first one of ours that their browser asks for, or else English. The stickers and the invites have such addresses, so one sticker fits everyone. `server/pages.ts` answers them directly, without sending people on to another address: some iPhones may then lose what comes after `#`, which is the key. With `npm run dev`, `next.config.ts` does the same in a simpler way.

We save no language, except the one that a manager last logged in with. Their emails come in that one.

To add a language, say Finnish:

1. Copy `messages/en.json` to `messages/fi.json` and translate it. `everyone` under Cards names all the languages, so change that one in every file, and the README too.
2. Add it to `lib/languages.ts`, and to the imports in `server/mail.ts`.
3. Draw a flag, and add it in `sections/Header.tsx`.
4. Add its words to `messages/messages.test.ts` and `lib/fields.test.ts`, which check what the texts have to say and may never say. The print of the agreement changes too, as it covers all languages.

`npm test` says if a text is missing in one of the files, and `npm run deploy` stops if it does. The words after `t(` in the code are the names in the files: `t("sent.button")` in the widget is `Report.sent.button`. If such a name shows on the screen, no file has that text.

## The report widget

`<Report />` from `widget/` is the product: what to know first, what you have noticed, how bad it could get, where it is and if it can wait. It brings its own card and logic, so it works anywhere. Its text comes from `<BrowserText>` around it. It takes no photos: they can show who took them. On the start page and at `/report` it is a demo. With a real code, as in `/report#7K4M-92XF.…`, it sends for real.

- `Scanned.tsx`: reads the QR code, and picks the demo or the real thing. Once a real report is sent, it leaves an empty tab when people look at something else
- `Report.tsx`: the screens, in order. What is on them has files of its own, such as `Danger.tsx` and `Place.tsx`. `Before.tsx` comes first, and nobody gets past it without ticking that they have read it. `Stop.tsx` says where to turn with what isn't for Uhoh, and `lib/risks.ts` which answers lead there
- `DemoReport.tsx`: the same widget, which only pretends to send. All it adds is a hint under it, and `npm test` says if the two could look different
- `Fixed.tsx`: what has been fixed, under the widget at `/report`. It shows only the lines that the managers wrote for everyone
- `Counts.tsx`: how many reports are open, fixed and deleted, above that
- `useReport.ts`: what happens at each tap, and the list of what is sent. The last screen shows that same list, so nothing can be sent that people haven't seen, apart from a new day if it has been open since yesterday
- `send.ts`: locks the report and sends it. To see what it says without an answer, turn off the network before you press Send

## The manager's page

`<Inside />` from `manager/` is where the managers work: a list of reports with search and filters, the chosen one beside it, and the settings. They can comment, mark a problem as fixed, write a public note about it, and delete a report. It is a tool, so it has no drawings. The real one is at `/manager`. The demo is at `/manager/demo`, and gets what the demo widget sends in the same browser.

The first steps are at the top of the folder:

- `SignUp.tsx`: where anyone starts for free, at `/signup`. It asks for an email address, who the organization is, with a contact person, and a yes to the terms
- `Join.tsx`: the steps from there, which are the same with an invite: a code by email, and then a passkey. `Login.tsx` is the button for those who have one. `StillThere.tsx` asks if anyone is there, before a login ends
- `Account.tsx` and `useAccount.ts` handle login, session expiry and logout. `tabs.ts` tells other tabs when the shared login changes
- `Inside.tsx`: what they get to when they are in, with the menu. It shows the reports or the settings
- `NewTerms.tsx`: asks for a yes above it all, when the terms have changed since someone there accepted them

The rest is in folders:

- `reports/`: `Manager.tsx` is the reports, and `Controls.tsx` the tabs and the filters. `ReportList.tsx` is the list, and `ReportDetails.tsx` the chosen report. `Choose.tsx` is for deleting many at once. `useReports.ts` has the real reports, which are opened here and nowhere else
- `key/`: `keys.ts` is the organization's key, on this device and on paper, and `useKeys.ts` is what the page does with it. `NewKey.tsx` shows the words of a new one, and asks for one of them from the paper. `ReplaceKey.tsx` is for when the old one is there, and `LostKey.tsx` for when it is gone, also for those who can't get in
- `settings/`: `Settings.tsx` has the sticker to print, who the managers are and the open invites (`Managers.tsx`), what you log in with (`Passkeys.tsx`) and where (`Logins.tsx`), who the organization is (`Customer.tsx`), and making a new key. `SaveReports.tsx` puts all reports in a file, and `Leave.tsx` deletes everything. `server.ts` is what they ask our server
- `demo/`: the same `<Inside />`, with a hint above it. `data.ts` is what it starts with, `useDemo.ts` saves the changes in the visitor's own browser, and `server.ts` answers instead of our server. So no emails go out, and it makes no real passkey. `npm test` says if the two could look different. To make a new key there with the old one, type the words in `data.ts`
- `shared/`: what the others are built from, such as fields, buttons and cards. `Page.tsx` is what is around every page for those who are in: the bar at the top with the menu, and the same footer as on the site, with fewer links. Whoever isn't in yet gets the header and the footer of the site, from `sections/Frame.tsx`

An email address can only belong to one organization.

## The server

It receives locked reports, and gives them to the managers who can open them.

- `index.ts`: puts the rest together
- `pages.ts`: shows the pages, in the visitor's language
- `phone.ts`: what everyone with the sticker can do. `login.ts`, `logins.ts`, `passkeys.ts`, `account.ts`, `managers.ts` and `reports.ts` are for managers
- `join.ts`: the two ways to become a manager, by signing up or with an invite. `codes.ts`: the codes that we email for it, and how many
- `webauthn.ts`: checks what a passkey has signed
- `changes.ts`: emails all managers at once when someone new joins, one of them comes back with an invite or is removed, or the key is replaced
- `check.ts`: what each thing that comes in must look like
- `sql.ts`: how every question to the database is asked, so that nothing that comes in can change it
- `secrets.ts`: hashes, and the little that the server locks with its own secret. `contacts.ts`: the managers' addresses, which is most of it. `relock.ts` moves it all when the secret is replaced
- `nightly.ts`: gives the managers the new reports, and emails them about that, or asks them to accept new terms. It also removes what is old, and on Mondays it counts how many reports are open, fixed and deleted, for everyone with the sticker. Once a day: what shows the minute after a report could tell who sent it
- `urgent.ts`: emails them at once about a report that can't wait, when whoever sent it has chosen that
- `message.ts`: sends us what people write in the form on the start page. The addresses are secrets, `INBOX_HENRIC` and `INBOX_VANJA`
- `terms.ts`: which terms an organization has accepted, and when. `day.ts`: which day it is in UTC, for what the server saves
- `mail.ts` and `log.ts`: the emails, and one line for each thing worth knowing
- `env.ts`: the types of what the server gets from Cloudflare, and of who is logged in
- `migrations/`: every column in the database. To change one, add a file. Never edit an old one after publishing
- `scripts/`: what `npm run invite`, `npm run logout` and `npm run customers` do. `secret.ts` makes the server's secret, with a copy that only our words on paper open. `prepare.ts` makes the secret and the database on your own computer, before the server starts
- `tests/`: what `npm test` tries, together with `messages/messages.test.ts`, `drawings/logo.test.ts`, `infra/bunny.test.ts`, `infra/cloudflare.test.ts`, `widget/demo.test.ts`, `lib/fields.test.ts`, `manager/settings/csv.test.ts`, `manager/shared/customer.test.ts` and `manager/demo/demo.test.ts`. `rules.test.ts` compares the server with what [security](security.md#who-may-do-what) says. `helpers.ts` is what they share, and `newPasskey.ts` does what a phone does with a passkey

## Tests in a browser

`npm run test:browser` builds the site and clicks through it with [Playwright](https://playwright.dev), in the engines of Chrome, Safari and Firefox: on a computer, an Android phone and an iPhone. Get the browsers first, with `npx playwright install --with-deps --only-shell chromium webkit firefox`, and again when Playwright has a new version.

- `pages.test.ts`: opens every page in each language, and checks that nothing is wider than the window, and that the picture for shared links has our latest drawings
- `report.test.ts`: the widget, in the demo
- `manager.test.ts`: the reports and the settings, in the manager's demo
- `real.test.ts`: the real thing, with two managers and a phone: from signing up to a report the next morning, and invites
- `loading.test.ts`: that nothing moves while a page loads, and what shows when something is slow or never comes
- `accessibility.test.ts`: every page and most steps once more, for people with disabilities: on a narrow screen, and with more space in the text. It also tries a few pages with only the keyboard, and checks what those who can't see the page hear, and that what is chosen shows without our colors
- `fixtures.ts`: starts our own server with an empty database, so the tests never touch the one you use, and no emails go out. It also plays the people and their devices. An error in the browser fails the test, even if nothing shows on the page
- `helpers.ts`: what people do on the pages

They find buttons and fields by the names of their texts in `messages/`, so new words don't break them. They also check the pages against the rules of [WCAG 2.2](https://www.w3.org/TR/WCAG22/), level AA, for people who can't see well or don't use a mouse. That finds what a machine can find, which isn't everything. So after a bigger change, go through it with only the keyboard and with a screen reader too, and change `accessibilityDate` in `lib/company.ts`. The page at `/accessibility` says what we have and haven't tried.

If a test fails, `test-results/` has a picture of the page. On GitHub there is a recording too, for a week, under the run: open its `trace.zip` with `npx playwright show-trace`. For a recording on your own computer, add `-- --trace retain-on-failure`. To run only a few, name them: `npx playwright test report --config browser --project iphone` tries what you last built.

Playwright's Safari and iPhone are Safari's engine on Linux, not the real thing, so try bigger changes on a real iPhone too. In Chrome's engine, the browser itself plays a device that makes passkeys. In the others, Playwright answers in its place.

## Good to know

- **Plain files.** All pages are built in advance, so what needs a Next.js server doesn't work: no server actions, no resizing of images, and headers go in `public/_headers`.
- **Server and browser.** Of our own code, only the files with `"use client"` at the top, and what they import, run in the browser: the menu, the language links, the form on the start page, what shows if a page breaks, the widget and the manager's page. `components/BrowserText.tsx` gives them only the parts of `messages/` that they need, so the rest stays out of the browser. Keep it that way.
- **A new headline.** Measure `--letters` in `sections/Hero.module.css` again, so the drawing stays as wide as the text.
- **Many reports.** The manager's page reads 50 reports at a time. CSV exports read the list afresh and stop if it changes between pages. Phones read 100 public notes at a time and keep the latest five. Both open at most eight records together.
- **Imports.** `@/` is the project folder: `@/components/Button`. In `lib/` and `server/`, which also run without Next.js, write the whole path: `../lib/seal.ts`.
- **Buttons.** Whatever looks like a button is `components/Button.tsx`, with the height `--control` in `app/globals.css`. Answers, tabs, menu items and rows in the list have styles of their own. The logo, the flags and the small buttons follow `--header-item`, which some parts set for themselves.
- **Browsers.** `browserslist` in `package.json` is the Next.js default plus Safari on iPhone. Without it, the build leaves out styles that only iPhones need.
- **Files to skip.** Stylelint and Prettier skip what `.gitignore` lists. ESLint has a list of its own.
- **ESLint 10.** `overrides` in `package.json` lets npm install it. Three plugins that Next.js brings along work with it, but still only list version 9.
- **ws 8.23.4.** Also in `overrides`. Wrangler brings it along, but asks for 8.23.1, which has [a known hole](https://github.com/advisories/GHSA-rx28-c24h-x234). Take the line away when wrangler has a newer one.
- **TypeScript.** The build and Node.js take the types away when the code runs, so the scripts and the tests start as they are. `npm run lint` checks the types, and the names of most texts too. Version 7 doesn't fit the Next.js lint rules yet: they need a version below 6.1. Switch when they do, and take `ignore` out of `.github/dependabot.yml`.
