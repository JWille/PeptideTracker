# PeptideTracker

A private, local web app for keeping track of peptides and medications: what you ordered and from whom, what's in the
fridge, your protocols and doses, body metrics, and a library of compound profiles. It runs on your own computer, keeps
everything in one SQLite file you choose, and needs only Python.

> **Not medical advice.** This is a record-keeping tool. Dosing figures you import or type in come from labels,
> studies, vendors and other people; the app shows where each one came from, but it doesn't check them. Talk to a
> qualified clinician before using any compound.

## What it does

- **Orders, inventory and sources:** orders with prices, tests and tracking; inventory by vial or pill strip, with
  **Pull one**; suppliers with their orders, spend and links. Old orders and items can be archived.
- **Protocols and the dose log:** schedules (daily, every N days, set weekdays), today's schedule on the Dashboard,
  a body map of injection sites, and an estimate of active levels from each compound's half-life.
- **Calculators:** units to draw, water to add, nasal sprays, and a mass / volume / IU converter, with saved mixes.
- **Compound library:** profiles with a quick reference, a dosage chart by route, protocol, cycling, research
  categories, pharmacology and safety, references and attachments. Every profile has an evidence level, and personal
  or community reports go in a separate **Anecdotal experiences** section. About 20 approved medicines ship as
  **starter compounds**, summarised from their FDA labels.
- **Filling in profiles:** PubChem, the FDA label (DailyMed) and ClinicalTrials.gov are built in. **Import from page**
  reads any web page (or text you paste) into sections, dosing rows and key facts that you apply with a click.
  **Source recipes** turn the sites you use into buttons; make them with **New source** or write them by hand.
- **Future Buys and prices:** deals you're considering, with the ad, its items, an end date and reminders; **price
  history** per compound from what you paid and what you were quoted.
- **Body metrics:** typed in, or synced from Withings with your own free developer app.
- **Backups and safety:** automatic backups before upgrades, a demo mode with throwaway data, and optional access
  from your phone on your home network through a private link.

![The Dashboard: today's schedule, injection sites, deals ending soon and spending](docs/screenshots/dashboard.png)

| A compound page | Future Buys | Price history |
|---|---|---|
| ![A starter compound's page with its quick reference](docs/screenshots/compound.png) | ![Future Buys: deal cards with their items and days left](docs/screenshots/future-buys.png) | ![Price history: what was paid, by source, per mg](docs/screenshots/price-history.png) |

*Screenshots from demo mode: the suppliers, orders and deals are made-up sample data.*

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
  Import from page or an experience's *Fill from link*, or a source button finding a compound's page; downloading a saved copy of a lab test; and, if
  you connect it, Withings (which also syncs on start and every 6 hours). Image links you add load from their site.
- Some sites forbid automated reading in their terms; the app won't fetch those and asks you to paste the text
  instead. Text you import is the site's own writing: keep it for yourself, or reword it before sharing.

## Start

```
run.bat                                  # or: python app.py   (python3 on macOS / Linux)
python app.py --db "D:\Data\peptides.sqlite"
```

On first run the browser asks for the database path. It's remembered in
`%APPDATA%\PeptideTracker\config.json` and can be changed in **Settings**. Pointing at a new path
creates a new, empty database there; the old file is left untouched.

## Withings

Settings › **Withings** brings your Withings readings into Log › Body metrics: weight, body fat, fat / lean /
muscle / bone mass and hydration (in **pounds**), blood pressure, pulse, SpO2, pulse wave velocity, VO2 max and
vascular age, nightly sleep (total, deep, light, REM, score, heart rate, times woken) and daily activity (steps,
distance in miles, active minutes, active calories).

Settings › Withings walks you through it in four steps. Everyone uses their own free Withings developer app,
so no keys are shared or kept in this code:

1. **Developer account.** Sign up at [developer.withings.com](https://developer.withings.com/dashboard/) (any
   email). If asked which cloud, choose **Withings public cloud**, not the US medical cloud.
2. **Create the app.** *Create an application* → *Public API integration* → accept the terms. Target environment
   **Development**; the name, description and callback URL each have a Copy button in Settings. The suggested
   callback, `https://peptide-tracker.invalid/withings`, never loads on purpose (`.invalid` is a reserved name):
   the approval code stays in your address bar and nothing else sees it. Withings doesn't accept localhost; if it
   won't take the suggestion, use any HTTPS address you own.
3. **Enter its keys.** Paste the app's Client ID and Client secret into Settings, with the same callback URL.
4. **Connect.** Sign in with the Withings account your devices use and click **Allow**. The tab then goes to
   the callback address (with the suggested one it says *This site can't be reached*: expected). Copy the whole
   address from its address bar and paste it into Settings within 30 seconds; it connects and runs the first sync.

- The first sync reads all your measurements and a year of sleep and activity. After that it syncs when the app
  starts and every 6 hours, or with **Sync now**; a reading synced again updates in place rather than repeating.
- The Client ID, secret and sign-in tokens are kept in `%APPDATA%\PeptideTracker\config.json` on this computer,
  not in the database. **Disconnect** forgets the sign-in; readings already imported stay.

## LAN access (phone or another computer)

```
run-lan.bat                              # or: python app.py --lan
```

- The app also listens on this computer's network address. The console and **Settings › LAN access**
  show a private link such as `http://192.168.1.20:8765/?key=…`. Open it once on each device; a cookie
  remembers it for a year. The computer running the app never needs the key.
- Devices without the key see an "Access key needed" page and the API refuses them. **New key** in
  Settings replaces the key and locks out every device that had the old one.
- Switching databases and issuing a new key work only on the computer running the app.
- The first time, Windows Firewall may ask whether Python can use the network: allow **private networks**
  only. Use it on networks you trust (home Wi-Fi), not public or work networks: anyone there with the
  link can see and change everything.
## Demo mode

To show the app to someone without exposing your records:

```
demo.bat                                 # or: python app.py --demo
```

- It runs on port 8766 (so it can run next to your normal session on 8765) with a **new temporary
  database of random sample data**: suppliers, about two dozen orders over the past year, inventory,
  three protocols with logged doses, and weight, heart-rate and sleep metrics. The data is different
  each time and is deleted when the app closes.
- **Your database is never opened**, the remembered database path is not changed, and Settings can't
  switch to another database, so demo mode can't be left from the browser. Restart without `--demo`.
- **Compounds** are the starter ones a new database gets. Edits to them are lost when the demo closes, like everything else.
- Attachments uploaded during a demo go to the temporary folder, not your `attachments` folder.
- A banner at the top of every page says demo mode is on.

## Importing your spreadsheet exports

Settings → *Import spreadsheet (CSV)*, or from the command line:

```
python app.py --db "D:\Data\peptides.sqlite" --import orders="orders.csv" --import inventory="inventory.csv"
```

- Columns are matched by header name (Date, Product, Source, Dose, Vial/Box, Price, Test, Received, ...).
- 👍, ✅, yes, y, true, 1 or x in Received means yes; anything else (🚫, blank) means no. COA Recorded and Inventoried are not
  read from the sheet: they follow the data (an entry in Test; an inventory row using the order number).
- An `Order number` (or `Order #`) column is used as each order's number; orders without one are
  numbered from their date.
- Cells that don't fit a column (a price of `unk`, a quantity of `two boxes`, the unnamed columns at
  the right edge) are kept with the row and shown at the bottom of its edit form.
- Rows with no Product / Item are treated as notes and skipped; the import lists their line numbers.
- Any Source / Group Buy Source name on imported orders that isn't in **Sources** yet is added there.
- A **Sources** sheet needs a `Name` column (or `Source` / `Vendor`); `Icon`, `Description`, `Link`
  and `Notes` are optional. New names are added; for existing names only empty fields are filled, so
  edits made in the app are kept. Icons must be an emoji or an `https://` image link.
- Re-importing an updated export adds only new rows. Identical lines within one file are kept as
  separate records (two identical kits are two rows).

## Tabs

| Tab | What it does |
|---|---|
| Dashboard | Today's schedule from active protocols, injection-site map, active-level estimate, body metrics, stock/transit/spend cards, items needing attention, spend by month and by source |
| Inventory | Click a row for its **card**: on hand, used, DOP/EXP, the compound's quick reference and picture, and the first test as a **QR code** to scan with your phone (or its text when it isn't a link), with **Edit**, **Pull one**, **Order** and **Compound page**; click the **item** to open its compound, or the **source** / **maker** to see it highlighted on the Sources tab; **Pull one** marks a vial, or a strip of pills, used (Used +1, On hand −1, dose on hand reduced by one vial or strip). Pills in strips: set **Pills per strip** and On hand / Used count strips; Dose on hand left blank is worked out (on hand × pills per strip × strength). Rows for the same compound are **grouped** under one row with totals (lots, on hand, used, dose on hand when the units match); click it to show each lot. **Archive** on an item's card moves it off the Inventory tab and out of the dashboard's stock counts; Settings › **Inventory archive** lists archived items (latest 5, Show more) with **Restore** and **Purge** / **Purge all**, and **Archive used up** archives every item with nothing on hand at once (protocols, doses and recons that used a purged item stay, without the link). **Order number** picks the order a row came from; an order can go into inventory only once (orders already there are greyed out) |
| Orders | Click a row for its **card**: product and dose, with **Order details** (order number, date, source and maker, group buy, pack × quantity, price, received / inventoried, transaction, tracking, links and other tests) beside the first test as a **QR code** (or its text), with **Edit**, **→ Inventory** (until it is inventoried), and **Compound page**; click the **product** to open its compound, or the **source** / **maker** to see it on the Sources tab; filters for not received / no COA / not inventoried / no price; **→ Inventory** creates an inventory row from an order and closes the card (you stay on Orders; **Undo** in the message removes the new row). **Archive** on an order's card moves it off the Orders tab and out of the dashboard's to-do lists (it still counts in spending); Settings › **Order archive** lists archived orders (latest 5, Show more; an archived order's card has a muted header and a red **ARCHIVED** stamp) with **Restore**, and **Purge** / **Purge all** to delete them for good (an inventory row from a purged order stays, without the order link). **Pack** is vials per box (`10`), or strips × pills for pills in strips (`10x10` = 10 strips of 10 pills): → Inventory then counts strips and fills in Pills per strip. Every order has a unique **Order number** (blank → made from the date, `PT-20260513-01`; or enter your own). **COA recorded** and **Inventoried** are indicators: ticked when Test has an entry, and when an inventory row uses the order number. **Second test** opens once Test has an entry, **Third test** once Second test does |
| Future Buys | Deals you might buy, as cards. One card is one deal: a name (left blank, it is named after its items), a **picture of the ad** (upload it, add an image link, or paste a screenshot with **Ctrl+V** in the form), a link (**Open ad**), when the offer **ends**, optionally a source from Sources, and the **items** in it. Each item has its dose, pack, quantity and price each, marked Interested, Bought or Skip (Enter in an item line adds the next line). The card lists the items and their total (skipped ones are struck through and not counted). Click the card's **picture** to see it larger (‹ › for more pictures, *Open full size*, Esc to close; thumbnails in the form open it too); click anywhere else on the card, or **Edit**, to edit it. Under each item, the form shows the **last price you paid** for that compound and how this price compares (per mg, or per vial when there is no dose). **Bought → orders** on a card turns the items you tick into orders, one per item, with the source, link, dose, pack, quantity and price filled in (price each × quantity, or per unit when Settings says order prices are per unit); they are marked Bought, and the deal closes as Bought when nothing is left marked Interested. **Reminders:** from 7 days before a deal ends until its last day, it is listed under **Deals ending soon** on the Dashboard and counted on the Future Buys tab, one reminder per deal however many items it has. Settings › **Future Buys** can also show a **desktop notification** once a day per deal while the app is open in a browser tab (the browser asks permission first; notifications need http://127.0.0.1 or https, so they aren't offered on a LAN address). Open ones are listed soonest-ending first with the days left (amber within 7 days, red on the last day); set **Status** to Bought or Passed, or let the end date pass, and it folds away under **Closed**. Renaming a source updates its future buys too. Export CSV saves the list |
| Sources | Vendors, group buys and makers: name, icon (emoji, uploaded image or https link), description, link, notes. Click a row for its **card**: orders as seller and as maker, spend, last order, items in stock, its recent orders and inventory (each opens its own card), and a **QR code** for its link (with several links, pick which one). They fill the Source and Group buy source / maker drop-downs on orders (with **+ New source…** to add one on the spot). Renaming a source updates the orders, inventory and future buys that use it |
| Compounds | One entry per compound: category, route of administration (SubQ, IM, IV, oral, sublingual, nasal, topical, transdermal, inhaled, eye drops, rectal, other), aliases, summary, a quick reference (standard vial, water, concentration, typical dose and frequency, cycle length, half-life, vial sizes), a dosage chart, protocol overview, reconstitution, storage, research applications, benefits & side effects, lifestyle factors, regulatory status, chemistry (PubChem CID, formula, weight), numbered references and notes, with a side navigation on its page. Fill it from PubChem or from a web page (**Import from page**). Click one for its orders, spend, inventory, protocols and doses. **Merge into…** folds a duplicate or misspelling into another compound |
| Protocols | Dosing schedules (daily, every N days, specific weekdays, times per day). Click a row for its **card**: dose, schedule, status, dates, what to draw, the compound's quick reference, a **QR code** for the test of the inventory item it uses, and its logged doses, with **Log dose**, **Inventory item** and **Edit** |
| Log | Dose log and body metrics: weight and body composition, heart and blood pressure, sleep and activity, entered by hand or synced from [Withings](#withings); filters for Body, Heart, Sleep, Activity, Withings and Manual |
| Calculator | Four numbered sections with jump links. **Draw Calculator**: vial amount, water, dose (presets and − / + buttons), frequency, syringe size → units to draw, shown on a syringe drawing with per-draw, vial-holds and concentration tiles. **Recon Liquid Calculator** works backwards: vial, dose and the units you want to pull → water to add. **Nasal Spray Calculator**: amount, liquid, spray volume and dose → sprays per dose, sprays per bottle (less priming) and days the bottle lasts; your nasal compounds are presets. Below them, a Unit converter (one pair at a time with swap, copy, a table of common values and the formula): mass, volume (incl. U-100 syringe units), concentration, temperature, and IU ↔ mass per compound |
| Settings | Database path, CSV import, CSV export, whether order Price is per unit or per line, version and backups (latest 5, **Show more** for the rest), and the **Order archive** and **Inventory archive** |

## Price history

A compound's page has a **Price history** section once it has a price: what you paid on orders (solid dots) and the prices you saw in Future Buys (hollow dots; kept after a deal ends or you pass on it), coloured by source, with the latest and lowest paid and the lowest quote. **Per mg** (per IU for products sold in IU) compares different vial sizes; **Per vial** divides a box by its pack (`10` = 10 vials, `10x10` = 100 pills). An order's price is for the whole order, or for one box when Settings › “Order Price is per unit” is on. **All prices** lists every one, with a button to open its order or deal.

## Compounds

- **Compound page layout.** A side navigation (*On this page*) lists the sections that have content and
  highlights the one you're reading; on a narrow window it becomes a row of buttons at the top. At-a-glance
  tiles show route, standard vial, concentration, typical dose, frequency, cycle length and half-life. Then:
  Overview, **Dosage chart**, **Protocol overview**, Reconstitution, Storage, **Research applications**,
  **Benefits**, **Results & timeline**, **Side effects**, **Stacking**, **Lifestyle factors**, **Regulatory status**, Chemistry, Notes, numbered
  **References**, *Your records* (orders, spend, stock, protocols, doses) and Attachments. Empty sections are
  hidden, and sections longer than about a screen fold behind **Show more**.
- **Text formatting.** Text fields are plain text, shown formatted on the compound page:
  - lines starting with `•` or `-` become a bullet list, and lines starting with `1.` numbered steps;
  - `## Heading` on its own line becomes a subheading;
  - a short line followed by a list (e.g. "Suggested daily titration approach.") becomes its lead-in;
  - `Goal: …`, `Schedule: …` at the start of a line or bullet show the label in bold;
  - `[4]` links to reference 4, and web addresses become links;
  - a bullet that starts with an emoji (⚠️ ✅ ⭐) shows it in place of the dot. Text imported before 1.11 that
    starts with an icon's name glued to the sentence (`warningNo human data…`) is shown with the emoji.
- **References.** One per line. Lines starting with a number (`4. Journal – Title https://…`) form the numbered
  list that `[4]` points to; other lines (e.g. the page a section was imported from) are listed under *Sources*.
- **Quick reference card.** The compound page opens with icon rows (route, vial contents, final volume,
  concentration, one U-100 unit, typical dose, frequency, cycle length, half-life) beside a **default image**: an
  illustration picked by route (a vial for injections and anything else, a nasal spray for nasal, a pill bottle
  for oral and sublingual), labelled with the category, name, strength and route. Each compound keeps its own
  cap colour. Switching routes switches the picture. It is drawn by the app, not a product photo; a real image
  (e.g. a pill identifier) can take its place later.
- **Premixed solutions.** For compounds sold ready to use (testosterone, L-carnitine, multi-ingredient injectables),
  set **Form** to *Premixed solution* and enter the **concentration per mL** and **vial volume** instead of powder +
  water. Syringe units, the Quick reference (vial, concentration, one U-100 unit) and the vial picture (liquid, "Premixed
  solution") follow. Doses entered in mL always show syringe units. For a solution with several ingredients, list each
  per mL under *Blend composition* (`Taurine — 50 mg/mL`, `NAD+ — 100 mg/mL`) and dose in mL: each dose then shows what
  it contains (0.5 mL = Taurine 25 mg · NAD+ 50 mg · …).
- **Quick reference.** Enter the *standard vial* (mg or IU) and the *water to add* (mL); the page shows the
  concentration and how much one U-100 syringe unit holds, using the same maths as the Calculator.
- **Dosage chart.** In the edit form, add rows of *Weeks / phase, Dose, Unit, Frequency, Notes*. *To draw* is
  calculated from the standard vial and water (U-100 syringe, 100 units = 1 mL) and updates as you type; it is
  blank when the units don't fit (e.g. an mcg dose on an IU vial). On the compound page, **Protocol…** on a row
  opens a new protocol with that dose and route filled in. **Remove duplicate rows** drops repeated rows (same dose, unit, route,
  frequency and label, ignoring case and punctuation), keeping the first. Imports never add a row that is already
  in the chart, so reading the same page twice is harmless; text fields and References already skip text that is
  there.
- **Imported text isn't added twice.** Each imported section shows where it went (*✓ Added to IV protocol overview*).
  Before adding, its text is compared with every field, including other routes' tabs and Notes (ignoring case,
  spaces and punctuation): if most of it is already somewhere, it is held back with a message saying where, and the
  section offers **Move here** (takes the text out of the field it is in, e.g. to move cycling notes from the
  Protocol overview into the new Cycling section) or **Add anyway** for when you do want it in a second place. **Tidy duplicates in Notes** (under
  Notes) removes blocks another field already has, and blocks repeated within Notes.
- **Routes.** A compound has a *main route* and any number of *other routes* (e.g. Oxytocin: SubQ, also
  Nasal). Each dosage chart row can name its route (blank = the main route), so nasal and injected dosing sit
  in one chart. With more than one route, the compound page shows buttons to show one route at a time. For
  nasal rows, *To draw* is given in sprays of about 0.1 mL from the same vial and water; for oral, topical and
  similar routes it is left blank. Protocols have a route too, so a planned cycle records which way it's taken.
- **Route tabs.** The main route isn't offered under *Other routes*. Once another route is ticked, the form
  shows *Values for: SubQ (main) | Nasal* above Typical dose and in the Protocol section. On another route's tab,
  **Typical dose, Typical frequency, Protocol overview, Reconstitution and Storage** hold that route's own
  values; a blank one means "same as the main route" (shown as grey placeholder text). Everything else is shared.
  Values for a route that is unticked are dropped on save.
- The **dosage chart is per route** too: each tab shows and edits only its own rows, and new rows take that
  tab's route. The main tab holds rows without a route, rows for the main route, and rows for a route that
  isn't ticked, so nothing is ever hidden for good. On the main tab, changing a row's route moves it to that
  route's tab.
- While another route's tab is open, every shared field is **greyed out and locked**, along with PubChem
  lookup and Attachments, so only that route's differences can be edited. Import from page can still fill
  the route's own fields (and adds its source to References); anything else asks you to switch to the main tab.
- On the compound page the Route tile's small print (*also Nasal ⇄*) is a switch: click it to show the next
  route. Tiles and sections then use that route's values where it has its own (marked with the route's
  name) and the dosage chart shows that route's rows.
- Charts read by Import from page pick up a route named in the row (intranasal, SubQ, IM, oral…).
- **Evidence.** Each chart row can say where its numbers come from: *Clinical trial*, *Approved label*,
  *Animal / lab study*, *Vendor / protocol site* or *Anecdotal*. It's shown as a badge on the compound page and
  copied into the notes of a protocol started from that row.
- **Tools.** In the compound form, PubChem lookup, Clinical trials and Import from page sit under a **Tools**
  button at the top, folded away until you open it. It stays open or closed the way you left it.
- **Images.** A compound can have up to 12 pictures besides the default one: upload images (several at once;
  they are shrunk to 1200 px in the browser and stored in the app's `images/` folder under a content hash, which is
  kept out of git) or add links to images on the web, each with a caption, in the order you set. From the
  pill identifier, **Add as extra image** adds another pill (say the 25 mg next to the 10 mg). With more than one
  picture, the Quick reference picture cycles every 5 seconds, pausing while the mouse is over it or it has
  focus; ‹ and › appear left and right on hover (always on touch screens), the dots below jump to a picture, and
  the arrow keys work when it is focused. It doesn't cycle by itself if the system asks for reduced motion. In demo
  mode uploads go to the demo's temporary folder.
- The Quick reference **Pill** row follows the picture being shown: an extra pill shows its own description,
  strength, imprint and NDC. An uploaded or linked picture can have **Pill details** entered by hand in the form
  (description, strength, imprint as `front;back`, NDC, maker); a picture without any uses the saved pill.
- **Benefits / Side effects, Results & timeline, Stacking.** *Benefits* and *Side effects* are separate sections (in
  1.25 the old combined *Benefits & side effects* text was split: a `## heading` goes by its heading, other lines by
  whether they are about side effects, reactions, risks or safety, and a list introduced by such a line goes with it;
  nothing was dropped, but check yours). *Results & timeline* holds what to expect and when, *Stacking / related
  protocols* what a compound is combined with. Imports fill them: FDA label adverse reactions and side-effects sections go to
  Side effects, effects and benefits sections to Benefits, stacking sections to Stacking, and
  web-page headings like "Results timeline" or "What to expect week by week" to Results & timeline.
- **Cycling.** An optional section for on/off periods, breaks or washouts and how long to run a compound, shown after
  the Protocol overview. Like the protocol overview it can differ by route (its own value on each route tab; blank =
  same as the main route). *Cycle length* in the Quick reference stays the one-line summary. Imports offer cycling
  sections for it: headings such as *Cycling Details*, and others about cycles, on/off,
  washouts or breaks.
- **Research categories.** Each compound can be tagged with what it is researched for: Bodybuilding, Beauty, Weight
  loss, Healing, Anti-aging, Sleep, Sexual health, Cognitive, Immune and Metabolic (a page's category tags or *Category* key fact
  ticks them in one click), plus Cardiovascular (blood pressure, cholesterol, heart
  and stroke risk: statins, ARBs) and Hormonal (testosterone, hCG, fertility, thyroid, gonadotropins) for medications,
and Bioregulators (Khavinson-style short peptides such as Vilon, Cortagen, Cartalax). **Bioregulator** is also a
compound type in the Category list, next to Peptide and Peptide blend.
  The FDA label and Import from page offer them as a *Categories* chip. The Compounds list has a *Research* column and a row of
  category buttons (with counts) to show one category, alongside the other filters and search; *No category* finds
  the untagged ones. On a compound page the category tags open the list filtered to that category.
- **Pharmacology & safety.** Optional sections: *Mechanism of action*, *Pharmacokinetics*, *Contraindications*,
  *Warnings & precautions* and *Drug interactions*, each with its own place on the compound page and in the side
  navigation. Web pages with those headings are offered for them by Import from page.
- **FDA label.** In Import from page, **FDA label** reads the compound's label from DailyMed (by name and aliases).
  Label sections carry standard codes, so each goes to the right field: mechanism of action and
  pharmacodynamics, pharmacokinetics (with half-life suggestions), contraindications, warnings and precautions
  (and boxed warnings), drug interactions, adverse reactions (Side effects), dosage and administration
  (Protocol overview), indications and clinical studies (Research applications), how supplied and storage; the
  rest (overdosage, description, special populations…) can go to Notes. The best label is picked automatically:
  prescription labels are searched first, then over-the-counter ones (veterinary and bulk labels only if there are
  none), and short names also search their generic names (HCG → chorionic gonadotropin, HGH → somatropin, Test C →
  testosterone cypionate). Single-ingredient labels come before combinations ("ATORVASTATIN CALCIUM" counts as
  atorvastatin), brands before generics, and among the first few the one chosen is a human, approved (not
  homeopathic) label, preferring the original brand (NDA/BLA, not an authorized generic) and the maker's own label
  over a repackager's copy: Lipitor for atorvastatin, Cialis for tadalafil, Stromectol for ivermectin, Pregnyl for
  HCG. A menu switches to another of the compound's labels. Long sections are shortened, with the full text on DailyMed. US-approved medications only.
  The label's *Indications and usage* also gives a **Categories** chip: only sentences that state a use are read
  ("indicated for…", "to reduce the risk of…", "adjunct to diet…", and the bullets under them; older labels' bare
  bullets otherwise), and *Limitations of use* and "not established / not indicated" sentences are skipped, so a
  statin gets Cardiovascular + Metabolic, Cialis Sexual health, Provigil Sleep, Pregnyl and Depo-Testosterone
  Hormonal, antibiotics and antivirals Immune.
- **Peptide reference sites.** Peptide Reference, Peptide Catalog, PeptidEdge and peptibase used to have their own
  buttons and code. Since 1.65 they are **source recipes** like any other site: a button under *Your sources* finds
  the compound's page (by its address pattern, or from the site's sitemap when the name differs) and marks the
  sections you use, and the generic reader turns their dosing tables and dose lines into baseline chart rows and their
  key facts into typical dose, frequency, route and category chips. A recipe can be renamed, changed or deleted like
  your own. Their prose is the site's own writing: keep it short or reword it before sharing it, for example in an
  exported compounds file. PeptidEdge's terms allow reuse **with attribution to PeptidEdge.com and the cited
  sources**: the page is added to References whenever anything from it is used.
- **Sites that don't allow automated reading.** Some sites' terms forbid scrapers and republishing:
  peptidedosages.com and peptideinitiative.com so far (`RESTRICTED_SITES` in `app.py`). **Read page** declines their
  addresses. Open the page in your browser and use **Paste text** instead, with the address in *Copied from* so it is
  cited; text pasted from those sites is flagged, and its References line is marked
  `[pasted; site terms: no republishing]`, so you can keep it for your own reference and reword it (or keep only the
  numbers) before sharing it. The four peptide reference sites above were checked: Peptide Reference and
  Peptide Catalog have no such terms, PeptidEdge allows reuse with attribution, and peptibase allows automated
  reading of its peptide pages (robots.txt) while reserving its content, which suits a private library.
- **Pill identifier.** Under Tools, *Search DailyMed* reads the FDA labels for the compound's name and aliases
  (a trailing SR/XR/ER is dropped if nothing matches) or for an NDC you type. Every label describes each tablet
  and capsule: colour, shape, size in mm, score and imprint per side. The same pill sold by several labellers or
  repackagers is listed once with all their names and NDCs; single-ingredient products come first. Each pill is
  drawn front and back from that description (filter by imprint, colour, maker or strength to find yours). **Use
  this pill** saves it on the compound (with the label in References, and Oral as the route if none is set), and
  the Quick reference shows the drawn pill instead of the bottle, with a *Pill* row (description, imprint, NDC).
  Pills already chosen are highlighted and tagged *Saved pill* or *Extra image*, and their buttons become
  **Remove this pill** / **Remove extra image**. Where a label includes an official pill photo it is linked. Data: DailyMed (U.S. National Library of
  Medicine), free and without a key; up to 20 labels are read per search. US-labelled medications only.
- **Clinical trials.** Under Tools in the compound form, *Search ClinicalTrials.gov* finds registered human studies that
  give the compound (searching its name and aliases; add a keyword such as `intranasal` to narrow). Studies
  that only mention it, and placebo arms, are left out. Each arm's dose, route, frequency and duration are read
  from the registry text and listed with that text, the phase, status, size and conditions; studies with a
  stated dose, posted results and later phases come first. Tick the arms you want and **Add selected to dosage
  chart**: they are appended as *Clinical trial* rows (notes give the NCT number) and each trial goes into
  References. Doses per kg are flagged. The text is read by rules, not by a person, so check each row against
  the study. It reads the first 60 matches; the link opens the full search on the ClinicalTrials.gov site.
- On another route's tab the Clinical trials panel stays usable: results start filtered to that route, and
  added rows go to that route's chart (a row whose route isn't stated takes the tab's route).
- **Outcomes.** The registry has no "it worked" flag, but studies with posted results say a lot. Each study
  shows a badge: *Primary outcome significant (p < 0.05)*, *not significant*, *Results posted* (values but no
  statistical test) or *Stopped* with the reason. **Results** opens the primary outcome with each group's value
  (this compound's arms in bold) and the posted p-values, serious adverse events in this compound's arms, and
  results papers on PubMed. *With results only* hides the rest. p < 0.05 means a difference was found, not
  which way, so compare the group values. The badge is added to chart-row notes, and **Add summary to Research
  applications** writes a one-line summary there (with the trial and papers in References; main tab only).
- Saving or importing an order whose Product doesn't match any compound adds one, marked **New: review**.
  Saving its edit form clears the mark. A trailing strength is dropped (`BPC-157 10mg` → `BPC-157`).
- Orders, inventory, protocols and doses link to a compound by its name or any alias, ignoring case, spaces
  and punctuation, so `BPC 157`, `bpc-157` and `BPC157` are the same. Renaming a compound keeps the old
  name as an alias and renames it on protocols and doses.
- A name or alias can belong to only one compound. To combine two, open the one to remove and use
  **Merge into…**.
- Deleting a compound that still has orders is allowed; it is added again the next time one of those orders
  is saved.
- **PubChem** (in the edit form) reads a compound's record from PubChem (pubchem.ncbi.nlm.nih.gov, run by
  the NIH) through its public API, three requests per lookup:
  - **Look up by name** sends the name and aliases to find the CID. **Fill from CID** uses the number in
    the PubChem CID field. A placeholder record whose data "moved to" another CID is followed.
  - CID, formula and molecular weight are filled. Summary and Half-life are filled only when empty;
    half-life is read from the record's text (e.g. "approximately five days" → 120 h).
  - The panel lists the record's description, half-life, indication, drug classes, mechanism of action
    and storage text with the original source (DrugBank, ChEBI, LiverTox, ...). Buttons apply an entry
    to Summary, Notes or Storage, set another half-life value, or add a synonym as an alias. Each
    applied entry adds its source to References.
  - Nothing is saved until you press Save. Approved drugs have detailed records; most research peptides
    and blends have identity data only or aren't listed, and PubChem has no dosing information, so dose,
    frequency and reconstitution are entered by hand. Storage text, when present, is chemical-handling
    guidance from hazard databases.
- **Import from page** (in the edit form) reads a product page, article or other public web page and splits it
  into sections by heading:
  - Paste the link and press **Read page**. The app fetches that one page from this computer when you click,
    and nothing else. Only public `http(s)` addresses are accepted, never this computer or the local network.
  - If the site refuses (many shops block automated readers or show a bot check) or the page is built with
    JavaScript, open it in your browser, press Ctrl+A then Ctrl+C, and use **Paste text**. Headings on their own
    line become sections; tab-separated lines (copied tables) are read as rows. Pasted HTML works too.
  - Sections are labelled from their headings and offered for the matching field: Overview → Summary,
    Dosing / protocol → Protocol overview, Research → Research applications, Benefits, Side effects,
    Lifestyle, Regulatory status (regulatory, FDA, research-use and disclaimer sections), Storage,
    Reconstitution, and References (added one line each). Half-life, Specifications, Safety, FAQ and other
    sections can go to Notes. **Show all** lists sections not suggested. If the field already has text, the
    section is added below it.
  - Small subsections (numbered steps, FAQ questions, "In use" / "Light" under Storage) are folded into their
    section with `## ` subheadings, so a long page stays a manageable list.
  - Icons become emoji. Many sites draw icons with an icon font, where the page holds a word such as `warning`
    or a class such as `fa-check`; Material Icons / Symbols, Font Awesome and emoji images are converted
    (`warning` → ⚠️, `check_circle` → ✅, `star` → ⭐, `science` → 🔬, …). Icons that are page furniture (menus,
    arrows, carts) and names not in the app's table (`ICON_EMOJI` in `app.py`) are dropped.
  - The page's own furniture is left out: "On this page" link lists, author and date lines, supplier and share
    buttons. Reference entries keep their links, from "View Source" buttons or from linked titles, and arrive
    one per line, numbered as on the page.
  - A table on the page that reads like a dosing schedule (a *Week* / phase column and doses such as `250 mcg`)
    is offered as **Dosage chart: N rows**, which replaces the chart in the form. Quick-reference lines such as
    `Vial contents: 10 mg`, `Final volume: 2 mL` and `Cycle length: …` fill the matching fields.
  - **Found on the page** offers formula, molecular weight, PubChem CID, synonyms (as aliases), half-life values,
    CAS, sequence, purity, form and developer when the page lists them as `Label: value` or in a table. On
    WooCommerce shops it also reads the product's dosage options (e.g. `5 mg, 10 mg, 20 mg`) for Vial sizes.
  - Dosing text goes to Protocol overview, never to Typical dose. Each applied item adds the page, with the date
    it was read, to References. Nothing is saved until you press Save.
  - For a saved compound, **Attach link** adds the page as a link attachment and **Save text copy as attachment**
    stores the extracted text as a `.txt` file, in case the page changes or goes offline. These take effect
    immediately, like other attachment changes.
  - Vendor pages are marketing copy and are not checked against anything. Treat what you apply as unverified.
- **Attachments** appear at the bottom of a compound's page. In its edit dialog, upload files (PDF,
  images, text, CSV, Word/Excel/PowerPoint, up to 15 MB each) or add a link with a title. These changes
  take effect immediately, separately from Save. PDFs, images and text files can be previewed on the page.
  **Rename** changes the name an attachment is shown under (Enter saves, Esc cancels); a renamed file
  downloads under its new name, and its original file name stays listed beneath it.
  - Uploaded files are stored in the `attachments` folder next to `app.py` (ignored by git) under random
    names; the database records each file's title and original name. **Back up that folder together
    with the `.sqlite` file.** If a file goes missing, its entry is marked "file missing".
  - **Local library** (in the edit dialog) lists every attachment already uploaded or linked, searchable
    by name, file name or compound. **Add** attaches the same file or link to this compound too, without
    a second copy. Shared attachments show "Also on …" on the compound page; renaming one renames it
    everywhere.
  - **Remove** takes an attachment off this compound only. It is deleted (with its file) when no compound
    uses it any more. Deleting a compound works the same way, and merging compounds moves the
    attachments across. Links are only stored, not downloaded, so save a copy of anything that might go
    offline.
  - HTML and SVG files are not accepted, because a page opened inside the app could run scripts.

## Reading pages

**Import from page** works on any site: it splits the page into sections and offers what it recognises as buttons. That includes dosing tables (with weeks, or a Schedule column) and dose sentences such as “200-800 mcg subcutaneous daily or 500-1000 mcg oral daily”, offered as baseline dosage chart rows. It also reads Key facts such as Dose, Frequency, Route / Administration and Category, which become typical dose, frequency, route and research category buttons, plus half-life values (only the one right after the words “half-life”, so “2 half-lives (12–16 days)” isn't offered). Nothing is applied until you click.

## Source recipes

Import from page (in a compound's **Tools**) reads any page into sections and lets you send each one to a field.
A **source recipe** remembers those choices for a site, so the next page from that site is quicker.

- **Making one:** read a page (or paste its text with its address in *Copied from*), use the sections you want,
  then click **Remember for this site**. Headings that contain the compound's name (or an alias) are remembered
  with the name as a placeholder, so "BPC-157 Storage" also matches "TB-500 Storage" on the next page.
- **Using one:** when you read another page from that site, the remembered sections are marked *Remembered: …*
  and shown first, and **Apply remembered** fills them in one go. Nothing is filled in until you ask, and you can
  still use any section by hand. Choices you make later are added to the recipe the next time you click Remember.
- **When a site changes,** the recipe says how many remembered sections it found (for example "4 of 9"), and
  everything else works as before.
- **Each recipe is a button** under *Your sources* in Import from page. Clicking it finds the current compound on
  that site. The address is learned when you click Remember on a page whose address contains the compound's name:
  `site.com/peptides/bpc-157/` becomes `site.com/peptides/{slug}/`, and a search results page becomes a search
  (`?q={query}`). If the address misses (the page is named differently), you get likely pages to pick from, taken
  from the site's search or its sitemap. Pick one, and Remember again to teach the button.
- **Paste only:** for a site whose pages are built in the browser (the app reads nothing from them), or that you'd
  rather not have the app fetch, tick **Paste only** in the button's ⋯ menu or in Settings → Sources. The button
  then never fetches anything. It opens the paste box with the compound's page address filled in and a link to that
  page: copy the page in your browser (Ctrl+A, Ctrl+C), paste, and **Read text**.
- **The ⋯ next to each button** renames it (the button label), lists the remembered headings with **forget** for
  each one, **Undo last change** (back to the version before the last Remember, rename, forget or address edit;
  undo again to swap back), and **Delete**. **Close** (or a click elsewhere, or Esc) closes the menu; its changes are saved as you make them.
- **Settings → Sources** lists your recipes: rename, edit the address (`{slug}` is words-joined-by-dashes, `{slug_}`
  by underscores, `{slugx}` run together, `{query}` the name for a search box), undo, delete, see the remembered
  headings, and **Export** or
  **Import** them as a file to share. A recipe is only headings and field names, never code, so importing one
  is safe. The app ships with none, so it isn't tied to any particular site.

### Making a source on purpose

- **New source** (Settings → Sources, or next to *Your sources* in Import from page): give the button a name, the
  address of one compound's page on that site and which compound it is about (or tick *Paste only* and paste the
  page's text). **Read the page** lists its headings; pick a field for each one you want (the rest stay *Skip*).
  The page address becomes the button's address pattern (`…/peptides/bpc-157` → `…/peptides/{slug}`), shown with an
  example you can check and edit. **Save**, then **Try with another compound** to see how many fields it finds.
  Saving for a site you already have adds the new headings to that recipe.
- **By hand:** Settings → Sources → **Download an example** gives a file with one made-up site and a note on every
  part. Edit it and **Import recipes…**. The format:

  ```json
  {"format": 1, "kind": "peptide-tracker-source-recipes",
   "recipes": [{"host": "example.com", "name": "Example site",
                "lookup": "https://example.com/peptides/{slug}", "paste_only": false,
                "mapping": [{"heading": "How does {compound} work?", "field": "mechanism_of_action"},
                            {"heading": "Storage", "field": "storage"}]}]}
  ```

  - `host`: the site without `https://` or `www.`. `name`: the button label.
  - `lookup` (optional): a compound's page address with `{slug}` (`bpc-157`), `{slug_}` (`bpc_157`), `{slugx}`
    (`bpc157`) or `{query}` (a search page) where the name goes. Without it, the button offers likely pages.
  - `paste_only` (optional): `true` and the app never fetches the site.
  - `mapping`: one entry per heading. Write `{compound}` where the heading has the compound's name. Case,
    punctuation and small words don't matter, and close wording still matches. Two headings may share a field.
  - `field` is one of: `summary` (Overview), `protocol_overview`, `cycling`, `reconstitution`, `storage`,
    `stacking`, `research_applications`, `benefits`, `results_timeline`, `side_effects`, `mechanism_of_action`,
    `pharmacokinetics`, `contraindications`, `warnings`, `drug_interactions`, `lifestyle`, `regulatory_status`,
    `components` (Blend composition), `reference_links` (References) or `notes`.

## Recent reads

Every page read in **Import from page** (an address, pasted text, a source button, the FDA label or a site button) is kept in your database with its sections. **Recent reads** (folded, under the buttons) lists this compound's reads first and other compounds' reads under a fold. **Open** shows a read again from the saved copy, with no internet needed, so you can still use its sections if the site changes or goes offline. **Read again** reads it live (not for pasted text), and **×** deletes it. Reading the same page for the same compound again replaces the earlier read; the latest 200 are kept.

## Saved copies of tests

Test / COA links point at lab sites, which can go offline or remove a test. You can keep a copy of any test on
this computer (in `attachments/test-copies`). It's optional, and nothing is downloaded unless you ask.

- **Adding one:** under each test link, on the order or inventory card and in its edit form, a folded
  **Keep a local copy (optional)** offers **Save from link** (the app downloads it, where the site allows) or
  **Upload a file** (a PDF or image). With it unfolded you can also drop a file on it or paste a screenshot.
- **Seeing it:** once saved, the card shows **Saved copy** with a small preview (it opens even when the lab
  site is down), and the Orders and Inventory lists show a small 📄 next to the test.
- **When Save from link can't work:** many lab sites block automatic downloads (Janoshik's bot protection),
  need you to sign in, or build the page in the browser. The app says so and doesn't try to get around it.
  Open the test in your browser, save it as a PDF (Ctrl+P) or take a screenshot (Win+Shift+S), and upload that.
  There are no site-specific scrapers, since those break whenever a site changes.
- **Advanced:** Settings → Test copies → *Advanced* tries every test link that has no copy, and lists the
  ones that still need one, by site.
- Saved web pages open sandboxed (no scripts). Copies are files, so back up the `attachments` folder along with
  your database.

## Starter compounds

The app comes with a small set of established compounds in `library/seed.json`: approved medicines summarized
from their FDA labels and pivotal trials, each with an **Evidence** level and its sources. Every database gets
them. They carry a **Starter** badge on the compound page.

- **Your edits always win.** If you already have a compound with the same name or alias, it is linked to the
  starter entry, and only its empty fields are filled in. When an app update changes the starter set, fields you
  never edited are updated. Any field you changed is kept as it is.
- **Settings → Starter compounds** shows what the last update added, linked, updated, and kept because you had
  edited it.
- **Deleting** a starter compound keeps it deleted. Settings lists it with a **Restore** button.
- **Merging** a starter compound into another one moves the starter link to the compound you keep.
- The starter set is reference information, not medical advice. Anecdotal reports go under
  [Anecdotal experiences](#anecdotal-experiences), never into these profiles.

## Anecdotal experiences

Each compound page has an **Anecdotal experiences** section below the profile, for reports that aren't
established evidence: forum posts, podcasts, videos, practitioners, articles, friends, and your own runs.
They are kept in their own table, so they never mix with the profile fields.

- **An experience** records the source (type, who or where, link, date), the protocol described (dose, unit,
  frequency, duration, route), the effects and side effects reported, a 1–5 rating, tags, and the account in
  their words. The section shows how many reports there are and their average rating.
- **Fill from link** at the top of the form reads a page (or text you paste): the source name, date, an excerpt,
  and the first dose, schedule, duration and route it mentions. Only empty fields are filled; check them before
  saving. Sites that don't allow automated reading are declined, as in Import from page.
- **Add my experience** starts a report with source *Me*, filled in from your latest protocol for the compound
  (dose, schedule, route) and your dose log (how many weeks, from when to when, doses logged).
- **Use as protocol** makes an active protocol from an experience, starting today, with its notes saying it is
  anecdotal and where it came from. The protocol opens so you can adjust it, and the experience links to it.
- The profile's **Results & timeline** and **Stacking** sections carry a **Community-sourced** badge and note,
  since they usually come from user reports and community or vendor sites rather than labels or trials.
- Merging compounds moves their experiences to the compound you keep; deleting a compound deletes its
  experiences. Settings → Export includes `experiences.csv`.

## Compounds file (export and import)

Compound profiles are kept in your database with everything else, so your compound list and notes never end
up in the repository. Uploaded compound pictures are kept in the app's `images/` folder, which git ignores.

- **Settings → Compounds file → Export compounds** saves every compound profile, notes included, as a JSON file.
  Orders, inventory, doses and attachments are not in it.
- **Import compounds** reads such a file into the open database, matching compounds by name. New ones are
  added. For ones you already have, only empty fields are filled in, unless you tick **Replace fields of
  compounds I already have**. Ids in the file are ignored, so a file from another database is safe to import.
- Before 1.51 the app mirrored compounds to `library/compounds.json` in the app folder. A database from
  before 1.51 takes that file in once when it is first opened, if the file is still there. After that the
  file is not read or written, and it can be deleted.
- Database backups include compounds, so restoring a backup brings its compounds back.

## Versions and backups

- The app's version is `APP_VERSION` in `app.py`; each database remembers the version that last opened it.
- When the app opens a database last used by a **different version**, or one whose structure needs an
  upgrade, it first copies the database to a `backups` folder next to the `.sqlite` file, e.g.
  `backups\petides_2026-11-05_210432_auto-v1.5.0-to-v1.6.0.sqlite`. The copy uses SQLite's backup
  API, so it is consistent even while the `-wal` file holds recent changes. If the backup fails, the
  database is not opened or changed and the error says why.
- A banner then says which version was detected, where the backup went, and what changed. It stays
  until you press **Dismiss**. The console shows the same message at startup.
- **Settings → Version & backups** shows the version, the backup folder and recent backups, and has
  **Back up now**. The latest 10 automatic backups are kept; manual ones are never deleted.
- Backups cover the database only. Copy the `attachments` folder separately.
- To restore, close the app and copy a backup over the `.sqlite` file (delete the `-wal` and `-shm`
  files next to it first), or point Settings → Database at the backup file.
- **When you change the app:** bump `APP_VERSION` and add a line to `CHANGELOG` in `app.py`. That is
  what triggers the backup and the notice.

## Notes

- **Saved reconstitutions** have no tab of their own. **Save recon** on the Draw, Recon Liquid or Nasal Spray calculator records the mix
  (date, compound, inventory vial, vial amount, water, dose, units, syringe, how often; nasal ones keep
  spray volume, sprays per dose, times per day and priming sprays) with notes on why;
  picking a vial fills in the compound and amount, and can count as opening one. **Load saved** lists
  them with their notes, opening on that calculator's kind (injection or nasal): **Use** fills that calculator, **Edit** changes or deletes one. Settings exports
  them as `recons.csv`.
- **Edit dialogs** close when you click outside them; if anything was changed you are asked before
  it is discarded (Escape asks too). Save and Cancel stay pinned at the bottom of long forms.
- **Spend** treats an order's Price as the total for that line by default. Tick the box in Settings if
  your prices are per unit.
- **Active levels** is a rough estimate: each logged dose decays exponentially by the compound's
  half-life. Only compounds with a half-life set are plotted. Semaglutide, tirzepatide and retatrutide
  are pre-filled with published approximate values; check and edit them on the Compounds tab.
- The calculator assumes a U-100 insulin syringe (100 units = 1 mL).
- IU measures biological activity and is defined per substance, so the converter's IU ↔ mass needs a
  compound: HGH 3 IU/mg (USP), recombinant hCG 26 IU/mcg (Ovitrelle label), follitropin alfa 13.6 IU/mcg
  (Gonal-f label), human insulin 28.8 IU/mg, vitamin D 40 IU/mcg. Urinary hCG has no fixed figure (bioassay
  potency); **Other** takes your own IU per mg from the product label or COA.
- To back up by hand, use Settings → Back up now, or copy the `.sqlite` file with the app closed.

## Development

- Turn on the privacy hooks once per clone: `git config core.hooksPath .githooks`. The pre-commit hook
  runs `python tools/privacy_check.py` on staged changes, and the pre-push hook checks every outgoing commit.
  Run `python tools/privacy_check.py --all` (tracked files) or `--history` (all commits) before sharing the repo.
- **Tests.** `python -m unittest` runs the unit tests (about 4 seconds, standard library only). They run in
  temporary folders, so your database and settings are never touched, and the pre-commit hook runs them whenever
  code, starter data or tests are staged. Browser tests use Playwright: run `npm install` once, then
  `npm run test:e2e` (or `npm test` for both). They start the app in demo mode on port 8799 and use the Microsoft
  Edge already installed (set `PW_CHANNEL=chrome` to use Chrome). Any JavaScript error on a page fails the test.
- Anything private (API keys, notes, personal search terms in `.secrets/private-patterns.txt`) goes in
  `.secrets/`, which git ignores. Allow a false positive in `tools/privacy-allow.txt`.

## License

MIT: see [LICENSE](LICENSE). Starter compound summaries are written from public FDA labels and the studies they cite.
