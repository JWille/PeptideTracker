# PeptideTracker: the full guide

A reference for every feature. The [README](../README.md) gives an overview of the tabs with screenshots and
explains how the application works; this guide covers setup, each tab and each tool in detail.

## Start

```
run.bat                                  # or: python app.py   (python3 on macOS / Linux)
python app.py --db "D:\Data\peptides.sqlite"
```

On first run the browser asks for the database path. The path is stored in `%APPDATA%\PeptideTracker\config.json`
and can be changed in **Settings**. Pointing at a new path creates a new, empty database there; the previous file is
left untouched.

## Withings

Settings › **Withings** brings Withings readings into Log › Body metrics: weight, body fat, fat / lean / muscle / bone
mass and hydration (in **pounds**), blood pressure, pulse, SpO2, pulse wave velocity, VO2 max and vascular age,
nightly sleep (total, deep, light, REM, score, heart rate, times woken) and daily activity (steps, distance in miles,
active minutes, active calories).

Settings › Withings guides the connection in four steps. Each user registers a personal (free) Withings developer
app, so no keys are shared or stored in the code:

1. **Developer account.** Sign up at [developer.withings.com](https://developer.withings.com/dashboard/) (any e-mail
   address). If asked which cloud, choose **Withings public cloud**, not the US medical cloud.
2. **Create the app.** *Create an application* → *Public API integration* → accept the terms. Target environment:
   **Development**. The name, description and callback URL each have a Copy button in Settings. The suggested
   callback, `https://peptide-tracker.invalid/withings`, deliberately never loads (`.invalid` is a reserved name):
   the approval code stays in the address bar and nothing else sees it. Withings does not accept localhost; if it
   rejects the suggestion, any HTTPS address under the user's control works.
3. **Enter its keys.** Paste the app's Client ID and Client secret into Settings, with the same callback URL.
4. **Connect.** Sign in with the Withings account the devices use and select **Allow**. The tab then goes to the
   callback address (with the suggested one it shows *This site can't be reached*, which is expected). Copy the whole
   address from the address bar and paste it into Settings within 30 seconds; the connection completes and the first
   sync runs.

- The first sync reads all measurements and a year of sleep and activity. After that it syncs when the application
  starts and every 6 hours, or on **Sync now**; a reading that is synced again is updated in place, not repeated.
- The Client ID, secret and sign-in tokens are stored in `%APPDATA%\PeptideTracker\config.json` on the local
  computer, not in the database. **Disconnect** removes the sign-in; readings already imported remain.

## LAN access (phone or another computer)

```
run-lan.bat                              # or: python app.py --lan
```

- The server also listens on the computer's network address. The console and **Settings › LAN access** show a
  private link such as `http://192.168.1.20:8765/?key=…`. Open it once on each device; a cookie remembers it for a
  year. The computer running the application never needs the key.
- Devices without the key see an "Access key needed" page, and the API refuses them. **New key** in Settings
  replaces the key and revokes access for every device that had the old one.
- Switching databases and issuing a new key work only on the computer running the application.
- On first use, Windows Firewall may ask whether Python can use the network: allow **private networks** only. Use
  LAN access only on trusted networks (home Wi-Fi), not public or work networks: anyone there with the link can see
  and change everything.

## Demo mode

For showing the application without exposing real records:

```
demo.bat                                 # or: python app.py --demo
```

- It runs on port 8766 (so it can run alongside a normal session on 8765) with a **new temporary database of random
  sample data**: suppliers, about two dozen orders over the past year, inventory, three protocols with logged doses,
  and weight, heart-rate and sleep metrics. The data differs each time and is deleted when the application closes.
- **The regular database is never opened**, the stored database path is not changed, and Settings cannot switch to
  another database, so demo mode cannot be left from the browser. Restart without `--demo` to leave it.
- **Compounds** are the starter compounds that every new database receives. Edits to them are lost when the demo
  closes, like everything else.
- Attachments uploaded during a demo go to the temporary folder, not to the regular `attachments` folder.
- A banner at the top of every page indicates that demo mode is on.

## Importing spreadsheet exports

Settings → *Import spreadsheet (CSV)*, or from the command line:

```
python app.py --db "D:\Data\peptides.sqlite" --import orders="orders.csv" --import inventory="inventory.csv"
```

- Columns are matched by header name (Date, Product, Source, Dose, Vial/Box, Price, Test, Received, ...).
- 👍, ✅, yes, y, true, 1 or x in Received means yes; anything else (🚫, blank) means no. COA Recorded and
  Inventoried are not read from the sheet: they follow the data (an entry in Test; an inventory row using the order
  number).
- An `Order number` (or `Order #`) column is used as each order's number; orders without one are numbered from their
  date.
- Cells that do not fit a column (a price of `unk`, a quantity of `two boxes`, unnamed columns at the right edge) are
  kept with the row and shown at the bottom of its edit form.
- Rows with no Product / Item are treated as notes and skipped; the import lists their line numbers.
- Any Source / Group Buy Source name on imported orders that is not yet in **Sources** is added there.
- A **Sources** sheet needs a `Name` column (or `Source` / `Vendor`); `Icon`, `Description`, `Link` and `Notes` are
  optional. New names are added; for existing names only empty fields are filled, so edits made in the application
  are kept. Icons must be an emoji or an `https://` image link.
- Re-importing an updated export adds only new rows. Identical lines within one file are kept as separate records
  (two identical kits are two rows).

## Tabs

| Tab | Purpose |
|---|---|
| Dashboard | Today's schedule from active protocols, the **Dose diary** (today's and recent doses and notes, with **Record dose**), an active-level estimate, body metrics, stock / transit / spending cards, items needing attention, and spending by month and by source |
| Inventory | Each row opens a **card**: on hand, used, DOP/EXP, the compound's quick reference and picture, and the first test as a **QR code** for a phone to scan (or its text when it is not a link), with **Edit**, **Pull one**, **Order** and **Compound page**. The **item** name opens its compound; the **source** / **maker** opens it highlighted on the Sources tab. **Pull one** marks a vial, or a strip of pills, as used (Used +1, On hand −1, dose on hand reduced by one vial or strip). For pills in strips, set **Pills per strip**; On hand and Used then count strips, and a blank Dose on hand is calculated (on hand × pills per strip × strength). Rows for the same compound are **grouped** under one row with totals (lots, on hand, used, dose on hand when the units match); selecting the group shows each lot. **Archive** on an item's card removes it from the Inventory tab and from the Dashboard's stock counts; Settings › **Inventory archive** lists archived items (latest 5, **Show more**) with **Restore** and **Purge** / **Purge all**, and **Archive used up** archives every item with nothing on hand at once (protocols, doses and reconstitutions that used a purged item remain, without the link). **Order number** selects the order a row came from; an order can go into inventory only once (orders already there are greyed out) |
| Orders | Each row opens a **card**: product and dose, with **Order details** (order number, date, source and maker, group buy, pack × quantity, price, received / inventoried, transaction, tracking, links and other tests) beside the first test as a **QR code** (or its text), with **Edit**, **→ Inventory** (until it is inventoried) and **Compound page**. The **product** opens its compound; the **source** / **maker** opens it on the Sources tab. Filters: not received, no COA, not inventoried, no price. **→ Inventory** creates an inventory row from an order and closes the card (the Orders tab stays open; **Undo** in the message removes the new row). **Archive** on an order's card removes it from the Orders tab and from the Dashboard's to-do lists (it still counts in spending); Settings › **Order archive** lists archived orders (latest 5, **Show more**; an archived order's card has a muted header and a red **ARCHIVED** stamp) with **Restore**, and **Purge** / **Purge all** to delete them permanently (an inventory row from a purged order remains, without the order link). **Pack** is vials per box (`10`), or strips × pills for pills in strips (`10x10` = 10 strips of 10 pills); → Inventory then counts strips and fills in Pills per strip. Every order has a unique **Order number** (blank → generated from the date, `PT-20260513-01`; or entered by hand). **COA recorded** and **Inventoried** are indicators: set when Test has an entry, and when an inventory row uses the order number. **Second test** appears once Test has an entry, **Third test** once Second test does |
| Future Buys | Deals under consideration, as cards. One card is one deal: a name (if left blank, it is named after its items), a **picture of the ad** (upload, image link, or a screenshot pasted with **Ctrl+V** in the form), a link (**Open ad**), the offer's **end date**, optionally a source from Sources, and the **items** in it. Each item has its dose, pack, quantity and price each, marked Interested, Bought or Skip (Enter in an item line adds the next line). The card lists the items and their total (skipped items are struck through and not counted). The card's **picture** opens a larger view (‹ › for more pictures, *Open full size*, Esc to close; thumbnails in the form open it too); the rest of the card, or **Edit**, opens the form. Under each item, the form shows the **last price paid** for that compound and how the quoted price compares (per mg, or per vial when there is no dose). **Bought → orders** on a card turns the ticked items into orders, one per item, with the source, link, dose, pack, quantity and price filled in (price each × quantity, or per unit when Settings defines order prices as per unit); they are marked Bought, and the deal closes as Bought when nothing is left marked Interested. **Reminders:** from 7 days before a deal ends until its last day, it is listed under **Deals ending soon** on the Dashboard and counted on the Future Buys tab, with one reminder per deal regardless of its number of items. Settings › **Future Buys** can also show a **desktop notification** once a day per deal while the application is open in a browser tab (the browser asks for permission first; notifications require http://127.0.0.1 or https, so they are not offered on a LAN address). Open deals are listed soonest-ending first with the days left (amber within 7 days, red on the last day); setting **Status** to Bought or Passed, or the end date passing, moves a deal into the folded **Closed** group. Renaming a source updates its future buys too. Export CSV saves the list |
| Sources | Vendors, group buys and makers: name, icon (emoji, uploaded image or https link), description, link, notes. Each row opens a **card**: orders as seller and as maker, spending, last order, items in stock, recent orders and inventory (each opens its own card), and a **QR code** for its link (with several links, one can be selected). Sources fill the Source and Group buy source / maker drop-downs on orders (**+ New source…** adds one on the spot). Renaming a source updates the orders, inventory and future buys that use it |
| Compounds | One entry per compound: category, route of administration (SubQ, IM, IV, oral, sublingual, nasal, topical, transdermal, inhaled, eye drops, rectal, other), aliases, summary, a quick reference (standard vial, water, concentration, typical dose and frequency, cycle length, half-life, vial sizes), a dosage chart, protocol overview, reconstitution, storage, research applications, benefits and side effects, lifestyle factors, regulatory status, chemistry (PubChem CID, formula, weight), numbered references and notes, with a side navigation on its page. Profiles can be filled from PubChem or from a web page (**Import from page**). Each compound shows its orders, spending, inventory, protocols and doses. **Merge into…** folds a duplicate or misspelling into another compound |
| Protocols | Dosing schedules (daily, every N days, specific weekdays, times per day). Each row opens a **card**: dose, schedule, status, dates, the amount to draw, the compound's quick reference, a **QR code** for the test of the inventory item it uses, and its logged doses, with **Log dose**, **Inventory item** and **Edit** |
| Journal | A day-by-day record of doses and notes, filterable by compound or route. **Record dose** asks for the route and then for *where*, depending on the route: an injection site on the body map (showing when each site was last used and which has rested longest), a nostril, an eye, an application area, or with food / fasted / before bed. Each dose can also record **how it went** (1–5), effects and side effects. **Add note** records anything that is not a dose: mood, energy, sleep, a symptom or side effect, with an optional compound and rating. The **injection-site map** (30 days, 90 days or a year) is on this tab; selecting a site records a dose there. Doses recorded before version 1.68 received their route from their protocol or compound |
| Log | The dose log and body metrics: weight and body composition, heart and blood pressure, sleep and activity, entered by hand or synced from [Withings](#withings); filters for Body, Heart, Sleep, Activity, Withings and Manual |
| Calculator | Four numbered sections with jump links. **Draw Calculator**: vial amount, water, dose (presets and − / + buttons), frequency and syringe size → units to draw, shown on a syringe drawing with per-draw, vial-holds and concentration tiles. **Recon Liquid Calculator** works backwards: vial, dose and the units to pull → water to add. **Nasal Spray Calculator**: amount, liquid, spray volume and dose → sprays per dose, sprays per bottle (less priming) and the days the bottle lasts; nasal compounds in the database are offered as presets. Below them, a unit converter (one pair at a time, with swap, copy, a table of common values and the formula): mass, volume (including U-100 syringe units), concentration, temperature, and IU ↔ mass per compound |
| Settings | The database path, sources (recipes), saved copies of tests, starter compounds, the compounds file, CSV import, whether an order's Price is per unit or per line, Future Buys reminders, version and backups, the **Order archive** and **Inventory archive**, CSV export, LAN access and Withings |

## Price history

A compound's page has a **Price history** section once a price exists for it: prices paid on orders (solid dots) and
prices quoted in Future Buys (hollow dots; kept after a deal ends or is passed), coloured by source, with the latest
and lowest price paid and the lowest quote. **Per mg** (per IU for products sold in IU) compares different vial
sizes; **Per vial** divides a box by its pack (`10` = 10 vials, `10x10` = 100 pills). An order's price is for the
whole order, or for one box when Settings › "Order Price is per unit" is on. **All prices** lists every price, with a
button to open its order or deal.

## Compounds

- **Compound page layout.** A side navigation (*On this page*) lists the sections that have content and highlights
  the one in view; in a narrow window it becomes a row of buttons at the top. At-a-glance tiles show route, standard
  vial, concentration, typical dose, frequency, cycle length and half-life. Then: Overview, **Dosage chart**,
  **Protocol overview**, Reconstitution, Storage, **Research applications**, **Benefits**, **Results & timeline**,
  **Side effects**, **Stacking**, **Lifestyle factors**, **Regulatory status**, Chemistry, Notes, numbered
  **References**, *Your records* (orders, spending, stock, protocols, doses) and Attachments. Empty sections are
  hidden, and sections longer than about one screen fold behind **Show more**.
- **Text formatting.** Text fields are plain text, shown formatted on the compound page:
  - lines starting with `•` or `-` become a bullet list, and lines starting with `1.` become numbered steps;
  - `## Heading` on its own line becomes a subheading;
  - a short line followed by a list (e.g. "Suggested daily titration approach.") becomes its lead-in;
  - `Goal: …` or `Schedule: …` at the start of a line or bullet shows the label in bold;
  - `[4]` links to reference 4, and web addresses become links;
  - a bullet that starts with an emoji (⚠️ ✅ ⭐) shows it in place of the dot. Text imported before version 1.11
    that starts with an icon's name joined to the sentence (`warningNo human data…`) is shown with the emoji.
- **References.** One per line. Lines starting with a number (`4. Journal – Title https://…`) form the numbered list
  that `[4]` points to; other lines (e.g. the page a section was imported from) are listed under *Sources*.
- **Quick reference card.** The compound page opens with icon rows (route, vial contents, final volume,
  concentration, one U-100 unit, typical dose, frequency, cycle length, half-life) beside a **default image**: an
  illustration chosen by route (a vial for injections and anything else, a nasal spray for nasal, a pill bottle for
  oral and sublingual), labelled with the category, name, strength and route. Each compound keeps its own cap
  colour, and switching routes switches the picture. The illustration is drawn by the application, not a product
  photo; a real image (e.g. from the pill identifier) can replace it.
- **Premixed solutions.** For compounds sold ready to use (testosterone, L-carnitine, multi-ingredient injectables),
  set **Form** to *Premixed solution* and enter the **concentration per mL** and **vial volume** instead of powder +
  water. Syringe units, the quick reference (vial, concentration, one U-100 unit) and the vial picture (liquid,
  "Premixed solution") follow. Doses entered in mL always show syringe units. For a solution with several
  ingredients, list each per mL under *Blend composition* (`Taurine — 50 mg/mL`, `NAD+ — 100 mg/mL`) and dose in mL;
  each dose then shows its contents (0.5 mL = Taurine 25 mg · NAD+ 50 mg · …).
- **Quick reference.** Enter the *standard vial* (mg or IU) and the *water to add* (mL); the page shows the
  concentration and how much one U-100 syringe unit holds, using the same calculation as the Calculator.
- **Dosage chart.** In the edit form, add rows of *Weeks / phase, Dose, Unit, Frequency, Notes*. *To draw* is
  calculated from the standard vial and water (U-100 syringe, 100 units = 1 mL) and updates while typing; it is blank
  when the units do not fit (e.g. an mcg dose on an IU vial). On the compound page, **Protocol…** on a row opens a new
  protocol with that dose and route filled in. **Remove duplicate rows** drops repeated rows (same dose, unit, route,
  frequency and label, ignoring case and punctuation), keeping the first. Imports never add a row that is already in
  the chart, so reading the same page twice is harmless; text fields and References already skip text that is
  present.
- **Imported text is not added twice.** Each imported section shows where it went (*✓ Added to IV protocol
  overview*). Before adding, its text is compared with every field, including other routes' tabs and Notes (ignoring
  case, spaces and punctuation). If most of it is already present, it is held back with a message saying where, and
  the section offers **Move here** (takes the text out of the field it is in, e.g. to move cycling notes from the
  Protocol overview into the Cycling section) or **Add anyway** for a deliberate second copy. **Tidy duplicates in
  Notes** (under Notes) removes blocks that another field already has, and blocks repeated within Notes.
- **Routes.** A compound has a *main route* and any number of *other routes* (e.g. Oxytocin: SubQ, also Nasal). Each
  dosage chart row can name its route (blank = the main route), so nasal and injected dosing share one chart. With
  more than one route, the compound page shows buttons to display one route at a time. For nasal rows, *To draw* is
  given in sprays of about 0.1 mL from the same vial and water; for oral, topical and similar routes it is left blank.
  Protocols have a route too, so a planned cycle records how it is taken.
- **Route tabs.** The main route is not offered under *Other routes*. Once another route is ticked, the form shows
  *Values for: SubQ (main) | Nasal* above Typical dose and in the Protocol section. On another route's tab,
  **Typical dose, Typical frequency, Protocol overview, Reconstitution and Storage** hold that route's own values; a
  blank value means "same as the main route" (shown as grey placeholder text). Everything else is shared. Values for a
  route that is unticked are dropped on save.
- The **dosage chart is per route** too: each tab shows and edits only its own rows, and new rows take that tab's
  route. The main tab holds rows without a route, rows for the main route, and rows for a route that is not ticked,
  so nothing is ever permanently hidden. On the main tab, changing a row's route moves it to that route's tab.
- While another route's tab is open, every shared field is **greyed out and locked**, along with the PubChem lookup
  and Attachments, so only that route's differences can be edited. Import from page can still fill the route's own
  fields (and adds its source to References); anything else requires switching to the main tab.
- On the compound page, the Route tile's small print (*also Nasal ⇄*) is a switch that shows the next route. Tiles
  and sections then use that route's own values where it has them (marked with the route's name), and the dosage
  chart shows that route's rows.
- Charts read by Import from page pick up a route named in the row (intranasal, SubQ, IM, oral…).
- **Evidence.** Each chart row can state where its numbers come from: *Clinical trial*, *Approved label*, *Animal /
  lab study*, *Vendor / protocol site* or *Anecdotal*. It is shown as a badge on the compound page and copied into the
  notes of a protocol started from that row.
- **Tools.** In the compound form, PubChem lookup, Clinical trials and Import from page sit under a **Tools** button
  at the top, folded away until opened. It stays open or closed as last left.
- **Images.** A compound can have up to 12 pictures besides the default one: uploaded images (several at once; they
  are reduced to 1200 px in the browser and stored in the application's `images/` folder under a content hash, which
  is excluded from git) or links to images on the web, each with a caption, in a chosen order. From the pill
  identifier, **Add as extra image** adds another pill (for example the 25 mg next to the 10 mg). With more than one
  picture, the quick reference picture cycles every 5 seconds, pausing while the mouse is over it or it has focus;
  ‹ and › appear on hover (always on touch screens), the dots below jump to a picture, and the arrow keys work when it
  is focused. It does not cycle automatically when the system requests reduced motion. In demo mode, uploads go to
  the demo's temporary folder.
- The quick reference **Pill** row follows the picture being shown: an extra pill shows its own description,
  strength, imprint and NDC. An uploaded or linked picture can have **Pill details** entered in the form (description,
  strength, imprint as `front;back`, NDC, maker); a picture without any uses the saved pill.
- **Benefits / Side effects, Results & timeline, Stacking.** *Benefits* and *Side effects* are separate sections. (In
  version 1.25 the earlier combined *Benefits & side effects* text was split: a `## heading` goes by its heading,
  other lines by whether they concern side effects, reactions, risks or safety, and a list introduced by such a line
  goes with it. Nothing was dropped, but the result is worth checking.) *Results & timeline* holds what to expect and
  when; *Stacking / related protocols* holds what a compound is combined with. Imports fill them: FDA label adverse
  reactions and side-effects sections go to Side effects, effects and benefits sections to Benefits, stacking
  sections to Stacking, and web-page headings such as "Results timeline" or "What to expect week by week" to Results
  & timeline.
- **Cycling.** An optional section for on/off periods, breaks or washouts and how long to run a compound, shown after
  the Protocol overview. Like the protocol overview, it can differ by route (its own value on each route tab; blank =
  same as the main route). *Cycle length* in the quick reference remains the one-line summary. Imports offer cycling
  sections for it: headings such as *Cycling Details*, and others about cycles, on/off periods, washouts or breaks.
- **Research categories.** Each compound can be tagged with what it is researched for: Bodybuilding, Beauty, Weight
  loss, Healing, Anti-aging, Sleep, Sexual health, Cognitive, Immune and Metabolic (a page's category tags or
  *Category* key fact can tick them in one click), plus Cardiovascular (blood pressure, cholesterol, heart and stroke
  risk: statins, ARBs) and Hormonal (testosterone, hCG, fertility, thyroid, gonadotropins) for medications, and
  Bioregulators (Khavinson-style short peptides such as Vilon, Cortagen, Cartalax). **Bioregulator** is also a
  compound type in the Category list, next to Peptide and Peptide blend. The FDA label and Import from page offer
  categories as a *Categories* chip. The Compounds list has a *Research* column and a row of category buttons (with
  counts) to show one category, alongside the other filters and search; *No category* finds untagged compounds. On a
  compound page, the category tags open the list filtered to that category.
- **Pharmacology & safety.** Optional sections: *Mechanism of action*, *Pharmacokinetics*, *Contraindications*,
  *Warnings & precautions* and *Drug interactions*, each with its own place on the compound page and in the side
  navigation. Import from page offers web-page sections with those headings for them.
- **FDA label.** In Import from page, **FDA label** reads the compound's label from DailyMed (by name and aliases).
  Label sections carry standard codes, so each goes to the right field: mechanism of action and pharmacodynamics,
  pharmacokinetics (with half-life suggestions), contraindications, warnings and precautions (and boxed warnings),
  drug interactions, adverse reactions (Side effects), dosage and administration (Protocol overview), indications and
  clinical studies (Research applications), how supplied and storage; the remainder (overdosage, description, special
  populations…) can go to Notes. The best label is selected automatically: prescription labels are searched first,
  then over-the-counter ones (veterinary and bulk labels only if there are no others), and short names also search
  their generic names (HCG → chorionic gonadotropin, HGH → somatropin, Test C → testosterone cypionate).
  Single-ingredient labels come before combinations ("ATORVASTATIN CALCIUM" counts as atorvastatin), brands before
  generics, and among the first few the selected label is a human, approved (not homeopathic) label, preferring the
  original brand (NDA/BLA, not an authorized generic) and the manufacturer's own label over a repackager's copy:
  Lipitor for atorvastatin, Cialis for tadalafil, Stromectol for ivermectin, Pregnyl for HCG. A menu switches to
  another of the compound's labels. Long sections are shortened, with the full text on DailyMed. US-approved
  medications only. The label's *Indications and usage* also gives a **Categories** chip: only sentences that state a
  use are read ("indicated for…", "to reduce the risk of…", "adjunct to diet…", and the bullets under them; older
  labels' bare bullets otherwise), and *Limitations of use* and "not established / not indicated" sentences are
  skipped, so a statin gets Cardiovascular + Metabolic, Cialis Sexual health, Provigil Sleep, Pregnyl and
  Depo-Testosterone Hormonal, and antibiotics and antivirals Immune.
- **Peptide reference sites.** Peptide Reference, Peptide Catalog, PeptidEdge and peptibase previously had their own
  buttons and code. Since version 1.65 they are handled as **source recipes** like any other site: a button under
  *Your sources* finds the compound's page (by its address pattern, or from the site's sitemap when the name differs)
  and marks the sections in use, and the generic reader turns their dosing tables and dose lines into baseline chart
  rows and their key facts into typical dose, frequency, route and category chips. Such a recipe can be renamed,
  changed or deleted like any other. Their prose is the site's own writing and should be kept short or reworded
  before sharing, for example in an exported compounds file. PeptidEdge's terms allow reuse **with attribution to
  PeptidEdge.com and the cited sources**; the page is added to References whenever anything from it is used.
- **Sites that do not allow automated reading.** Some sites' terms forbid scrapers and republishing:
  peptidedosages.com and peptideinitiative.com so far (`RESTRICTED_SITES` in `app.py`). **Read page** declines their
  addresses. Open the page in a browser and use **Paste text** instead, with the address in *Copied from* so it is
  cited; text pasted from those sites is flagged, and its References line is marked
  `[pasted; site terms: no republishing]`, as a reminder to keep it for private reference and reword it (or keep only
  the numbers) before sharing. The four peptide reference sites above were checked: Peptide Reference and Peptide
  Catalog have no such terms, PeptidEdge allows reuse with attribution, and peptibase allows automated reading of its
  peptide pages (robots.txt) while reserving its content, which suits a private library.
- **Pill identifier.** Under Tools, *Search DailyMed* reads the FDA labels for the compound's name and aliases (a
  trailing SR/XR/ER is dropped if nothing matches) or for an entered NDC. Every label describes each tablet and
  capsule: colour, shape, size in mm, score and imprint per side. The same pill sold by several labellers or
  repackagers is listed once with all their names and NDCs; single-ingredient products come first. Each pill is drawn
  front and back from that description (filter by imprint, colour, maker or strength). **Use this pill** saves it on
  the compound (with the label in References, and Oral as the route if none is set), and the quick reference shows
  the drawn pill instead of the bottle, with a *Pill* row (description, imprint, NDC). Pills already chosen are
  highlighted and tagged *Saved pill* or *Extra image*, and their buttons become **Remove this pill** / **Remove extra
  image**. Where a label includes an official pill photo, it is linked. Data: DailyMed (U.S. National Library of
  Medicine), free and without a key; up to 20 labels are read per search. US-labelled medications only.
- **Clinical trials.** Under Tools in the compound form, *Search ClinicalTrials.gov* finds registered human studies
  that give the compound (searching its name and aliases; a keyword such as `intranasal` narrows the search). Studies
  that only mention it, and placebo arms, are left out. Each arm's dose, route, frequency and duration are read from
  the registry text and listed with that text, the phase, status, size and conditions; studies with a stated dose,
  posted results and later phases come first. Tick the arms to keep and select **Add selected to dosage chart**: they
  are appended as *Clinical trial* rows (the notes give the NCT number), and each trial goes into References. Doses
  per kg are flagged. The text is read by rules, not by a person, so each row should be checked against the study.
  The first 60 matches are read; the link opens the full search on the ClinicalTrials.gov site.
- On another route's tab, the Clinical trials panel remains usable: results start filtered to that route, and added
  rows go to that route's chart (a row whose route is not stated takes the tab's route).
- **Outcomes.** The registry has no "it worked" flag, but studies with posted results say a lot. Each study shows a
  badge: *Primary outcome significant (p < 0.05)*, *not significant*, *Results posted* (values but no statistical
  test) or *Stopped* with the reason. **Results** opens the primary outcome with each group's value (this compound's
  arms in bold) and the posted p-values, serious adverse events in this compound's arms, and results papers on
  PubMed. *With results only* hides the rest. p < 0.05 means that a difference was found, not in which direction, so
  the group values need comparing. The badge is added to chart-row notes, and **Add summary to Research
  applications** writes a one-line summary there (with the trial and papers in References; main tab only).
- Saving or importing an order whose Product matches no compound adds one, marked **New: review**. Saving its edit
  form clears the mark. A trailing strength is dropped (`BPC-157 10mg` → `BPC-157`).
- Orders, inventory, protocols and doses link to a compound by its name or any alias, ignoring case, spaces and
  punctuation, so `BPC 157`, `bpc-157` and `BPC157` are the same. Renaming a compound keeps the old name as an alias
  and renames it on protocols and doses.
- A name or alias can belong to only one compound. To combine two, open the one to remove and use **Merge into…**.
- Deleting a compound that still has orders is allowed; it is added again the next time one of those orders is saved.
- **PubChem** (in the edit form) reads a compound's record from PubChem (pubchem.ncbi.nlm.nih.gov, run by the NIH)
  through its public API, with three requests per lookup:
  - **Look up by name** sends the name and aliases to find the CID. **Fill from CID** uses the number in the PubChem
    CID field. A placeholder record whose data has "moved to" another CID is followed.
  - CID, formula and molecular weight are filled. Summary and Half-life are filled only when empty; the half-life is
    read from the record's text (e.g. "approximately five days" → 120 h).
  - The panel lists the record's description, half-life, indication, drug classes, mechanism of action and storage
    text with the original source (DrugBank, ChEBI, LiverTox, ...). Buttons apply an entry to Summary, Notes or
    Storage, set another half-life value, or add a synonym as an alias. Each applied entry adds its source to
    References.
  - Nothing is saved until **Save** is pressed. Approved drugs have detailed records; most research peptides and
    blends have identity data only or are not listed, and PubChem has no dosing information, so dose, frequency and
    reconstitution are entered by hand. Storage text, when present, is chemical-handling guidance from hazard
    databases.
- **Import from page** (in the edit form) reads a product page, article or other public web page and splits it into
  sections by heading:
  - Paste the link and select **Read page**. The application fetches that one page from the local computer when
    requested, and nothing else. Only public `http(s)` addresses are accepted, never the local computer or network.
  - If the site refuses (many shops block automated readers or show a bot check) or the page is built with
    JavaScript, open it in a browser, press Ctrl+A then Ctrl+C, and use **Paste text**. Headings on their own line
    become sections; tab-separated lines (copied tables) are read as rows. Pasted HTML works too.
  - Sections are labelled from their headings and offered for the matching field: Overview → Summary, Dosing /
    protocol → Protocol overview, Research → Research applications, Benefits, Side effects, Lifestyle, Regulatory
    status (regulatory, FDA, research-use and disclaimer sections), Storage, Reconstitution, and References (added
    one line each). Half-life, Specifications, Safety, FAQ and other sections can go to Notes. **Show all** lists the
    sections that are not suggested. If a field already has text, the section is added below it.
  - Small subsections (numbered steps, FAQ questions, "In use" / "Light" under Storage) are folded into their section
    with `## ` subheadings, so a long page remains a manageable list.
  - Icons become emoji. Many sites draw icons with an icon font, where the page holds a word such as `warning` or a
    class such as `fa-check`; Material Icons / Symbols, Font Awesome and emoji images are converted (`warning` → ⚠️,
    `check_circle` → ✅, `star` → ⭐, `science` → 🔬, …). Icons that are page furniture (menus, arrows, carts) and
    names not in the application's table (`ICON_EMOJI` in `app.py`) are dropped.
  - The page's own furniture is left out: "On this page" link lists, author and date lines, supplier and share
    buttons. Reference entries keep their links, from "View Source" buttons or from linked titles, and arrive one per
    line, numbered as on the page.
  - A table on the page that reads like a dosing schedule (a *Week* / phase column, or a Schedule column, and doses
    such as `250 mcg`) is offered as **Dosage chart: N rows**, which replaces the chart in the form. Quick-reference
    lines such as `Vial contents: 10 mg`, `Final volume: 2 mL` and `Cycle length: …` fill the matching fields.
  - **Found on the page** offers formula, molecular weight, PubChem CID, synonyms (as aliases), half-life values,
    CAS, sequence, purity, form and developer when the page lists them as `Label: value` or in a table. On
    WooCommerce shops it also reads the product's dosage options (e.g. `5 mg, 10 mg, 20 mg`) for Vial sizes.
  - Dosing text goes to Protocol overview, never to Typical dose. Each applied item adds the page, with the date it
    was read, to References. Nothing is saved until **Save** is pressed.
  - For a saved compound, **Attach link** adds the page as a link attachment, and **Save text copy as attachment**
    stores the extracted text as a `.txt` file in case the page changes or goes offline. These take effect
    immediately, like other attachment changes.
  - Vendor pages are marketing copy and are not checked against anything; anything applied from them is unverified.
- **Attachments** appear at the bottom of a compound's page. In its edit dialog, files can be uploaded (PDF, images,
  text, CSV, Word / Excel / PowerPoint, up to 15 MB each) or a link added with a title. These changes take effect
  immediately, separately from Save. PDFs, images and text files can be previewed on the page. **Rename** changes the
  name an attachment is shown under (Enter saves, Esc cancels); a renamed file downloads under its new name, and its
  original file name stays listed beneath it.
  - Uploaded files are stored in the `attachments` folder next to `app.py` (ignored by git) under random names; the
    database records each file's title and original name. **Back up that folder together with the `.sqlite` file.**
    If a file goes missing, its entry is marked "file missing".
  - **Local library** (in the edit dialog) lists every attachment already uploaded or linked, searchable by name, file
    name or compound. **Add** attaches the same file or link to this compound too, without a second copy. Shared
    attachments show "Also on …" on the compound page; renaming one renames it everywhere.
  - **Remove** takes an attachment off this compound only. It is deleted (with its file) when no compound uses it any
    more. Deleting a compound works the same way, and merging compounds moves the attachments across. Links are only
    stored, not downloaded, so a copy of anything that might go offline should be saved separately.
  - HTML and SVG files are not accepted, because a page opened inside the application could run scripts.

## Reading pages

**Import from page** works on any site: it splits the page into sections and offers what it recognises as buttons.
That includes dosing tables (with weeks, or a Schedule column) and dose sentences such as "200-800 mcg subcutaneous
daily or 500-1000 mcg oral daily", offered as baseline dosage chart rows. It also reads key facts such as Dose,
Frequency, Route / Administration and Category, which become typical dose, frequency, route and research category
buttons, plus half-life values (only the value directly after the words "half-life", so "2 half-lives (12–16 days)"
is not offered). Nothing is applied until a button is selected.

## Source recipes

Import from page (under a compound's **Tools**) reads any page into sections, each of which can be sent to a field. A
**source recipe** remembers those choices for a site, so the next page from that site takes less work.

- **Creating one:** read a page (or paste its text with its address in *Copied from*), use the sections needed, then
  select **Remember for this site**. Headings that contain the compound's name (or an alias) are remembered with the
  name as a placeholder, so "BPC-157 Storage" also matches "TB-500 Storage" on the next page.
- **Using one:** when another page from that site is read, the remembered sections are marked *Remembered: …* and
  shown first, and **Apply remembered** fills them in one step. Nothing is filled in until requested, and any section
  can still be used by hand. Later choices are added to the recipe the next time Remember is selected.
- **When a site changes,** the recipe reports how many remembered sections it found (for example "4 of 9"), and
  everything else works as before.
- **Each recipe is a button** under *Your sources* in Import from page. The button finds the current compound on that
  site. The address is learned when Remember is selected on a page whose address contains the compound's name:
  `site.com/peptides/bpc-157/` becomes `site.com/peptides/{slug}/`, and a search results page becomes a search
  (`?q={query}`). If the address misses (the page is named differently), likely pages are offered from the site's
  search or sitemap. Pick one, and select Remember again to teach the button.
- **Paste only:** for a site whose pages are built in the browser (the application reads nothing from them), or that
  should not be fetched, tick **Paste only** in the button's ⋯ menu or in Settings → Sources. The button then never
  fetches anything: it opens the paste box with the compound's page address filled in and a link to that page. Copy
  the page in a browser (Ctrl+A, Ctrl+C), paste it, and select **Read text**.
- **The ⋯ menu next to each button** renames it (the button label), lists the remembered headings with **forget** for
  each one, offers **Undo last change** (back to the version before the last Remember, rename, forget or address
  edit; undo again to swap back), and **Delete**. **Close** (or a click elsewhere, or Esc) closes the menu; its
  changes are saved as they are made.
- **Settings → Sources** lists all recipes: rename, edit the address (`{slug}` is words joined by dashes, `{slug_}`
  by underscores, `{slugx}` run together, `{query}` the name for a search box), undo, delete, view the remembered
  headings, and **Export** or **Import** them as a file to share. A recipe contains only headings and field names,
  never code, so importing one is safe. The application ships with none, so it is not tied to any particular site.

### Creating a source directly

- **New source** (Settings → Sources, or next to *Your sources* in Import from page): enter a button name, the address
  of one compound's page on that site and which compound it is about (or tick *Paste only* and paste the page's
  text). **Read the page** lists its headings; choose a field for each one to keep (the rest stay *Skip*). The page
  address becomes the button's address pattern (`…/peptides/bpc-157` → `…/peptides/{slug}`), shown with an example
  that can be checked and edited. **Save**, then **Try with another compound** to see how many fields it finds.
  Saving for a site that already has a recipe adds the new headings to that recipe.
- **By hand:** Settings → Sources → **Download an example** gives a file with one invented site and a note on every
  part. Edit it and use **Import recipes…**. The format:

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
  - `paste_only` (optional): `true` means the application never fetches the site.
  - `mapping`: one entry per heading. Write `{compound}` where the heading contains the compound's name. Case,
    punctuation and small words do not matter, and close wording still matches. Two headings may share a field.
  - `field` is one of: `summary` (Overview), `protocol_overview`, `cycling`, `reconstitution`, `storage`, `stacking`,
    `research_applications`, `benefits`, `results_timeline`, `side_effects`, `mechanism_of_action`,
    `pharmacokinetics`, `contraindications`, `warnings`, `drug_interactions`, `lifestyle`, `regulatory_status`,
    `components` (Blend composition), `reference_links` (References) or `notes`.

## Recent reads

Every page read in **Import from page** (an address, pasted text, a source button, the FDA label or a site button) is
kept in the database with its sections. **Recent reads** (folded, under the buttons) lists the current compound's
reads first and other compounds' reads under a second fold. **Open** shows a read again from the saved copy, without
network access, so its sections remain usable if the site changes or goes offline. **Read again** reads it live (not
available for pasted text), and **×** deletes it. Reading the same page for the same compound again replaces the
earlier read; the latest 200 are kept.

## Saved copies of tests

Test / COA links point at lab sites, which can go offline or remove a test. A copy of any test can be kept on the
local computer (in `attachments/test-copies`). This is optional, and nothing is downloaded unless requested.

- **Adding one:** under each test link, on the order or inventory card and in its edit form, a folded **Keep a local
  copy (optional)** offers **Save from link** (the application downloads it, where the site allows) or **Upload a
  file** (a PDF or image). When unfolded, it also accepts a dropped file or a pasted screenshot.
- **Viewing it:** once saved, the card shows **Saved copy** with a small preview (it opens even when the lab site is
  down), and the Orders and Inventory lists show a small 📄 next to the test.
- **When Save from link cannot work:** many lab sites block automatic downloads (Janoshik's bot protection), require
  a sign-in, or build the page in the browser. The application reports this and does not try to work around it.
  Open the test in a browser, save it as a PDF (Ctrl+P) or take a screenshot (Win+Shift+S), and upload that. There
  are no site-specific scrapers, since those break whenever a site changes.
- **Advanced:** Settings → Test copies → *Advanced* tries every test link that has no copy, and lists by site the
  ones that still need one.
- Saved web pages open sandboxed (no scripts). Copies are files, so the `attachments` folder needs backing up along
  with the database.

## Starter compounds

The application comes with a small set of established compounds in `library/seed.json`: approved medicines
summarised from their FDA labels and pivotal trials, each with an **Evidence** level and its sources. Every database
receives them. They carry a **Starter** badge on the compound page.

- **Local edits always take precedence.** If a compound with the same name or alias already exists, it is linked to
  the starter entry, and only its empty fields are filled in. When an application update changes the starter set,
  fields that were never edited are updated; any field that was changed is kept as it is.
- **Settings → Starter compounds** shows what the last update added, linked, updated, and kept because it had been
  edited.
- **Deleting** a starter compound keeps it deleted. Settings lists it with a **Restore** button.
- **Merging** a starter compound into another one moves the starter link to the compound that is kept.
- The starter set is reference information, not medical advice. Anecdotal reports go under
  [Anecdotal experiences](#anecdotal-experiences), never into these profiles.

## Anecdotal experiences

Each compound page has an **Anecdotal experiences** section below the profile, for reports that are not established
evidence: forum posts, podcasts, videos, practitioners, articles, friends, and personal use. They are kept in their
own table, so they never mix with the profile fields.

- **An experience** records the source (type, who or where, link, date), the protocol described (dose, unit,
  frequency, duration, route), the effects and side effects reported, a 1–5 rating, tags, and the account in the
  source's own words. The section shows how many reports there are and their average rating.
- **Fill from link** at the top of the form reads a page (or pasted text): the source name, date, an excerpt, and the
  first dose, schedule, duration and route it mentions. Only empty fields are filled; check them before saving.
  Sites that do not allow automated reading are declined, as in Import from page.
- **Add my experience** starts a report with source *Me*, filled in from the latest protocol for the compound (dose,
  schedule, route) and the dose log (how many weeks, from when to when, doses logged).
- **Use as protocol** creates an active protocol from an experience, starting today, with notes stating that it is
  anecdotal and where it came from. The protocol opens for adjustment, and the experience links to it.
- The profile's **Results & timeline** and **Stacking** sections carry a **Community-sourced** badge and note, since
  they usually come from user reports and community or vendor sites rather than labels or trials.
- Merging compounds moves their experiences to the compound that is kept; deleting a compound deletes its
  experiences. Settings → Export includes `experiences.csv`.

## Compounds file (export and import)

Compound profiles are kept in the database with everything else, so the compound list and notes never end up in the
repository. Uploaded compound pictures are kept in the application's `images/` folder, which git ignores.

- **Settings → Compounds file → Export compounds** saves every compound profile, notes included, as a JSON file.
  Orders, inventory, doses and attachments are not included.
- **Import compounds** reads such a file into the open database, matching compounds by name. New ones are added. For
  existing ones, only empty fields are filled in, unless **Replace fields of compounds I already have** is ticked. Ids
  in the file are ignored, so a file from another database is safe to import.
- Before version 1.51 the application mirrored compounds to `library/compounds.json` in the application folder. A
  database from before 1.51 takes that file in once when it is first opened, if the file is still present. After that
  the file is neither read nor written, and it can be deleted.
- Database backups include compounds, so restoring a backup brings its compounds back.

## Versions and backups

- The application's version is `APP_VERSION` in `app.py`; each database records the version that last opened it.
- When the application opens a database last used by a **different version**, or one whose structure needs an
  upgrade, it first copies the database to a `backups` folder next to the `.sqlite` file, e.g.
  `backups\peptides_2026-11-05_210432_auto-v1.5.0-to-v1.6.0.sqlite`. The copy uses SQLite's backup API, so it is
  consistent even while the `-wal` file holds recent changes. If the backup fails, the database is neither opened nor
  changed, and the error gives the reason.
- A banner then states which version was detected, where the backup went, and what changed. It stays until
  **Dismiss** is selected. The console shows the same message at start-up.
- **Settings → Version & backups** shows the version, the backup folder and recent backups, and has **Back up now**.
  The latest 10 automatic backups are kept; manual ones are never deleted.
- Backups cover the database only. The `attachments` and `images` folders need copying separately.
- To restore, close the application and copy a backup over the `.sqlite` file (delete the `-wal` and `-shm` files
  next to it first), or point Settings → Database at the backup file.
- **When changing the application:** bump `APP_VERSION` and add a line to `CHANGELOG` in `app.py`. That is what
  triggers the backup and the notice.

## Notes

- **Saved reconstitutions** have no tab of their own. **Save recon** on the Draw, Recon Liquid or Nasal Spray
  calculator records the mix (date, compound, inventory vial, vial amount, water, dose, units, syringe, frequency;
  nasal ones keep spray volume, sprays per dose, times per day and priming sprays) with notes on the reasoning.
  Choosing a vial fills in the compound and amount, and can count as opening one. **Load saved** lists them with
  their notes, opening on that calculator's kind (injection or nasal): **Use** fills that calculator, **Edit** changes
  or deletes one. Settings exports them as `recons.csv`.
- **Edit dialogs** close on a click outside them; if anything was changed, confirmation is requested before it is
  discarded (Escape asks too). Save and Cancel stay pinned at the bottom of long forms.
- **Spending** treats an order's Price as the total for that line by default. Tick the box in Settings when prices
  are per unit.
- **Active levels** is a rough estimate: each logged dose decays exponentially according to the compound's
  half-life. Only compounds with a half-life set are plotted. Semaglutide, tirzepatide and retatrutide are pre-filled
  with published approximate values; check and edit them on the Compounds tab.
- The calculator assumes a U-100 insulin syringe (100 units = 1 mL).
- IU measures biological activity and is defined per substance, so the converter's IU ↔ mass needs a compound: HGH
  3 IU/mg (USP), recombinant hCG 26 IU/mcg (Ovitrelle label), follitropin alfa 13.6 IU/mcg (Gonal-f label), human
  insulin 28.8 IU/mg, vitamin D 40 IU/mcg. Urinary hCG has no fixed figure (bioassay potency); **Other** takes an IU
  per mg value from the product label or COA.
- To back up by hand, use Settings → Back up now, or copy the `.sqlite` file while the application is closed.

## Development

- Enable the privacy hooks once per clone: `git config core.hooksPath .githooks`. The pre-commit hook runs
  `python tools/privacy_check.py` on staged changes, and the pre-push hook checks every outgoing commit. Run
  `python tools/privacy_check.py --all` (tracked files) or `--history` (all commits) before sharing a repository.
- **Tests.** `python -m unittest` runs the unit tests (a few seconds, standard library only). They run in temporary
  folders, so the regular database and settings are never touched, and the pre-commit hook runs them whenever code,
  starter data or tests are staged. Browser tests use Playwright: run `npm install` once, then `npm run test:e2e` (or
  `npm test` for both). They start the application in demo mode on port 8799 and use the installed Microsoft Edge
  (set `PW_CHANNEL=chrome` to use Chrome). Any JavaScript error on a page fails the test.
- Private material (API keys, notes, personal search terms in `.secrets/private-patterns.txt`) belongs in
  `.secrets/`, which git ignores. False positives can be allowed in `tools/privacy-allow.txt`.
