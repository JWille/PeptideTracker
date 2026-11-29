# PeptideTracker

A private, local web app for keeping track of peptides and medications: what you ordered and from whom, what's in the
fridge, your protocols and doses, how they went, and a library of compound profiles. It runs on your own computer,
keeps everything in one SQLite file you choose, and needs only Python.

> **Not medical advice.** This is a record-keeping tool. Dosing figures you import or type in come from labels,
> studies, vendors and other people; the app shows where each one came from, but it doesn't check them. Talk to a
> qualified clinician before using any compound.

![The Dashboard: today's schedule, the dose diary, deals ending soon and spending](docs/screenshots/dashboard.png)

*All screenshots come from demo mode: the suppliers, orders, doses and deals are made-up sample data.*

**Contents:** [Install and run](#install-and-run) · [Your data and privacy](#your-data-and-privacy) ·
[A tour](#a-tour) · [How it works](#how-it-works) · [Setup and reference](#setup-and-reference) ·
[Development](#development) · [License](#license). Every feature in detail: [the full guide](docs/guide.md).

## Install and run

You need **Python 3.10 or newer**. Nothing else is installed: the app uses only Python's standard library and plain
HTML and JavaScript.

```
git clone https://github.com/<your-account>/PeptideTracker.git     # or download the ZIP and unpack it
cd PeptideTracker
python app.py                                                       # Windows: run.bat; macOS / Linux: python3 app.py
```

The browser opens at `http://127.0.0.1:8765` and asks where to keep your database (any folder, a synced drive or a
USB stick). That path is remembered in `%APPDATA%\PeptideTracker\config.json` on Windows, or
`~/.config/PeptideTracker/config.json` elsewhere. To look around first, run `python app.py --demo` (sample data,
deleted on exit).

## Your data and privacy

- Everything you enter stays in **your database file**. Uploaded files and pictures are kept in `attachments/` and
  `images/` next to the app. Nothing is sent anywhere unless you ask, and there is no tracking or telemetry.
- The app listens only on `127.0.0.1` (this computer) unless you start it with `--lan`.
- It goes online only for what you click: PubChem, DailyMed and ClinicalTrials.gov lookups; a page you read in
  Import from page or an experience's *Fill from link*, or a source button finding a compound's page; downloading a
  saved copy of a lab test; and, if you connect it, Withings (which also syncs on start and every 6 hours). Image
  links you add load from their site.
- Some sites forbid automated reading in their terms; the app won't fetch those and asks you to paste the text
  instead. Text you import is the site's own writing: keep it for yourself, or reword it before sharing.

## A tour

### Dashboard

Today's schedule from your active protocols (with **Log** beside each), the **Dose diary** (today's and recent doses
and notes, with **Record dose**), an estimate of active levels, body metrics, and cards for stock, orders in transit
and spending. **Needs attention** lists deals ending soon, orders not yet received or not yet in inventory, and low
stock. The **+** at the top right adds a dose from anywhere.

### Inventory

![Inventory: vials and pill strips with what's on hand](docs/screenshots/inventory.png)

What you have, by vial or by strip of pills: strength, on hand, used, source, maker, test and DOP/EXP. **Pull one**
marks one vial (or strip) used. Lots of the same compound group under one row with totals. Click a row for its
**card**: the compound's quick reference and picture, the test as a QR code to scan with your phone, and buttons to
pull, order more, archive or edit.

![An inventory card: quick reference, picture, test and actions](docs/screenshots/inventory-card.png)

### Orders

![Orders: date, product, dose, pack, price, source and status](docs/screenshots/orders.png)

Each order with its date, product, dose, pack, quantity, price, source, maker, group buy, tracking and up to three
tests. **Received**, **COA** and **Inventoried** show where it stands, and the filters find the ones not received,
without a test, not in inventory or without a price. **→ Inventory** turns a received order into an inventory row.
Every order gets a number from its date (PT-20260513-01) unless you give your own.

### Future Buys

![Future Buys: deal cards with their items and days left](docs/screenshots/future-buys.png)

Deals you're considering. One card per deal: its ad picture (upload, link or paste a screenshot with Ctrl+V; click
it to see it large), the link, the source, when it ends, and its **items**, each marked interested, bought or skip,
with a total. From 7 days before a deal ends it appears under *Needs attention* and as a count on the tab, and
Settings can add a daily desktop notification. **Bought → orders** turns the items you bought into orders.

### Sources

![Sources: suppliers with their orders and links](docs/screenshots/sources.png)

Vendors, group buys and makers, with an icon, description and link. A source's card shows its orders, spending,
what's in stock from it and a QR code for its link. Renaming a source updates its orders, inventory and future buys.

### Compounds

![Compounds: the list with research-category filters](docs/screenshots/compounds.png)

One profile per compound, filterable by research category and by what's missing (no half-life, no route, needs
review). A product on a new order that matches no compound is added and marked for review.

![A compound page: quick reference, overview and the sections beside it](docs/screenshots/compound.png)

A compound's page has a quick reference, a dosage chart by route, protocol, cycling, storage and reconstitution,
research and pharmacology sections, references, and your records (orders, inventory, protocols, doses,
attachments). Every profile has an **evidence level** (approved label, clinical trial, preclinical, vendor or
protocol site, anecdotal). Reports from forums, podcasts or your own runs go in **Anecdotal experiences**, kept
apart from the profile:

![Anecdotal experiences: a personal report with its protocol, effects and side effects](docs/screenshots/experiences.png)

**Price history** charts what you paid on orders (solid dots) and the prices you saw in Future Buys (hollow dots),
coloured by source, per mg or per vial:

![Price history: paid and quoted prices by source](docs/screenshots/price-history.png)

### Filling in a profile

In a compound's edit form, **Tools** offers PubChem, the pill identifier, ClinicalTrials.gov and **Import from page**.
Import from page reads a web page (or text you paste) into sections and offers what it recognises as buttons:
categories, routes, typical dose and frequency, half-life, and dosing rows for the chart. Nothing is filled in until
you click. **FDA label** reads the compound's label from DailyMed, section by section.

![Import from page: a recipe's remembered sections, buttons for what was found, and the sections](docs/screenshots/import-from-page.png)

**Your sources** are buttons for the sites you use: each finds the current compound's page on its site and marks the
sections you used last time. Make one with **New source**: name it, give one compound's page, and pick a field for
each heading. Or use some sections of a page and click *Remember for this site*.

![New source: a page's headings, each with the field it goes to](docs/screenshots/new-source.png)

### Protocols

![Protocols: dose, route, schedule and status](docs/screenshots/protocols.png)

What you're running: dose, route and schedule (daily, every N days, or set weekdays, one or more times a day), start
and end. Active protocols make up the Dashboard's schedule. A protocol's card shows what to draw, the test of the
vial it uses and its logged doses.

### Journal

![The Journal: doses and notes by day, with the injection-site map](docs/screenshots/journal.png)

A diary, day by day, of your doses and notes, filtered by compound or route. **Record dose** asks for the route and
then *where* to suit it: an injection site on the body map (with when each site was last used, and the one rested
longest), a nostril, an eye, an application area, or with food / fasted. Each dose can also record **how it went**
(1–5), effects noticed and side effects. **Add note** keeps anything that isn't a dose: mood, energy, sleep, a
symptom. The injection-site map shows how often each site was used in the last 30 days, 90 days or year.

![Record dose: route, the body map with the chosen site, and when it was last used](docs/screenshots/record-dose.png)

### Log

![Log: the dose table and body metrics](docs/screenshots/log.png)

The same doses as a sortable table, and body metrics: weight and body composition, heart and blood pressure, sleep
and activity, typed in or synced from Withings. Every table exports to CSV.

### Calculator

![Calculator: units to draw on a U-100 syringe](docs/screenshots/calculator.png)

Four calculators: **units to draw** from the vial, water and dose; **water to add** for a concentration you want;
**nasal spray** doses; and a mass, volume and IU **converter**. Mixes can be saved and loaded again.

### Settings

![Settings: database, sources, test copies, starter compounds and more](docs/screenshots/settings.png)

The database file, your sources (recipes), saved copies of tests, starter compounds, the compounds file, CSV import,
spending, reminders, backups, archives, exports, access from your phone and Withings.

## How it works

**One file, one program.** `app.py` is a small web server built on Python's standard library. It serves the pages in
`static/` and keeps your data in one SQLite file. When a new version opens your database, it first makes a backup,
then upgrades the tables in place.

**Records find their compound by name.** Orders, inventory, protocols and doses name compounds as text. A name links
to a compound when it matches the compound's name or one of its aliases, ignoring case, spaces, punctuation and a
trailing strength: "BPC 157", "bpc-157" and "BPC-157 10mg" are the same compound, and Greek letters count as their
Latin twins (β = b). Adding an alias links every record that uses it.

**Orders, inventory and their flags.** *COA* is ticked when an order's Test has an entry, and *Inventoried* when an
inventory row uses the order's number, so neither can drift out of step. **Pull one** adds one to *Used* and takes
one from *On hand*; for pills in strips both count strips.

**Prices.** An order's price is the total for the order (or, with Settings › *Price is per unit*, the price of one
box). Price history divides it down: by quantity to one box, by the pack (`10` = 10 vials, `10x10` = 100 pills) to
one vial or pill, and by the dose (`10mg`) to price per mg, or per IU for products sold in IU. A future buy's price
is for one pack.

**Schedules and active levels.** Today's schedule lists the active protocols due today and how many doses are logged
against each. *Active levels* is a rough estimate, not a measurement: each dose decays by its compound's half-life,
and the curve adds them up.

**Reading a page.** Import from page fetches the page (or takes your pasted text), drops menus, footers and related
products, and splits what's left into sections by heading. It guesses what each section is about from the heading,
and recognises:
- "Label: value" facts: category, route, dose, frequency, half-life, vial and water, formula, aliases
- dosing tables, with a week column or a schedule column
- dose sentences such as "200–800 mcg subcutaneous daily", offered as baseline chart rows by route
- half-lives, taking only the value right after the words "half-life", so "2 half-lives (12–16 days)" isn't offered

Sites whose terms forbid automated reading are refused, and you paste the text instead.

**Source recipes.** A recipe remembers, for one site, which heading goes to which field. Headings are stored
lower-cased without punctuation, with the compound's name replaced by `{compound}`, so "BPC-157 Storage" also matches
"TB-500 Storage". A heading matches when it is the same or close (three-quarters of its words agree), one heading per
section. A recipe's address pattern comes from a page whose address contains the name: `…/peptides/bpc-157` becomes
`…/peptides/{slug}`. When the name differs on that site, the button offers likely pages from the site's sitemap or
search. A **paste-only** recipe never fetches its site: it opens the page for you to copy. Recipes are data only,
never code, so a recipe file from someone else is safe to import.

**Recent reads.** Every page read is kept in your database as it came back (compressed), one per page and compound,
the latest 200. *Open* shows it again without going online, even if the site changes or disappears.

**Starter compounds.** About 20 approved medicines ship in `library/seed.json`, summarised from their FDA labels with
their sources. When an update changes them, each field is merged three ways: a field you never edited follows the
update, a field you edited is kept and the change is reported, and a starter you deleted stays deleted.

**Reminders.** A deal is due from 7 days before it ends through its last day. The Dashboard and the tab count list it
every day. A desktop notification, if turned on, comes once a day per deal; the day is recorded in the database, so a
second tab or device doesn't repeat it. Notifications need the app to be open in a browser tab.

**Backups.** Before a new version or table change opens your database, the file is copied to a `backups` folder beside
it. The latest 10 automatic backups are kept; *Back up now* copies are never deleted. Attachments and images are
files beside the app, so copy those folders too.

**Safety.**
- The server answers only on `127.0.0.1` unless started with `--lan`.
- Every change needs a header and content type that other websites can't send from your browser, so a page you visit
  can't alter your data.
- Pages the app reads must be public: addresses on this computer or your home network are refused, including after
  redirects.
- Saved copies of web pages are shown sandboxed, with no scripts.
- With `--lan`, other devices need a private link with a random key, remembered for a year. **New key** locks out
  every device that had the old one.

## Setup and reference

- **Starting it:** `python app.py`, or `--db "path\to\file.sqlite"` to open a particular database, `--lan` for your
  phone, `--demo` for sample data, `--no-browser` to start without opening a window, `--port` for another port.
- **Your phone on your home network:** start with `--lan` (or `run-lan.bat`). The console and Settings › *LAN access*
  show a private link; open it once on each device. Use it only on networks you trust. [Details](docs/guide.md#lan-access-phone-or-another-computer)
- **Withings:** Settings › Withings walks you through connecting your own free Withings developer app; readings sync
  into Log › Body metrics. [Details](docs/guide.md#withings)
- **Importing a spreadsheet:** Settings › *Import spreadsheet (CSV)* reads orders, inventory or sources by column name,
  and re-importing an updated export adds only the new rows. [Details](docs/guide.md#importing-your-spreadsheet-exports)
- **Demo mode:** `python app.py --demo` (or `demo.bat`) runs a throwaway database of random sample data on port 8766;
  your own database is never opened. [Details](docs/guide.md#demo-mode)
- **Everything else**, tab by tab and tool by tool, is in [the full guide](docs/guide.md).

## Development

- **Tests.** `python -m unittest` runs the unit tests (standard library only, temporary folders, a few seconds).
  Browser tests use Playwright: `npm install` once, then `npm run test:e2e`. They start the app in demo mode and use
  the installed Microsoft Edge (`PW_CHANNEL=chrome` for Chrome); any JavaScript error fails a test.
- **Privacy check.** `git config core.hooksPath .githooks` turns on hooks that run `tools/privacy_check.py` before each
  commit and push. It blocks keys, tokens, e-mail addresses, personal paths and your own terms listed in
  `.secrets/private-patterns.txt` (a git-ignored folder). Allow a false positive in `tools/privacy-allow.txt`.
- **Screenshots** in `docs/screenshots` are taken from demo mode.

## License

MIT: see [LICENSE](LICENSE). Starter compound summaries are written from public FDA labels and the studies they cite.
