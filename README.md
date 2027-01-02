<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="drawings/logo-dark.svg" />
    <img src="drawings/logo.svg" alt="Uhoh" width="240" />
  </picture>
</p>

<p align="center"><b>No name, no blame.</b></p>

<p align="center">
  <a href="#infrastructure">Infrastructure</a> ·
  <a href="#anonymity">Anonymity</a> ·
  <a href="docs/security.md">Security</a> ·
  <a href="#get-started">Get&nbsp;started</a> ·
  <a href="docs/development.md">Development</a>
</p>

Uhoh is for the small things that go well today, but maybe not tomorrow, and that people otherwise only tell a coworker: the shortcut everyone has started taking, or the tape that was only meant to be temporary. People scan a sticker and report it without giving their name. Managers get the reports the next morning, or at once if it can't wait, and fix it. Whoever answers that someone could get badly hurt, or that something has already happened, can't send the report: the page says where to turn instead. Uhoh doesn't replace the system for accidents, or a whistleblowing channel.

This is the site, the service behind it, and the demos of both.

Everything is in Swedish and English: see [how to add another](docs/development.md#languages).

## Infrastructure

Cloudflare runs the site and the server, and sends the emails. The phones that report go through bunny.net, so that we and Cloudflare never get their internet address: see [Anonymity](#anonymity). We have no servers of our own.

```mermaid
---
config: { flowchart: { wrappingWidth: 320 } }
---
flowchart TB
  %% The bottom right corner stays empty: GitHub puts its buttons there.
  phone["Phone<br/>locks the report"]
  between["bunny.net<br/>takes out the phone's address"]
  server["Cloudflare<br/>runs the site and the server"]
  email["Cloudflare<br/>emails the managers"]
  manager["Manager<br/>opens the report"]
  database[("Database<br/>at Cloudflare, in the EU")]

  phone --> between --> server
  server -->|something is new| email --> manager
  server -->|locked report| manager
  server <--> database
```

| Part                            | Where                                                                           | What it does                                                                                                                                                                     | What it can see                                                                                                                                                                                                                                                                                 |
| ------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Between the phones and the site | [bunny.net](https://bunny.net), at places in the EU                             | Passes on what the phones ask for and send, without their internet address. Keeps no log                                                                                         | The phones' internet addresses. For each report: which organization it is for, the day, and if it can wait. Never what it says                                                                                                                                                                  |
| The site and the server         | One [Worker](https://developers.cloudflare.com/workers/) at Cloudflare          | Shows the pages and takes in the reports. It gives the managers the new reports early each morning, or at once if they can't wait, emails them about it, and deletes what is old | The internet addresses of those who visit the site, but not of the phones that report. The managers' email addresses, and what people write to us in the form on the start page. For each report: which organization it is for, the day, if it can wait, and if it is fixed. Never what it says |
| The database                    | [D1](https://developers.cloudflare.com/d1/) at Cloudflare, in the EU            | Holds everything we save, with copies for 30 days                                                                                                                                | Locked text, random IDs, counts and some times: see [What we save](docs/security.md#what-we-save)                                                                                                                                                                                               |
| Email                           | [Email Sending](https://developers.cloudflare.com/email-service/) at Cloudflare | Sends codes and news to the managers, and what people write in the form on the start page to us                                                                                  | The addresses, and what the emails say. Those to the managers tell that something is new or can't wait, and never what                                                                                                                                                                          |

From the sticker to the manager:

1. The sticker is a link to `go.uhoh.app`, which is at bunny.net. After `#` it has a key that can only lock. Browsers leave out that part when they ask for a page.
2. The phone gets the page, locks the report with that key, and sends it. bunny.net passes everything on, without the phone's address.
3. The server sees which organization the report is for, but can't read it, and saves it.
4. The next morning the managers get all new reports at the same time, and an email. It says that something is new, but not what. If whoever reports says that it can't wait, they get both at once.
5. A manager logs in with a passkey, and the browser opens the reports. That takes the twelve words that only the managers have, on paper.

So the server never gets a report that it can read, or the address of the phone that sent it. But whoever takes over our account at Cloudflare or bunny.net could change the page itself. [Security](docs/security.md) says what someone gets who breaks in, and how to [check the site yourself](docs/security.md#check-it-yourself).

What people email us goes through Cloudflare to our own mailboxes. When the site is built, the packages come from npm and the fonts from Google, but those who visit never contact them.

### Infrastructure as code

`infra/` has the domain, the email, the database and the alerts at Cloudflare, and all of bunny.net, as [OpenTofu](https://opentofu.org) files, which also say why most settings are as they are. `bunny.tf` is what keeps the phones anonymous: no log, only places in the EU, and the phone's address taken out. `npm test` stops if any of that is missing. `tofu plan` says if what is there differs from the files, and `tofu apply` puts it right. `tofu destroy` refuses to take the domain and the database away, unless you add `-var down=true`. Then all that is saved goes too, for good. `wrangler.jsonc` has the server itself, and `npm run deploy` publishes it.

The files show how we want it to be. They can't prove how it is right now: [Check it yourself](docs/security.md#check-it-yourself) says what can be seen from outside.

### Your own version

Take a domain and an account of your own, with Cloudflare's paid plan: without it, [only addresses that you have verified](https://developers.cloudflare.com/email-service/platform/limits/#verified-destination-addresses) get any email.

1. **Your domain** goes in `SITE`, `SENDER` and `routes` in `wrangler.jsonc`, in `site`, `stickerSite` and `email` in `lib/company.ts`, and as the default of `domain` in `infra/main.tf`. `stickerSite` is what keeps the phones anonymous: it has to be your address at bunny.net. Otherwise the stickers lead straight to Cloudflare, which logs the address of each phone.
2. **Who you are** goes in `lib/people.ts`, with a text under `People` in `messages/`, a picture in `sections/People.tsx` and a secret for each, such as `INBOX_ANNA`, under `required` in `wrangler.jsonc`. The tests in `server/tests/` and `browser/` name us too. [License](#license) says what else has to be your own.
3. **Your twelve words** come before any secret: see [Get started](#get-started) about `lib/customersKey.ts`. With our key, only we could open the list of your customers and your copy of `SECRET`.
4. **The infrastructure.** First change `to_us` in `infra/email.tf`: it gives the email to us to a small Worker of our own, `uhoh-mailbox`, which only sends it on to our mailboxes. Put your values in `infra/terraform.tfvars`, and your keys in `CLOUDFLARE_API_TOKEN` and `BUNNYNET_API_KEY`. Git ignores that file, and the one where OpenTofu saves what it has built. Run `tofu init` and `tofu apply` in `infra/`. It shows the ID of the database, which goes in `wrangler.jsonc`.
5. **The secrets** go in with `npx wrangler secret put` and the name. `server/scripts/secret.ts` makes `SECRET`. The others are where the form on the start page sends messages.

```
account = "the ID of your account"
mailbox = ["you@example.com"]
```

## Anonymity

Nothing that is saved shows who reported: not to the managers, not to us, and not to those who run our servers. But a few things [can still give someone away](#what-can-still-give-someone-away), and we want everyone to know them.

A report has no name and takes no login. It holds the day, but not the time, and it is locked before it leaves the phone. All that goes along unlocked is a random ID, which organization it is for and with which key it is locked, the day, and if it can wait. Three more things keep whoever sent it anonymous:

1. **Someone in between.** The phones go through [bunny.net](https://bunny.net), a company in Slovenia. It passes everything on without the phone's address, and keeps no log. It sees the address, but the report is locked. Cloudflare and we get the report, but not the address. So nobody has both.
2. **The next morning, all at once.** A new report doesn't show to the managers until the email about it comes. Otherwise someone who keeps looking could see when it came in. The day is in it too, and begins at four in the morning: a new date at midnight would show that it came from the night shift. But some problems can't wait. So whoever reports has to choose, and can have it sent at once: see [what that can show](#what-can-still-give-someone-away).
3. **Your own phone, with wifi off and no VPN.** Whoever runs the workplace's wifi or VPN can see which phones open Uhoh, and so can a workplace on the phones it has given out. So the page asks those with something sensitive to use their own, without wifi or VPN. The sticker doesn't say it, but the managers are asked to tell people, and when the page shows, the wifi has already seen where the phone went. No page can turn wifi off. So whoever scanned with wifi on is asked to close the page and wait a few days. Then the report isn't from the day when the wifi saw them, or the day after.

```mermaid
---
config: { flowchart: { wrappingWidth: 320 } }
---
flowchart TB
  %% The bottom right corner stays empty: GitHub puts its buttons there.
  phone["Phone<br/>locks the report"]
  between["bunny.net<br/>sees the address, but not the report"]
  server["Cloudflare and we<br/>get the locked report, but not the address"]
  manager["Managers<br/>open the report"]

  phone --> between --> server --> manager
  classDef yellow fill:#ffda16,stroke:#16141a,color:#16141a
  class between yellow
```

So nothing that we, bunny.net or Cloudflare save shows who sent a report: not to us, not to someone who breaks in, and not to someone who makes us hand over all we have. For a month it shows [when the report came](#what-can-still-give-someone-away), though.

The code is open, and anyone can [check the page](docs/security.md#check-it-yourself) that the phones get.

### What can still give someone away

This is what we know of. Most of it is up to people, and all we can do is ask:

- **What they write.** If nobody else could have noticed it, someone may guess who it was. The language can show it too, and so can the way they write.
- **How few they are.** The managers see which day it was. If only three people work there, that can be enough.
- **Sending it at once.** The managers then see when the report came, and so does the email to them, which stays in their mailboxes and for a month in Cloudflare's log of our emails. They may remember who was there. If the phone was on the workplace's wifi, its log can show who opened Uhoh right then, also if they turned wifi off before they sent it. The page says so before anyone chooses, and nothing is chosen for them. But a small problem can get worse overnight, so we let them choose.
- **The count.** Everyone who scans the sticker sees how many reports are open, fixed and deleted, so that it shows if problems are left as they are. If it grows by one, and only one person was seen at the sticker that week, someone may guess who it was. So it only changes on Monday mornings, and never shows which day a report came or what it says.
- **Being seen.** Someone may see who scans the sticker. So we ask the managers to put it up in several places, where people can scan it in peace.
- **The workplace's wifi or VPN.** It can show who opened Uhoh, and when. How much was sent can also show that it was a report, but not what it says. The sticker doesn't warn about it, so whoever scans with wifi on has been seen once before the page can ask them to wait.
- **An open tab.** A phone can load a page again by itself, when someone comes back to the browser, and it may be on the workplace's wifi then. So once a report is sent, the page leaves an empty tab as soon as people look at something else. Not if they looked away before it was sent, until they have been back and seen that it was, and not if they open another of our pages from there. We have tried that in the engines of Chrome, Safari and Firefox, but not on a real iPhone yet. Before the report is sent, all the page can do is to ask those who want to wait to close it.
- **A phone or computer from work.** It can show that too, and [some programs](https://www.eff.org/deeplinks/2020/06/inside-invasive-secretive-bossware-tracking-workers) also show what is typed. So the page asks people to use their own.
- **A link.** With Microsoft Defender, a workplace sees [who opened a link in Outlook or Teams, and when](https://learn.microsoft.com/en-us/defender-xdr/advanced-hunting-urlclickevents-table), on their own phone too, and an intranet can show who looked at a page. So the managers get a sticker to print, and no link to send. But whoever scans it has the link in their browser, and can send it on. So the page asks whoever got one to wait a few days and scan the sticker instead.
- **A sticker or link that isn't the same for everyone.** A manager could sign up several organizations and give each person a link of their own. Then the report shows whose link it was. Or they could make a QR code that goes through an address of theirs first, which can save the phone's address and when it was. Someone else could also put a sticker of their own on top of ours, and get the reports. Neither we nor the page can notice any of it. But two things show on the phone. The QR code should lead straight to `go.uhoh.app`: many phones show that before they open it. And before anything is sent, the page shows the ID of the organization that gets it, after "To". It should be the same for everyone at work. The page asks people to scan the sticker, and says that a link from the organization can show that they opened it. The start page and the privacy page say that the sticker should be the same for everyone.
- **A new key.** When a manager makes one, the old stickers stop working. The next morning, the reports from before and after can be told apart, as they are locked with different keys. So a manager who makes one at a chosen time sees which came before it and which after. But all managers get an email about it, and it takes new stickers each time. Filling the list with junk shows the same, as nothing more gets in after that. But it takes thousands of reports, and all managers see them the next morning.
- **A translation.** A browser that translates the page sends what is on it to whoever does that, such as Google. So what people write is marked as not to be translated.
- **The phone itself.** The browser remembers that someone opened Uhoh, and when, as it does with every page. It may also show on their other devices. Nothing of what they wrote is left once the page says that it is sent.

Three things are up to us:

- **The copies of the database.** We can set it back to any minute of the last 30 days, in case something breaks. So whoever gets into our account at Cloudflare can see when each report came in. That doesn't show who sent it, unless they have something else to compare with, such as a camera by the sticker. Or if the same phone was at `uhoh.app` just before: that doesn't go through bunny.net, so [Cloudflare's log](docs/security.md#what-cloudflare-keeps) has its address. The managers can see neither.
- **What bunny.net says about the phone.** With each request, Cloudflare and our server [get to know](https://bunny.net/docs/cdn/request-headers-to-origin) the country, the region, the language, if it is a phone, and [how its browser connects](https://bunny.net/docs/cdn/security/ja4-fingerprinting), which is much the same for everyone with that browser. We take out the address and the name of the browser, but bunny.net doesn't let us take out the rest. Nobody saves it. Our server only reads the language, to show the page in it. Its log of requests is off, and Cloudflare [only logs such headers](https://developers.cloudflare.com/logs/logpush/logpush-job/custom-fields/) for those who set that up.
- **Error reports to Cloudflare.** Cloudflare can ask browsers to [tell it when something goes wrong](https://developers.cloudflare.com/network-error-logging/). Chrome does, for example when a report doesn't get through. That comes straight from the phone, and not through bunny.net. So Cloudflare would see the phone's address and when it was, but not what the report says. It says that it never logs the address, but nobody outside can check that. So we have turned this off, and `npm run compare` stops if it is ever on. There is more in [Security](docs/security.md#what-cloudflare-keeps).

### How we know

We checked this from 29 December 2026 to 1 January 2027:

| What we say                                                                   | How we know                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| It takes someone in between                                                   | Cloudflare keeps every visit [for at least 31 days, on every plan](https://developers.cloudflare.com/changelog/post/2026-10-02-30-days-analytics-on-every-plan/), and [we can't turn it off](docs/security.md#what-cloudflare-keeps)                                                                                                                                                                                                                  |
| bunny.net keeps no log                                                        | It only has one [for sites that have it on](https://bunny.net/docs/cdn/logging), and ours is off. [Its GDPR page](https://bunny.net/gdpr/) says that the customer decides if anything is stored, and that it normally keeps nothing that shows who a visitor is. Our agreement with them, from 29 December 2026, says that raw logs are only in memory, for 20–30 seconds, and that nothing is kept after that                                        |
| It is off, and not only made anonymous                                        | Made anonymous, it only hides the addresses [when someone reads it](https://bunny.net/docs/cdn/logging)                                                                                                                                                                                                                                                                                                                                               |
| Its firewall doesn't log the phones either                                    | Bunny Shield has [a log of its own](https://bunny.net/docs/shield/metrics), with addresses, for three days. But it has to be [set up first](https://bunny.net/docs/shield/quickstart), and we don't use it                                                                                                                                                                                                                                            |
| Cloudflare and we don't get the phone's address                               | Cloudflare only sees who connects to it, and that is bunny.net. bunny.net would [pass the address on](https://bunny.net/docs/cdn/request-headers-to-origin), but a rule of ours takes it out                                                                                                                                                                                                                                                          |
| The address stays in the EU                                                   | Everything goes [through places in the EU](https://bunny.net/docs/cdn/performance/routing-filters). [Its FAQ](https://bunny.net/faq/) says that a log would be stored there too                                                                                                                                                                                                                                                                       |
| bunny.net can't read a report                                                 | The phone locks it with HPKE, [RFC 9180](https://www.rfc-editor.org/rfc/rfc9180), before it is sent. Only the managers have the key that opens it                                                                                                                                                                                                                                                                                                     |
| No phone goes straight to Cloudflare                                          | `npm test` checks where the stickers lead, and `npm run compare` stops if that address leads straight to Cloudflare, or if one of our addresses asks browsers to send error reports there                                                                                                                                                                                                                                                             |
| The managers can't tell when a report that can wait was sent                  | `npm test` takes all that a manager can get from the server, before and after a new report. It is the same until the next morning. Nor do they see it if they send reports of their own, and wait for one to be refused: see [Limits](docs/security.md#limits). What they can do is to make a new key, or fill the list: see "A new key" above                                                                                                        |
| Error reports would go around bunny.net                                       | [Cloudflare's page about them](https://developers.cloudflare.com/network-error-logging/) shows that browsers send them to an address of Cloudflare's own. [Chrome, Edge, Opera and Samsung Internet](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/NEL#browser_compatibility) do, Safari and Firefox don't                                                                                                                      |
| The workplace's wifi, or a phone or computer from work, can give someone away | An employer's wifi and VPN [may track which sites people visit](https://freedom.press/digisec/blog/surveillance-triage-medical-whistleblowers/), and a company can [see the traffic of the phones and computers it manages](https://support.apple.com/en-us/102291). Programs that watch employees [can also show what is on the screen and what is typed](https://www.eff.org/deeplinks/2020/06/inside-invasive-secretive-bossware-tracking-workers) |
| A link in an email or a chat can show who opened it                           | Microsoft Defender [saves each click](https://learn.microsoft.com/en-us/defender-xdr/advanced-hunting-urlclickevents-table) in emails, Teams and Office, in apps on phones too: whose account it was, when, and the internet address. [Microsoft recommends](https://learn.microsoft.com/en-us/defender-office-365/safe-links-about) leaving that on                                                                                                  |
| It works                                                                      | On 30 December 2026 we scanned a sticker's QR code with a phone, on mobile data, and sent a report through bunny.net on the live site. Cloudflare's log has the address of bunny.net for it, and not the phone's. In the database it is locked, with no time and nothing about the phone. We also sent requests that said they came from an iPhone, and watched them reach our server. They had neither our address nor the name of the browser       |

## Get started

1. Use [Node.js](https://nodejs.org) and npm versions that match `engines` in `package.json`. With [fnm](https://github.com/Schniz/fnm), run `fnm use --install-if-missing` in the project folder. Check `npm -v` too. If the bundled npm is older, install the version listed under `engines.npm` with `npm install --global npm@<version>`.
2. Run `npm ci`. It installs exactly what `package-lock.json` lists.
3. Run `npm run dev`, on Windows inside [WSL](https://learn.microsoft.com/windows/wsl), and open http://localhost:3000. The first start makes the database and its secret by itself, so no account at Cloudflare is needed.

To get in, sign up at http://localhost:3000/signup with any address. Emails, with the codes, show in the terminal where `npm run dev` runs. Then your own computer makes a passkey to log in with. Browsers don't do that for http://127.0.0.1:3000, so keep to `localhost`.

New reports that can wait don't show to the managers until the next morning. On your own computer nothing happens by itself then, so play the next morning when you want to see them. With the local server running:

```bash
curl "http://localhost:8787/cdn-cgi/handler/scheduled?time=$(node -p 'Date.now() + 864e5')"
```

This shows them, and runs cleanup on the local database. The production schedule is in `wrangler.jsonc`.

Use made-up data locally. Keep `.dev.vars`, `.wrangler/`, customer exports and report CSVs private. Before committing, review the files you staged and run `npm run lint` and `npm test`, and [`npm run test:browser`](docs/development.md#tests-in-a-browser) if you have changed a page.

The key in `lib/customersKey.ts` is Uhoh's public key for encrypting customer details, and our copy of the server's secret. For an independent installation with a fresh database, set `customersKey` to `""` in your copy and run `npm run customers new` before accepting signups. Keep the printed words offline. Replacing this key won't convert existing customer records.

## Commands

| Command                    | What it does                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------- |
| `npm run dev`              | Starts the site at http://localhost:3000, and the server. Updates as you edit                         |
| `npm run invite 7K4M-92XF` | Makes a link for a new manager, or one who has lost their passkey, when nobody else there can         |
| `npm run logout 7K4M-92XF` | Ends the logins of an organization, of one manager or of everyone                                     |
| `npm run customers`        | Makes the key for the list of customers, and saves, opens or changes the list                         |
| `npm test`                 | Tries to break the server and the lock, and looks for missing text                                    |
| `npm run test:browser`     | Builds the site, and clicks through it in the engines of Chrome, Safari and Firefox                   |
| `npm run lint`             | Checks types, code, styles, accessibility and formatting; no warnings allowed                         |
| `npm run format`           | Formats every file                                                                                    |
| `npm run compare`          | Compares the live site with this code: see [Check it yourself](docs/security.md#check-it-yourself)    |
| `npm start`                | Builds everything and starts it as it will be for real, at http://localhost:8787                      |
| `npm run deploy`           | Checks, builds and publishes everything. Raise the version first, with `npm version patch` or `minor` |

`invite`, `logout` and `customers` only reach your own computer, unless you add `-- --remote`.

## Standard parts

We have invented no locks and no way of logging in: all that has to be safe follows open standards. But the code that puts them together is ours, and so is the check of passkeys in `server/webauthn.ts`, which follows the W3C's steps, apart from a few that it names.

| For                               | What we use                                                                                                                                 |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| The site                          | [Next.js](https://nextjs.org), built into plain files                                                                                       |
| The server                        | [Hono](https://hono.dev) on Cloudflare Workers, with their database D1                                                                      |
| The lock on the reports           | HPKE, [RFC 9180](https://www.rfc-editor.org/rfc/rfc9180), with `hpke`                                                                       |
| Logging in                        | Passkeys, [WebAuthn level 3](https://www.w3.org/TR/webauthn-3/), with what browsers and Node.js have built in                               |
| The printed key of twelve words   | [BIP-39](https://github.com/bitcoin/bips/blob/master/bip-0039.mediawiki), with `@scure/bip39`                                               |
| Checking everything that comes in | [zod](https://zod.dev)                                                                                                                      |
| The languages                     | [next-intl](https://next-intl.dev), and its core `use-intl` in the server                                                                   |
| Loading data on the pages         | [SWR](https://swr.vercel.app)                                                                                                               |
| The key on the manager's device   | IndexedDB in the browser, with `idb-keyval`. It is locked, and takes a login to open                                                        |
| The QR code                       | `uqr`                                                                                                                                       |
| The file with all reports         | CSV, with `papaparse`                                                                                                                       |
| The GDPR agreement                | [The EU's own clauses](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32021D0915), except 7.7 e                                  |
| Sending email                     | [Cloudflare Email Sending](https://developers.cloudflare.com/email-service/). Its documentation names nothing that tells who opens an email |
| Names in the log                  | [OWASP's list](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Vocabulary_Cheat_Sheet.html), where it has one                        |

The login around the passkeys is the exception, in `server/login.ts`. The login packages we looked at save email addresses so that anyone with the database can read them, and that breaks the rule under [Security](docs/security.md). `server/webauthn.ts` checks each passkey as the standard says, and Node.js checks the signature. [The usual package for that](https://www.npmjs.com/package/@simplewebauthn/server) brings at least ten others, mostly for certificates that we don't ask for.

Nobody outside Uhoh has reviewed the login yet, or how we use the lock on the reports.

## How it is built

[docs/development.md](docs/development.md) says where things are, how the parts work and how to add a language.

## License

© 2026 Grundbulten 164970 AB. The code is under the [GNU AGPL, version 3](LICENSE). Anyone may use and change it, but whoever lets others use a changed version, over the internet too, has to show them its code.

The license doesn't cover the name Uhoh, the logo and the pictures: what is in `public/` and `drawings/`, `app/icon.svg`, and the letters in `components/Logo.tsx`. They are ours, so use your own. The letters of the logo are drawn with the font [Inter](https://rsms.me/inter), which is under the SIL Open Font License.

What others have made, and we build on, has licenses of its own. They are at [uhoh.app/licenses.txt](https://uhoh.app/licenses.txt), and in `out/licenses.txt` when you build.

The terms, the GDPR agreement and the pages about what we save and about accessibility are written for our company. Those words, and how we present ourselves, aren't under the license either. If you run your own version, write your own, and put your own company and the address of your code in `lib/company.ts`.

Tell us about mistakes, and about holes as [SECURITY.md](SECURITY.md) says. We don't take code from others, so that one company answers for all of it.
