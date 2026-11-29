# PeptideTracker

A local web application for keeping records of peptides and medications: orders and suppliers, inventory, protocols
and doses, how each dose went, and a library of compound profiles. It runs on the user's own computer, stores
everything in one SQLite file at a chosen location, and requires only Python.

> **Not medical advice.** PeptideTracker is a record-keeping tool. Dosing figures that are imported or typed in come
> from labels, studies, vendors and other people; the application records where each one came from but does not
> verify it. Consult a qualified clinician before using any compound.

![The Dashboard: today's schedule, the dose diary, deals ending soon and spending](docs/screenshots/dashboard.png)

*All screenshots are taken in demo mode; the suppliers, orders, doses and deals are generated sample data.*

**Contents:** [Installation](#installation) · [Data and privacy](#data-and-privacy) · [Overview of the tabs](#overview-of-the-tabs) ·
[How it works](#how-it-works) · [Setup and reference](#setup-and-reference) · [Development](#development) ·
[License](#license). A complete reference for every feature is in [the full guide](docs/guide.md).

## Installation

Requirements: **Python 3.10 or newer**. No other software is installed; the application uses only the Python
standard library and plain HTML and JavaScript.

```
git clone https://github.com/JWille/PeptideTracker.git     # or download the ZIP and unpack it
cd PeptideTracker
python app.py                                               # Windows: run.bat; macOS / Linux: python3 app.py
```

The browser opens at `http://127.0.0.1:8765` and asks for a database location (any folder, a synced drive or a USB
stick). The chosen path is stored in `%APPDATA%\PeptideTracker\config.json` on Windows and in
`~/.config/PeptideTracker/config.json` on other systems. `python app.py --demo` starts with sample data instead,
which is deleted on exit.

## Data and privacy

- Everything entered stays in the local database file. Uploaded files and pictures are kept in `attachments/` and
  `images/` next to the application. Nothing is sent anywhere unless requested, and there is no tracking or
  telemetry.
- The server listens only on `127.0.0.1` (the local computer) unless started with `--lan`.
- Network access happens only on request: PubChem, DailyMed and ClinicalTrials.gov lookups; a page read in Import
  from page or an experience's *Fill from link*; a source button looking up a compound's page; downloading a saved
  copy of a lab test; and Withings, when connected (it also syncs at start-up and every 6 hours). Image links that are
  added load from their own sites.
- Sites whose terms forbid automated reading are not fetched; their text has to be pasted instead. Imported text
  remains the source site's own writing and should be reworded before it is shared.

## Overview of the tabs

### Dashboard

Shows today's schedule from the active protocols (with **Log** beside each entry), the **Dose diary** (today's and
recent doses and notes, with **Record dose**), an estimate of active levels, body metrics, and cards for stock,
orders in transit and spending. **Needs attention** lists deals ending soon, orders not yet received or not yet in
inventory, and low stock. The **+** button at the top right records a dose from any tab.

### Inventory

![Inventory: vials and pill strips with the amount on hand](docs/screenshots/inventory.png)

Stock by vial or by strip of pills: strength, on hand, used, source, maker, test and DOP/EXP. **Pull one** marks one
vial (or strip) as used. Lots of the same compound are grouped under one row with totals. Each row opens a **card**
with the compound's quick reference and picture, the test as a QR code, and actions to pull, reorder, archive or
edit.

![An inventory card: quick reference, picture, test and actions](docs/screenshots/inventory-card.png)

### Orders

![Orders: date, product, dose, pack, price, source and status](docs/screenshots/orders.png)

Each order records its date, product, dose, pack, quantity, price, source, maker, group buy, tracking and up to three
tests. **Received**, **COA** and **Inventoried** show its status, and filters list orders not received, without a
test, not in inventory or without a price. **→ Inventory** turns a received order into an inventory row. Each order
is numbered from its date (PT-20260513-01) unless a number is entered.

### Future Buys

![Future Buys: deal cards with their items and days left](docs/screenshots/future-buys.png)

Deals under consideration. One card per deal: its ad picture (upload, link or a screenshot pasted with Ctrl+V; click
it to view it full size), the link, the source, the end date, and its **items**, each marked interested, bought or
skip, with a total. From 7 days before a deal ends, it appears under *Needs attention* and as a count on the tab;
a daily desktop notification can be enabled in Settings. **Bought → orders** turns bought items into orders.

### Sources

![Sources: suppliers with their orders and links](docs/screenshots/sources.png)

Vendors, group buys and makers, each with an icon, description and link. A source's card shows its orders,
spending, items in stock from it and a QR code for its link. Renaming a source updates its orders, inventory and
future buys.

### Compounds

![Compounds: the list with research-category filters](docs/screenshots/compounds.png)

One profile per compound, filterable by research category and by missing information (no half-life, no route, needs
review). A product on a new order that matches no compound is added automatically and marked for review.

![A compound page: quick reference, overview and the sections beside it](docs/screenshots/compound.png)

A compound page holds a quick reference, a dosage chart by route, protocol, cycling, storage and reconstitution,
research and pharmacology sections, references, and the related records (orders, inventory, protocols, doses,
attachments). Each profile has an **evidence level**: approved label, clinical trial, preclinical, vendor or
protocol site, or anecdotal. Reports from forums, podcasts or personal use are kept separately under **Anecdotal
experiences**:

![Anecdotal experiences: a personal report with its protocol, effects and side effects](docs/screenshots/experiences.png)

**Price history** plots prices paid on orders (solid dots) and prices quoted in Future Buys (hollow dots), coloured by
source, per mg or per vial:

![Price history: paid and quoted prices by source](docs/screenshots/price-history.png)

### Filling in a profile

The compound edit form's **Tools** menu contains PubChem, the pill identifier, ClinicalTrials.gov and **Import from
page**. Import from page reads a web page (or pasted text) into sections and offers what it recognises as buttons:
categories, routes, typical dose and frequency, half-life, and dosing rows for the chart. Nothing is filled in until
a button is clicked. **FDA label** reads the compound's label from DailyMed, section by section.

![Import from page: a recipe's remembered sections, buttons for what was found, and the sections](docs/screenshots/import-from-page.png)

**Sources** (source recipes) are buttons for frequently used sites. Each one looks up the current compound's page on
its site and marks the sections used last time. A source is created with **New source** (a name, one compound's page,
and a field for each heading), or by using some sections of a page and selecting *Remember for this site*.

![New source: a page's headings, each with the field it goes to](docs/screenshots/new-source.png)

### Protocols

![Protocols: dose, route, schedule and status](docs/screenshots/protocols.png)

Protocols in use: dose, route and schedule (daily, every N days, or on set weekdays, one or more times a day), with
start and end dates. Active protocols make up the Dashboard's schedule. A protocol's card shows the amount to draw,
the test of the vial it uses, and its logged doses.

### Journal

![The Journal: doses and notes by day, with the injection-site map](docs/screenshots/journal.png)

A day-by-day record of doses and notes, filterable by compound or route. **Record dose** asks for the route and then
for *where*, depending on the route: an injection site on the body map (showing when each site was last used and
which has rested longest), a nostril, an eye, an application area, or with food / fasted. Each dose can also record
**how it went** (1–5), effects and side effects. **Add note** records anything that is not a dose: mood, energy,
sleep, a symptom. The injection-site map shows how often each site was used in the last 30 days, 90 days or year.

![Record dose: route, the body map with the chosen site, and when it was last used](docs/screenshots/record-dose.png)

### Log

![Log: the dose table and body metrics](docs/screenshots/log.png)

The same doses as a sortable table, and body metrics: weight and body composition, heart and blood pressure, sleep
and activity, entered by hand or synced from Withings. Every table can be exported to CSV.

### Calculator

![Calculator: units to draw on a U-100 syringe](docs/screenshots/calculator.png)

Four calculators: **units to draw** from the vial, water and dose; **water to add** for a target concentration;
**nasal spray** doses; and a mass, volume and IU **converter**. Mixes can be saved and loaded again.

### Settings

![Settings: database, sources, test copies, starter compounds and more](docs/screenshots/settings.png)

The database file, sources (recipes), saved copies of tests, starter compounds, the compounds file, CSV import,
spending, reminders, backups, archives, exports, network access from other devices, and Withings.

## How it works

**One file, one program.** `app.py` is a small web server built on the Python standard library. It serves the pages
in `static/` and stores data in one SQLite file. When a new version opens a database, it first makes a backup, then
upgrades the tables in place.

**Records are linked to compounds by name.** Orders, inventory, protocols and doses name compounds as text. A name
links to a compound when it matches the compound's name or one of its aliases, ignoring case, spaces, punctuation
and a trailing strength: "BPC 157", "bpc-157" and "BPC-157 10mg" are the same compound, and Greek letters count as
their Latin equivalents (β = b). Adding an alias links every record that uses it.

**Order and inventory flags.** *COA* is set when an order's Test field has an entry, and *Inventoried* when an
inventory row uses the order's number, so neither can fall out of step. **Pull one** adds one to *Used* and
subtracts one from *On hand*; for pills in strips, both count strips.

**Prices.** An order's price is the total for the order (or, with Settings › *Price is per unit*, the price of one
box). Price history divides it by the quantity to get one box, by the pack (`10` = 10 vials, `10x10` = 100 pills) to
get one vial or pill, and by the dose (`10mg`) to get the price per mg, or per IU for products sold in IU. A future
buy's price is for one pack.

**Schedules and active levels.** Today's schedule lists the active protocols due today and how many doses have been
logged against each. *Active levels* is a rough estimate, not a measurement: each dose decays according to its
compound's half-life, and the curve is their sum.

**Reading a page.** Import from page fetches the page (or takes pasted text), removes menus, footers and related
products, and splits the rest into sections by heading. It guesses the subject of each section from its heading, and
recognises:
- "Label: value" facts: category, route, dose, frequency, half-life, vial and water, formula, aliases
- dosing tables, with a week column or a schedule column
- dose sentences such as "200–800 mcg subcutaneous daily", offered as baseline chart rows by route
- half-lives, taking only the value directly after the words "half-life", so "2 half-lives (12–16 days)" is not
  offered

Sites whose terms forbid automated reading are refused, and their text has to be pasted instead.

**Source recipes.** A recipe records, for one site, which heading goes to which field. Headings are stored in lower
case without punctuation, with the compound's name replaced by `{compound}`, so "BPC-157 Storage" also matches
"TB-500 Storage". A heading matches when it is identical or close (three quarters of its words agree), with one
heading per section. A recipe's address pattern is learned from a page whose address contains the compound name:
`…/peptides/bpc-157` becomes `…/peptides/{slug}`. When a compound is named differently on that site, the button
offers likely pages from the site's sitemap or search. A **paste-only** recipe never fetches its site; it opens the
page so its text can be copied. Recipes contain data only, never code, so recipe files from other people are safe to
import.

**Recent reads.** Every page read is stored in the database as it was received (compressed), one per page and
compound, up to the latest 200. *Open* shows it again without network access, even if the site has changed or gone.

**Starter compounds.** About 20 approved medicines ship in `library/seed.json`, summarised from their FDA labels with
sources. When an update changes them, each field is merged three ways: a field that was never edited follows the
update, an edited field is kept and the change is reported, and a deleted starter stays deleted.

**Reminders.** A deal is due from 7 days before it ends until its last day. The Dashboard and the tab count list it
daily. The optional desktop notification appears once a day per deal; the day is recorded in the database, so another
tab or device does not repeat it. Notifications require the application to be open in a browser tab.

**Backups.** Before a new version or a table change opens a database, the file is copied to a `backups` folder beside
it. The latest 10 automatic backups are kept; *Back up now* copies are never deleted. Attachments and images are
stored as files beside the application and need to be copied separately.

**Security.**
- The server answers only on `127.0.0.1` unless started with `--lan`.
- Every change requires a header and content type that other websites cannot send through a browser, so visited
  pages cannot alter the data.
- Pages that the application reads must be public: addresses on the local computer or network are refused, including
  after redirects.
- Saved copies of web pages are shown sandboxed, without scripts.
- With `--lan`, other devices need a private link containing a random key, which is remembered for a year. **New
  key** revokes access for every device that had the old key.

## Setup and reference

- **Start options:** `python app.py`; `--db "path\to\file.sqlite"` opens a specific database, `--lan` allows other
  devices on the local network, `--demo` uses sample data, `--no-browser` starts without opening a window, and
  `--port` sets another port.
- **Other devices on the local network:** start with `--lan` (or `run-lan.bat`). The console and Settings › *LAN
  access* show a private link, which is opened once on each device. Use only on trusted networks.
  [Details](docs/guide.md#lan-access-phone-or-another-computer)
- **Withings:** Settings › Withings guides the connection of a personal (free) Withings developer app; readings sync
  into Log › Body metrics. [Details](docs/guide.md#withings)
- **Spreadsheet import:** Settings › *Import spreadsheet (CSV)* reads orders, inventory or sources by column name;
  re-importing an updated export adds only new rows. [Details](docs/guide.md#importing-spreadsheet-exports)
- **Demo mode:** `python app.py --demo` (or `demo.bat`) runs a temporary database of random sample data on port 8766;
  the regular database is never opened. [Details](docs/guide.md#demo-mode)
- **Everything else**, tab by tab and tool by tool, is described in [the full guide](docs/guide.md).

## Development

- **Tests.** `python -m unittest` runs the unit tests (standard library only, in temporary folders, a few seconds).
  Browser tests use Playwright: run `npm install` once, then `npm run test:e2e`. They start the application in demo
  mode and use the installed Microsoft Edge (`PW_CHANNEL=chrome` selects Chrome); any JavaScript error fails a test.
- **Privacy check.** `git config core.hooksPath .githooks` enables hooks that run `tools/privacy_check.py` before each
  commit and push. The check blocks keys, tokens, e-mail addresses, personal paths and any terms listed in
  `.secrets/private-patterns.txt` (a git-ignored folder). False positives are allowed in `tools/privacy-allow.txt`.
- **Screenshots** in `docs/screenshots` are taken in demo mode.

## License

MIT; see [LICENSE](LICENSE). The starter compound summaries are written from public FDA labels and the studies they
cite.
