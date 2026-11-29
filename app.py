#!/usr/bin/env python3
"""Peptide Tracker: a local dashboard backed by a SQLite file you choose.

Run:  python app.py                 (opens the browser; asks for the database path on first run)
      python app.py --db D:\\data\\peptides.sqlite
      python app.py --import orders="Peptides_etc - Order.csv" --import inventory="Peptides_etc - Inventory.csv"

Uses only the Python standard library. The web interface is served on 127.0.0.1 only, unless --lan is given:
then other devices on your network can open it too, with a secret access key (see LAN access).
"""
import argparse
import base64
import concurrent.futures
import binascii
import csv
import hashlib
import hmac
import secrets
import io
import ipaddress
import json
import atexit
import os
import random
import re
import shutil
import socket
import sqlite3
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
import uuid
import xml.etree.ElementTree as ET
import webbrowser
import zlib
from contextlib import contextmanager
from datetime import date, datetime, timedelta
from html import unescape
from html.parser import HTMLParser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, quote, urlencode, urljoin, urlparse

APP_NAME = "PeptideTracker"
STATIC_DIR = Path(__file__).resolve().parent / "static"
ATTACH_DIR = Path(__file__).resolve().parent / "attachments"  # uploaded files; kept out of git
CONFIG_DIR = Path(os.environ.get("APPDATA") or (Path.home() / ".config")) / APP_NAME
CONFIG_FILE = CONFIG_DIR / "config.json"
DEMO = False  # --demo: a throwaway database of random sample data; your database is never opened
LIBRARY_DIR = Path(__file__).resolve().parent / "library"  # data shipped with the app (in git)
# Before 1.51 the compounds were mirrored to this file; a database older than schema 24 takes it in once (see
# import_legacy_library). Compounds now live only in the database.
LEGACY_LIBRARY_FILE = LIBRARY_DIR / "compounds.json"
# Starter compounds shipped with the app: every database gets them, and later edits to the file reach each database
# without overwriting what its user changed (see Seeds).
SEED_FILE = LIBRARY_DIR / "seed.json"
# pictures uploaded for compounds; kept out of git. Pictures shipped with the app can sit in library/images.
IMAGE_DIR = Path(__file__).resolve().parent / "images"
SCHEMA_VERSION = 34

# Bump APP_VERSION (and add a CHANGELOG line) with every change you ship. When a database is opened by a
# different version than last time, or needs a schema upgrade, it is backed up first (see Store.open).
APP_VERSION = "1.68.1"
CHANGELOG = [  # newest first: (version, what changed)
    ("1.68.1", "The README is a tour of every tab with screenshots and explains how the app works; the full reference "
               "moved to docs/guide.md. Demo protocols carry a route."),
    ("1.68.0", "Journal: a new tab with a day-by-day diary of your doses and notes. Record dose asks for the route and "
               "where it went to match it (an injection site on the body map with when each was last used, a "
               "nostril, an application area, with food or fasted), and how it went (1-5), effects and side "
               "effects. Add note keeps anything else: mood, sleep, energy, a symptom. The Dashboard's Dose diary "
               "card (today and the last few entries, Record dose) replaces the Injection sites and Recent doses "
               "cards; the injection-site map is in the Journal. Doses recorded before get their route from their "
               "protocol or compound."),
    ("1.67.3", "Demo mode's sample suppliers have plainly made-up names (Example Peptides, Sample Bio, Mock Labs…), so "
               "screenshots don't look like real vendors. The README shows screenshots from demo mode."),
    ("1.67.2", "A source button's ⋯ menu near the right edge of the compound form opens further left, so it is no "
               "longer cut off (with a sideways scrollbar) at the edge of the form."),
    ("1.67.1", "A source button's ⋯ menu has a Close button next to Delete, and also closes on a click elsewhere or "
               "Esc (which no longer closes the compound form). An opened menu scrolls fully into view instead of "
               "hiding behind the form's Save bar."),
    ("1.67.0", "New source: make a source recipe on purpose, from Settings › Sources or next to Your sources in "
               "Import from page. Give it a name and one compound's page (or paste its text for a paste-only site), "
               "pick a field for each heading, check the address pattern it learned, save, and try it with another "
               "compound. Settings › Sources also offers an example recipes file to write one by hand; the README "
               "describes the format."),
    ("1.66.0", "Future Buys: clicking a card's ad picture opens it in a picture viewer (‹ › for more pictures, Open full "
               "size, Esc to close), and so does clicking a picture's thumbnail in the form; the rest of the card, or its "
               "new Edit button, opens the form. A tall picture (a phone screenshot) no longer covers the card's title "
               "and items."),
    ("1.65.0", "Peptide Reference, Peptide Catalog, PeptidEdge and peptibase are now source recipes instead of "
               "built-in buttons: the same reader as every other site gives their chart rows and key facts, and a "
               "recipe's count of found sections counts fields, so a site that words a heading two ways is complete. "
               "Recent reads from the old buttons read their page address again."),
    ("1.64.0", "Import from page reads more from any site: a dose written as a sentence (\"200-800 mcg subcutaneous daily\") "
               "becomes suggested dosage chart rows; Key facts such as Dose, Frequency, Route / Administration and "
               "Category become buttons (routes and research categories included); a dosing table with a Schedule "
               "column counts even without weeks; half-life suggestions come only from the value right after the "
               "words half-life on the page itself, not related-product cards."),
    ("1.63.0", "Recent reads: every page read in Import from page (by address, pasted text, a source button, FDA "
               "label or site button) is kept with its sections. The folded Recent reads list shows this compound's "
               "first; Open shows a read again from the saved copy (no internet needed), Read again fetches it live, "
               "and × deletes it. The latest 200 are kept."),
    ("1.62.0", "Bought → orders: a future buy's card turns the items you tick into orders, one per item, with the "
               "source, link, dose, pack, quantity and price filled in. Those items are marked Bought, and the deal "
               "is closed as Bought once nothing is left marked Interested."),
    ("1.61.0", "Future buy reminders: from 7 days before a deal ends until its last day, it is listed under Deals "
               "ending soon on the Dashboard and counted on the Future Buys tab. Settings › Future Buys can also show "
               "a desktop notification once a day per deal while the app is open in a browser tab. One reminder per "
               "deal, however many items it has."),
    ("1.60.0", "Price history: a compound's page charts what you paid (orders) and the prices you saw in future "
               "buys, per mg (per IU for compounds sold in IU) or per vial, with a table and the lowest and latest "
               "prices. In a future buy, each item shows the last price you paid and how this one compares."),
    ("1.59.0", "Future buys hold several items: one deal card (one source, ad, link, end date and reminder) lists every "
               "item you're interested in, each with its dose, pack, quantity and price, marked interested, bought or "
               "skip. The card shows the items and their total. An existing future buy keeps its item and price as "
               "its first line."),
    ("1.58.0", "Future Buys tab: keep track of things you might buy. Each one has the item, a picture of the ad (upload "
               "it, or paste a screenshot with Ctrl+V), a link, the price, an end date and optionally a source from "
               "your Sources. Open ones are listed soonest-ending first with the days left; bought, passed and ended "
               "ones fold away under Closed."),
    ("1.57.0", "Paste-only sources: a source recipe can be set to Paste only (in its ⋯ menu or Settings › Sources) for "
               "sites whose pages are built in the browser or that you'd rather not have the app fetch. Its button then "
               "opens the paste box with the compound's page address filled in and a link to open that page; copy the "
               "page (Ctrl+A, Ctrl+C), paste, and the remembered sections are marked as usual."),
    ("1.56.2", "Long lists keep your place: after Pull one, saving an edit, deleting, or opening a group, the list stays "
               "scrolled where you were instead of jumping back to the top. Switching tabs, searching, filtering and "
               "sorting still start at the top."),
    ("1.56.1", "Bioregulators: a Bioregulator compound type (next to Peptide and Peptide blend) and a Bioregulators "
               "research category for filtering the Compounds list. peptibase's Bioregulators category now maps to it."),
    ("1.56.0", "Source recipes are buttons now: each one shows in Import from page under its name, and clicking it "
               "finds the current compound on that site. The address is learned when you click Remember (for example "
               "site.com/peptides/{slug}), and when it misses you get likely pages from the site's search or sitemap "
               "to pick from. Each button has a ⋯ menu to rename it, forget a remembered heading, undo the last "
               "Remember, or delete it. Settings › Sources can also edit a recipe's address."),
    ("1.55.0", "Source recipes: Import from page can remember, per site, which section you put in which field. After "
               "using a page's sections, click Remember for this site; the next page you read from that site (or paste "
               "with its address) shows the remembered fields up front, with Apply remembered to fill them in one go "
               "(you still see everything first). Headings that name the compound match on other compounds' pages too. "
               "If a site changes, it says how many remembered sections it found. Settings › Sources lists your recipes "
               "to rename, delete, export or import (share them as a file). Recipes are saved choices, never code."),
    ("1.54.1", "Saved copies of tests are now a quiet option: a folded “Keep a local copy (optional)” under each test "
               "link on cards and in the order / inventory form, with Save from link or Upload a file. Nothing is "
               "downloaded unless you ask. A saved copy shows on the card with a preview, and the lists show a small "
               "📄 for tests that have one. Trying every link at once moved under Settings › Test copies › Advanced."),
    ("1.54.0", "Saved copies of tests: the Test / COA links on orders and inventory can be kept on this computer, so a "
               "lab site going offline doesn't take your COAs with it. The app saves a copy by itself where the site "
               "allows it (also right after you save an order or item with a new test link). For sites that block "
               "automatic downloads (Janoshik's bot protection, sign-in pages), add the copy yourself: drop or choose a "
               "PDF or image, or paste a screenshot. Order and inventory cards show the saved copy with a preview, the "
               "lists mark tests that are saved, and Settings › Test copies lists what is missing and why, with Back up "
               "missing now."),
    ("1.53.4", "Under the hood: automated tests. Unit tests (python -m unittest) cover starter compounds, the "
               "compounds file, experiences, the HTTP API and the privacy check. Browser tests (npm run test:e2e) "
               "click through every tab, the compound page and Settings in demo mode."),
    ("1.53.3", "Compound pages mark Results & timeline and Stacking as community-sourced (a badge and a short note), "
               "since they usually come from user reports and community or vendor sites rather than labels or trials."),
    ("1.53.2", "Starter compounds: eight more, from their FDA labels: atorvastatin, empagliflozin, telmisartan, "
               "amoxicillin, amoxicillin + clavulanate, azithromycin, acyclovir and ivermectin (20 in all). Demo mode "
               "now builds its sample regimens from starter compounds only."),
    ("1.53.1", "Starter compounds: eight more, from their FDA labels and guidelines: testosterone cypionate, hCG, "
               "somatropin (HGH), tesamorelin, bremelanotide (PT-141), modafinil, bacteriostatic water and thymosin "
               "alpha-1. New option --seed PATH loads another starter file, for reviewing a batch in demo mode."),
    ("1.53.0", "Anecdotal experiences: each compound page has its own section for personal and community reports "
               "(forums, podcasts, practitioners, articles, your own runs), kept apart from the established profile. "
               "An experience records the source, the protocol described (dose, frequency, duration, route), what was "
               "reported, side effects, a rating and tags. Fill from link reads a page into the form; Add my "
               "experience starts from your own protocol and dose log; Use as protocol turns an experience into a "
               "protocol to track. Experiences are in Settings › Export as experiences.csv."),
    ("1.52.0", "Starter compounds: the app ships a small set of established compounds (library/seed.json) that every "
               "database gets, each with its evidence level and sources. When an update changes them, fields you "
               "never edited are updated and your own edits are kept; Settings › Starter compounds lists what changed. "
               "A starter compound you delete stays deleted (Restore brings it back). Compounds have an Evidence "
               "field, shown as a badge on the compound page."),
    ("1.51.0", "Compounds are kept in your database only. The app no longer writes library/compounds.json, so your "
               "compound list and notes stay out of the repository. A database from before this version takes in "
               "that file once, if it is there. Settings has Export compounds and Import compounds (JSON) for "
               "backups and moving between databases. Uploaded compound pictures are kept in the app's images "
               "folder."),
    ("1.50.0", "Archived orders and inventory items look archived on their cards: a muted header and a red ARCHIVED stamp."),
    ("1.49.5", "Order card: an order that is already inventoried no longer shows the Inventory item button (Back still "
               "appears when you opened the order from its inventory item)."),
    ("1.49.4", "→ Inventory on an order card adds the inventory row and closes the card, so you stay on Orders; the "
               "message has an Undo button that removes the new inventory row again."),
    ("1.49.3", "Order and inventory cards: the archive buttons say what they archive (Archive order / Archive item), and "
               "opening the inventory item from an order (or the order from an item) shows a Back button."),
    ("1.49.2", "Inventory and order cards: the On hand / Used / DOP-EXP (and order) chips at the top are larger."),
    ("1.49.1", "Order card: Order details (order number, date, source, maker, group buy, pack × qty, price, received, "
               "inventoried, transaction, tracking, links and tests) sit beside the Test / COA in place of the quick "
               "reference, which is still on the compound page."),
    ("1.49.0", "Archive inventory: Archive on an inventory item's card moves it off the Inventory tab and the dashboard's "
               "stock counts. Settings › Inventory archive lists them (5, then Show more) with Restore and Purge, and "
               "Archive used up archives every item with nothing on hand in one go."),
    ("1.48.1", "Add inventory item saves again (it said 'item' is required even with Item filled in). Source / buy and "
               "Manufacturer on inventory are Sources drop-downs with + New source…, like on orders."),
    ("1.48.0", "Archive orders: Archive on an order's card moves it off the Orders tab and out of the dashboard's to-do "
               "lists (it still counts in spending). Settings › Order archive lists them, with Restore, and Purge to "
               "delete for good. Settings shows the latest 5 backups, versions and archived orders, with Show more."),
    ("1.47.0", "Pills in strips: an order pack such as 10x10 means 10 strips of 10 pills. → Inventory now fills in Pills "
               "per strip, counts On hand and Used in strips, and works out Dose on hand (strips × pills × strength). "
               "Pull one (was Open one) takes one strip, or one vial. Inventory rows for the same compound are grouped "
               "under one row with totals; click it to show each lot."),
    ("1.46.1", "After an update, if the copy of Peptide Tracker that's running is older than the one installed, a banner "
               "says to restart it (instead of new features failing with errors such as Unknown endpoint)."),
    ("1.46.0", "Withings: Settings walks you through setup in four steps (developer account, create the app, enter its "
               "keys, connect), with Copy buttons for what to type into Withings. It suggests a callback address that "
               "never loads, so the approval code stays in your address bar and nothing else sees it."),
    ("1.45.0", "Withings: connect your Withings account in Settings to bring weight and body composition, blood "
               "pressure, heart rate and SpO2, sleep summaries and daily activity into Body metrics (weights in pounds, "
               "distance in miles). It syncs when the app starts and every 6 hours, or with Sync now. Body metrics gain "
               "new kinds, a From column (Withings / Manual) and Body, Heart, Sleep and Activity filters."),
    ("1.44.0", "Protocols: clicking a row opens its card: compound and dose, schedule, time and route, status, start "
               "and end, what to draw, the compound's quick reference, the test of the inventory item it uses as a QR "
               "code, and its logged doses. Log dose, Inventory item and Compound page are on it."),
    ("1.43.0", "Sources: clicking a row opens its card: icon, description, orders (as seller and as maker), spend, "
               "last order and items in stock, its recent orders and inventory (each opens its own card), and a QR code "
               "for its link; with several links, pick which one the QR code opens. Links run together without spaces "
               "(https://a…https://b…) are now read as separate links everywhere."),
    ("1.42.0", "Orders: clicking a row opens its card too: product and dose, source and maker, date, quantity, price, "
               "received and inventoried, the compound's quick reference, the first test as a QR code (or its text), and "
               "transaction, tracking and links. -> Inventory and Inventory item are on it, and inventory cards link back "
               "to their order. Open on the dashboard and compound pages opens the cards as well."),
    ("1.41.0", "Inventory: clicking a row opens its card instead of the edit form: the item, on hand, used and "
               "DOP/EXP, its compound's quick reference and picture, and the first test as a QR code to scan with your "
               "phone (or its text when it is not a link). Compound page, Open one and Edit are on the card."),
    ("1.40.0", "LAN access: start with run-lan.bat (or --lan) to open the app from your phone or another computer "
               "on your network. Other devices need a private access link (shown at start and in Settings > LAN "
               "access), remembered for a year; New key locks them all out. Switching databases stays on this computer."),
    ("1.39.0", "Nasal Spray Calculator: Save recon and Load saved. A saved reconstitution now has a Kind (injection "
               "or nasal spray); nasal ones keep the spray volume, sprays per dose, times per day and priming sprays. "
               "Load saved opens on the calculator's own kind, with All to see the rest."),
    ("1.38.0", "Calculator: Nasal Spray Calculator. Enter the amount in the bottle, the liquid, the pump's spray "
               "volume and your dose to get the sprays per dose, concentration, dose per spray, sprays per bottle (less "
               "priming) and how long the bottle lasts. A fractional answer shows the liquid that makes it a whole "
               "number of sprays. Your compounds with a nasal route are presets, using their standard vial."),
    ("1.37.0", "Saved reconstitutions: Save recon on either calculator records the mix (date, compound, inventory "
               "vial, vial amount, water, dose, units to draw, syringe, how often) with notes for your future self. "
               "Picking a vial fills in the compound and amount; it can also count as opening one. Load saved lists "
               "them with their notes, to fill a calculator or to edit. Export under Settings as recons.csv."),
    ("1.36.0", "Unit converter redesigned: convert one pair of units at a time, with a swap button, Copy, and a "
               "one-line ratio (1 kg = 2.20462 lb). Below it, a table of common values, the formula both ways with an "
               "example, and the same amount in every other unit."),
    ("1.35.0", "Calculator page redesigned. Draw Calculator, Recon Liquid Calculator and Unit converter are numbered "
               "sections with jump links at the top. Each calculator has numbered steps with - / + buttons and preset "
               "amounts, and a results panel with a large answer, a syringe drawing, syringe size and tiles for per "
               "draw, vial holds and concentration. How often adds Every other day and 5x a week."),
    ("1.34.1", "Calculator: the two calculators are now named Draw Calculator (units to draw) and Recon Liquid "
               "Calculator (water to add)."),
    ("1.34.0", "Calculator: Water for a set draw works the other way round. Enter the vial, the dose and how many "
               "units you want to pull, and it gives the water to add, the same figure rounded to 0.1 mL with its "
               "draw, concentration, doses per vial and how long the vial lasts."),
    ("1.33.0", "Edit dialogs close when you click outside them. If you have changed anything, it asks before "
               "discarding (Escape asks too). Save and Cancel stay pinned at the bottom of long forms."),
    ("1.32.0", "Calculator: a Unit converter under the recipe for mass, volume (including U-100 syringe units), "
               "concentration and temperature, plus IU to mass for HGH, recombinant hCG, follitropin alfa, human "
               "insulin and vitamin D, each with its label source. Urinary hCG has no fixed IU-to-mass figure, and "
               "Other takes your own IU per mg."),
    ("1.31.0", "Order numbers: every order has a unique Order number, made from its date (PT-20260513-01) unless you "
               "enter your own. Inventory rows pick their order by number, and an order can only go into inventory "
               "once. On orders, COA recorded and Inventoried are now indicators: COA recorded is ticked when Test "
               "has an entry, Inventoried when an inventory row refers to the order. Second test opens once Test "
               "has an entry, Third test once Second test does."),
    ("1.30.0", "Inventory and Orders: click the item or product to open its compound, or the source or maker to see it "
               "on the Sources tab (highlighted). Clicking anywhere else in the row still opens it for editing."),
    ("1.29.1", "FDA label picks the single-ingredient brand label: Lipitor rather than Caduet for atorvastatin, Cialis "
               "rather than ALYQ, Stromectol rather than a horse paste, Pregnyl rather than homeopathic drops for HCG. "
               "Prescription labels are searched first, short names like HCG and HGH also search their generic names, "
               "and antibiotics' indications now give Immune."),
    ("1.29.0", "Two new research categories: Cardiovascular (blood pressure, cholesterol, heart and stroke risk) and "
               "Hormonal (testosterone, fertility, thyroid, gonadotropins). The FDA label import now offers categories "
               "from what the label's Indications section says the drug treats (a statin: Cardiovascular, Metabolic), "
               "and peptibase's Hormonal pages map to Hormonal."),
    ("1.28.1", "peptibase import offers the page's Category as research categories (Cognitive, Healing, Weight Loss…; "
               "Skin & Hair as Beauty, Growth Hormone as Bodybuilding)."),
    ("1.28.0", "peptibase import: reads the compound's page on peptibase.dev. Its typical (community) dose and the doses "
               "from studies become dosage chart rows with their evidence (label, clinical trial, preclinical), and Key "
               "Facts offer routes, typical dose, frequency, cycle length and aliases. Regulatory status (FDA, clinical, "
               "WADA), mechanism, research, approval studies, timing, side effects and cited references go to their fields."),
    ("1.27.1", "Read page declines sites whose terms forbid automated reading (peptidedosages.com, peptideinitiative.com) and "
               "points to Paste text. Paste text has a Copied from box: the page is cited, and text from those sites is "
               "flagged to reword before the library is shared."),
    ("1.27.0", "Premixed compounds (testosterone, L-carnitine, multi-ingredient solutions): set Form to Premixed solution "
               "and enter the concentration per mL and vial volume instead of powder + water. Syringe units, the Quick "
               "reference and the vial picture follow; doses in mL always show units, and for multi-ingredient "
               "solutions (Blend composition lines like 'Taurine — 50 mg/mL') what each dose contains."),
    ("1.26.0", "PeptidEdge import: reads the compound's protocol on peptidedge.com. Its dose tables become baseline "
               "dosage chart rows (by week, phase or application), the vial and water become a one-click chip, and its "
               "sections and cited studies can be used with attribution, as its terms ask."),
    ("1.25.0", "Benefits and Side effects are now separate sections (the old combined text was split: paragraphs about "
               "side effects, risks or safety went to Side effects; check yours). New Results & timeline and Stacking "
               "sections, which imports fill from matching sections."),
    ("1.24.0", "New Cycling section (on/off periods, breaks, how long to run it), which can differ by route. Imports offer "
               "cycling sections for it, including the Peptide Catalog's Cycling Details."),
    ("1.23.1", "Importing the same dosage rows twice no longer duplicates them (rows already in the chart are skipped), "
               "and the dosage chart editor has Remove duplicate rows to clean up earlier repeats. Imported sections show "
               "where they were added, a section whose text is already in another field is held back (with Add anyway), "
               "and Notes has Tidy duplicates."),
    ("1.23.0", "Peptide Catalog import: reads the compound's dosing guide on thepeptidecatalog.com. Its dosing table and "
               "route protocols (injectable, IV, buccal, topical, oral...) become dosage chart rows for each route, vial "
               "sizes become one-click standard vial + water, and a route's protocol section can go straight to that "
               "route's tab, so one import can fill several routes."),
    ("1.22.0", "Research categories for compounds (Bodybuilding, Beauty, Weight loss, Healing, Anti-aging, Sleep, "
               "Sexual health, Cognitive, Immune, Metabolic): ticked in the compound form or from Peptide Reference, "
               "shown on the compound page and filterable on the Compounds list. Import sections have a Use in another "
               "field menu, and the Summary field is called Overview, as on the compound page."),
    ("1.21.0", "Peptide Reference lookup in Import from page: finds the compound on peptide-reference.com and reads its "
               "summary, dosage, half-life, effects, mechanism, regulatory status, risks and PubMed papers. Its dosage "
               "line becomes baseline dosage chart rows by route (added, not replacing), with typical dose, frequency, "
               "routes and half-life offered too. A blend's composition table fills Blend composition (renamed from Components)."),
    ("1.20.1", "Pill identifier results show which pills are already chosen: the card is highlighted and tagged "
               "Saved pill or Extra image, and its buttons become Remove this pill / Remove extra image."),
    ("1.20.0", "New compound sections: Mechanism of action, Pharmacokinetics, Contraindications, Warnings & precautions "
               "and Drug interactions. Import from page has an FDA label button that reads the compound's DailyMed "
               "label and offers each section for its field."),
    ("1.19.0", "Compounds can have several pictures: upload images or add links in the compound form (and add more "
               "pills from the pill identifier). The compound page cycles through them, with left and right controls "
               "on hover and dots to jump to one. The Quick reference Pill row follows the picture shown; uploaded "
               "pictures can have pill details entered by hand."),
    ("1.18.0", "Pill identifier under Tools: looks a medication up on DailyMed (FDA labels) by name or NDC and lists "
               "each tablet or capsule with its colour, shape, size, score and imprint, drawn front and back. Pick one "
               "and the compound page shows that pill as its picture."),
    ("1.17.0", "Compound pages open with a Quick reference card: icon rows for route, vial contents, final volume, "
               "concentration, one syringe unit, dose, frequency, cycle and half-life, beside a default illustration "
               "(a vial, nasal spray or pill bottle by route) labelled with the compound's name and strength."),
    ("1.16.1", "In the compound form, PubChem lookup, Clinical trials and Import from page are folded under a Tools "
               "button. It remembers whether you left it open."),
    ("1.16.0", "Clinical trials lookup in the compound form: searches ClinicalTrials.gov for studies of the compound "
               "(optionally with a keyword such as intranasal), reads each arm's dose, route, frequency and duration, "
               "and adds the rows you pick to the dosage chart as clinical-trial evidence, with the trials in References. "
               "Posted results are summarised (primary outcome and p-value, serious adverse events, results papers). "
               "The dosage chart is now per route: each route tab in the form edits its own rows."),
    ("1.15.0", "Each of a compound's other routes can have its own typical dose, frequency, protocol overview, "
               "reconstitution and storage, edited on route tabs in the compound form (blank = same as the main "
               "route; shared fields are greyed out there and edited on the main tab). On the compound page, click the "
               "routes under Route to switch between them."),
    ("1.14.0", "Compounds can have other routes besides the main one (e.g. nasal and SubQ). Dosage chart rows have a "
               "route and an evidence level (clinical trial, approved label, animal/lab study, vendor site, "
               "anecdotal); nasal rows show sprays to use. Protocols record their route."),
    ("1.13.0", "Demo mode (demo.bat or python app.py --demo) for showing the app: random sample orders, inventory, "
               "protocols, doses, metrics and suppliers in a temporary database. Your database is not opened; "
               "compounds come from the shared library and demo edits to them are not saved. On Windows a second "
               "copy of the app now moves to the next free port instead of sharing one."),
    ("1.12.0", "Compounds are also kept in a shared library file (library/compounds.json in the app folder) that "
               "can go in git. It is updated whenever a compound changes and read back when it changes on disk. "
               "Orders, inventory, doses and attachments stay in your database only."),
    ("1.11.0", "Icons on imported pages come through as emoji (⚠️ ✅ ⭐) instead of words like 'warning'. Text "
               "imported earlier shows them too, and bullets that start with an emoji use it in place of the dot."),
    ("1.10.0", "Compound pages have a side navigation, at-a-glance tiles and formatted text (bullets, steps, bold "
               "labels, citation links to numbered references). New Regulatory status section. Import from page "
               "keeps section headings it used to miss, reference links, and drops page navigation."),
    ("1.9.0", "Compound profiles: Quick reference (standard vial, water, concentration, cycle length), a Dosage "
              "chart with syringe units to draw, Protocol overview, Research applications, Benefits & side effects, "
              "Lifestyle factors and numbered References. Import from page fills these too, including dosage "
              "charts read from page tables."),
    ("1.8.0", "Import from page in the compound form: read a product page or article by its link, or paste its "
              "text, and apply sections to Summary, Storage, Reconstitution or Notes."),
    ("1.7.0", "Compounds have a Route of administration (oral, nasal, SubQ, IM, ...), shown on the "
              "compound page and in the Compounds list, with a filter."),
    ("1.6.0", "Automatic database backup when the app is updated, with a notice like this one. "
              "Settings shows the version and your backups, and has Back up now."),
    ("1.5.0", "Shared attachments: the Local library attaches one file or link to several compounds."),
    ("1.4.0", "PubChem Fill from CID; compound attachments with preview and rename."),
    ("1.3.0", "Compounds tab: compounds created from orders, detail pages, merge, PubChem lookup."),
    ("1.2.0", "Import CSV buttons on the Sources, Orders and Inventory tabs."),
    ("1.1.0", "Sources tab with source drop-downs on orders."),
    ("1.0.0", "First version: dashboard, inventory, orders, protocols, log, calculator."),
]
AUTO_BACKUPS_KEPT = 10  # older automatic backups are deleted; manual ones are kept


def version_tuple(v):
    try:
        return tuple(int(x) for x in str(v).split("."))
    except ValueError:
        return (0,)


def changes_since(old):
    """Changelog lines newer than `old`, up to this version. Unknown `old` -> just this version's line."""
    if not old:
        return [{"version": v, "text": t} for v, t in CHANGELOG[:1]]
    return [{"version": v, "text": t} for v, t in CHANGELOG
            if version_tuple(old) < version_tuple(v) <= version_tuple(APP_VERSION)]

# --------------------------------------------------------------------------- schema

SCHEMA = """
CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY,
    order_date TEXT, product TEXT, source TEXT, group_buy_source TEXT,
    dose_text TEXT, dose_amount REAL, dose_unit TEXT, pack_size TEXT,
    quantity REAL, price REAL,
    gb_link TEXT, gb_name TEXT, order_link TEXT,
    test1 TEXT, test2 TEXT, test3 TEXT, notes TEXT,
    transaction_id TEXT, tracking TEXT,
    coa_recorded INTEGER NOT NULL DEFAULT 0,
    received INTEGER NOT NULL DEFAULT 0,
    inventoried INTEGER NOT NULL DEFAULT 0,
    extra TEXT, import_hash TEXT UNIQUE,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS inventory (
    id INTEGER PRIMARY KEY,
    item TEXT, strength REAL, unit TEXT,
    per_pack REAL, packs REAL, used REAL,
    on_hand_amount REAL, on_hand_count REAL,
    source TEXT, manufacturer TEXT, test1 TEXT, test2 TEXT,
    dop_exp TEXT, notes TEXT, order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
    extra TEXT, import_hash TEXT UNIQUE,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS protocols (
    id INTEGER PRIMARY KEY,
    compound TEXT NOT NULL, inventory_id INTEGER REFERENCES inventory(id) ON DELETE SET NULL,
    dose_amount REAL, dose_unit TEXT DEFAULT 'mg',
    frequency TEXT NOT NULL DEFAULT 'daily',      -- daily | every_n_days | weekly_days
    interval_days INTEGER DEFAULT 1, days_of_week TEXT,  -- days_of_week: "0,2,4" (Mon=0)
    times_per_day INTEGER DEFAULT 1, time_of_day TEXT,
    start_date TEXT, end_date TEXT, active INTEGER NOT NULL DEFAULT 1, notes TEXT
);
CREATE TABLE IF NOT EXISTS doses (
    id INTEGER PRIMARY KEY,
    taken_at TEXT NOT NULL, compound TEXT NOT NULL, amount REAL, unit TEXT DEFAULT 'mg',
    site TEXT, protocol_id INTEGER REFERENCES protocols(id) ON DELETE SET NULL,
    inventory_id INTEGER REFERENCES inventory(id) ON DELETE SET NULL, notes TEXT
);
CREATE TABLE IF NOT EXISTS compounds (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE, half_life_hours REAL, notes TEXT
    -- further columns are added by COMPOUND_COLUMNS so older databases get them too
);
-- schema 18: a reconstitution as mixed (vial, water, dose, draw) with notes on why, kept for future reference
CREATE TABLE IF NOT EXISTS recons (
    id INTEGER PRIMARY KEY,
    made_on TEXT, compound TEXT NOT NULL, inventory_id INTEGER REFERENCES inventory(id) ON DELETE SET NULL,
    vial_amount REAL, vial_unit TEXT DEFAULT 'mg', water_ml REAL,
    dose_amount REAL, dose_unit TEXT DEFAULT 'mcg', draw_units REAL, syringe INTEGER DEFAULT 100,
    frequency TEXT, notes TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS metrics (
    id INTEGER PRIMARY KEY,
    recorded_on TEXT NOT NULL, kind TEXT NOT NULL, value REAL NOT NULL, unit TEXT, notes TEXT
);
CREATE TABLE IF NOT EXISTS sources (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    icon TEXT, description TEXT, link TEXT, notes TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS attachments (
    id INTEGER PRIMARY KEY,
    kind TEXT NOT NULL,                       -- file | link
    title TEXT, url TEXT,                     -- url for links
    stored_name TEXT, original_name TEXT,     -- files live in ATTACH_DIR/stored_name
    content_type TEXT, size INTEGER,
    created_at TEXT DEFAULT (datetime('now', 'localtime'))
);
-- An attachment can belong to several compounds (the "local library").
CREATE TABLE IF NOT EXISTS attachment_links (
    attachment_id INTEGER NOT NULL REFERENCES attachments(id) ON DELETE CASCADE,
    compound_id INTEGER NOT NULL REFERENCES compounds(id) ON DELETE CASCADE,
    added_at TEXT DEFAULT (datetime('now', 'localtime')),
    PRIMARY KEY (attachment_id, compound_id)
);
CREATE INDEX IF NOT EXISTS idx_attachment_links_compound ON attachment_links(compound_id);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
-- Starter compounds (library/seed.json) this database has taken in: the compound each became (NULL once the user
-- deleted it, so it isn't added again) and the starter values as last applied, to tell user edits from updates.
-- Anecdotal experiences (schema 26): personal and community reports about a compound, kept apart from its profile.
CREATE TABLE IF NOT EXISTS experiences (
    id INTEGER PRIMARY KEY,
    compound_id INTEGER NOT NULL REFERENCES compounds(id) ON DELETE CASCADE,
    source_type TEXT,      -- EXPERIENCE_SOURCES: me, forum, podcast, video, practitioner, article, friend, other
    source_name TEXT,      -- who / where: a handle, forum, show, clinic
    source_url TEXT,
    reported_on TEXT,
    dose_amount REAL, dose_unit TEXT, frequency TEXT, duration TEXT, route TEXT,
    outcome TEXT, side_effects TEXT, rating INTEGER, tags TEXT, notes TEXT,
    protocol_id INTEGER,   -- the protocol made from it with Use as protocol
    created_at TEXT DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_experiences_compound ON experiences(compound_id);
-- Future buys (schema 31): things you might buy, with a picture of the ad, a link and when the offer ends.
CREATE TABLE IF NOT EXISTS future_buys (
    id INTEGER PRIMARY KEY,
    item TEXT NOT NULL,
    source TEXT,           -- a Sources name, like orders.source (renaming the source updates it)
    link TEXT, price REAL,
    expires_on TEXT,       -- the last day of the offer
    images TEXT,           -- JSON picture list, as compounds.images (uploads are in the images folder)
    status TEXT NOT NULL DEFAULT 'open',  -- BUY_STATUSES: open, bought, passed
    notes TEXT,
    notified_on TEXT,      -- the last day a desktop reminder was shown for it, so reminders come once a day
    created_at TEXT DEFAULT (datetime('now', 'localtime'))
);
-- The items in a future buy (schema 32): one deal, several things in it. item names a compound like orders.product;
-- price is for one pack (quantity multiplies it). mark: BUY_ITEM_MARKS. future_buys.item is now the deal's name and
-- future_buys.price is no longer used (schema 31 prices were moved here as line 1).
CREATE TABLE IF NOT EXISTS future_buy_items (
    id INTEGER PRIMARY KEY,
    buy_id INTEGER NOT NULL REFERENCES future_buys(id) ON DELETE CASCADE,
    position INTEGER NOT NULL DEFAULT 0,
    item TEXT NOT NULL,
    dose_text TEXT, dose_amount REAL, dose_unit TEXT, pack_size TEXT,
    quantity REAL, price REAL,
    mark TEXT NOT NULL DEFAULT 'interested'
);
CREATE INDEX IF NOT EXISTS idx_future_buy_items_buy ON future_buy_items(buy_id);
-- Journal notes (schema 34): dated entries that aren't a dose: mood, sleep, energy, a symptom or side effect, anything.
CREATE TABLE IF NOT EXISTS journal_notes (
    id INTEGER PRIMARY KEY,
    noted_at TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'note',  -- NOTE_KINDS
    compound TEXT,                      -- optional: the compound it is about
    rating INTEGER,                     -- optional 1-5
    text TEXT,
    created_at TEXT DEFAULT (datetime('now', 'localtime'))
);
-- Recent reads (schema 33): each page read in Import from page, with the result as it came back (zlib-compressed JSON),
-- so it can be shown again without the internet. One row per page and compound (a re-read replaces it); the latest
-- PAGE_READS_KEPT are kept. again: JSON {endpoint, body} to read it live once more (none for pasted text).
CREATE TABLE IF NOT EXISTS page_reads (
    id INTEGER PRIMARY KEY,
    read_key TEXT NOT NULL,          -- what makes two reads "the same page": address (or pasted text's hash) + compound
    url TEXT, site TEXT, title TEXT,
    compound_id INTEGER REFERENCES compounds(id) ON DELETE SET NULL,
    compound TEXT,                   -- the compound name in the form at the time (it may not be saved yet)
    kind TEXT,                       -- page, pasted, label, recipe, site
    recipe TEXT,                     -- the source recipe's name, when one matched
    sections INTEGER,
    again TEXT,
    data BLOB NOT NULL,
    read_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_page_reads_key ON page_reads(read_key);
-- Saved copies of test / COA links (schema 27), one row per link: the file (in ATTACH_DIR/test-copies) when there is
-- a copy, or why the last automatic attempt failed when there isn't.
CREATE TABLE IF NOT EXISTS test_copies (
    id INTEGER PRIMARY KEY,
    url TEXT NOT NULL UNIQUE,
    method TEXT,            -- 'saved' (downloaded by the app) or 'uploaded' (added by you)
    stored_name TEXT,       -- file name in ATTACH_DIR/test-copies; NULL when there is no copy yet
    content_type TEXT, size INTEGER, title TEXT,
    saved_at TEXT,
    last_error TEXT,        -- why the last automatic save failed, in plain words
    last_try_at TEXT
);
-- Source recipes (schema 28): per site, which page section goes to which compound field, remembered from your choices in
-- Import from page. mapping is a JSON list of {"heading": pattern, "field": column}; "{compound}" stands for the name.
CREATE TABLE IF NOT EXISTS source_recipes (
    id INTEGER PRIMARY KEY,
    host TEXT NOT NULL UNIQUE,
    name TEXT,
    mapping TEXT NOT NULL,
    uses INTEGER NOT NULL DEFAULT 0,
    created_at TEXT, updated_at TEXT, last_used_at TEXT
);
CREATE TABLE IF NOT EXISTS seed_state (
    seed_id TEXT PRIMARY KEY,
    compound_id INTEGER REFERENCES compounds(id) ON DELETE SET NULL,
    snapshot TEXT NOT NULL,
    applied_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_doses_taken ON doses(taken_at);
CREATE INDEX IF NOT EXISTS idx_orders_date ON orders(order_date);
"""

# Half-lives here are starting points only; edit them on the Protocols tab.
# Columns added to `compounds` in schema version 3 (added with ALTER TABLE when missing).
COMPOUND_COLUMNS = [
    ("aliases", "TEXT"),            # one per line; orders/inventory/doses match the name or any alias
    ("category", "TEXT"), ("components", "TEXT"), ("summary", "TEXT"),
    ("typical_dose", "TEXT"), ("typical_frequency", "TEXT"), ("vial_sizes", "TEXT"),
    ("reconstitution", "TEXT"), ("storage", "TEXT"),
    ("pubchem_cid", "INTEGER"), ("molecular_formula", "TEXT"), ("molecular_weight", "REAL"),
    ("reference_links", "TEXT"),    # links / citations: where the information came from
    ("needs_review", "INTEGER NOT NULL DEFAULT 0"),  # 1 = added automatically from an order
    ("route", "TEXT"),              # route of administration (schema 5): subq, im, oral, ...
    # structured profile (schema 6): quick reference, dosage chart and research sections
    ("std_vial_amount", "REAL"), ("std_vial_unit", "TEXT"), ("std_water_ml", "REAL"), ("cycle_length", "TEXT"),
    ("dosage_chart", "TEXT"),       # JSON list of {weeks, dose, unit, frequency, notes}
    ("protocol_overview", "TEXT"), ("research_applications", "TEXT"), ("benefits_side_effects", "TEXT"),
    ("lifestyle", "TEXT"),
    ("regulatory_status", "TEXT"),  # schema 7
    ("other_routes", "TEXT"),       # schema 8: further routes as codes, comma separated (route stays the main one)
    ("route_overrides", "TEXT"),    # schema 9: JSON {route: {field: text}}, values that differ from the main route
    ("pill", "TEXT"),               # schema 10: JSON description of the tablet/capsule from its FDA label (see pills)
    ("images", "TEXT"),             # schema 11: JSON list of extra pictures for the compound page (see compound images)
    # schema 12: pharmacology & safety sections (FDA label sections fill them, see label_import)
    ("mechanism_of_action", "TEXT"), ("pharmacokinetics", "TEXT"), ("contraindications", "TEXT"),
    ("warnings", "TEXT"), ("drug_interactions", "TEXT"),
    ("categories", "TEXT"),         # schema 13: research categories, comma-separated codes (CATEGORY_CODES)
    ("cycling", "TEXT"),            # schema 14: cycling (on/off periods, breaks, how long to run it); varies by route
    # schema 15: benefits and side effects are separate (benefits_side_effects is split into them, see split_benefits),
    # plus results & timeline and stacking
    ("benefits", "TEXT"), ("side_effects", "TEXT"), ("results_timeline", "TEXT"), ("stacking", "TEXT"),
    # schema 16: premixed solutions (TRT, L-carnitine, GTB Supreme…): concentration per mL and vial volume instead of
    # powder + water. std_form is 'powder' (default) or 'premixed'.
    ("std_form", "TEXT"), ("std_concentration", "REAL"), ("std_volume_ml", "REAL"),
    ("evidence_level", "TEXT"),     # schema 25: how established the profile is (EVIDENCE_CODES: label, clinical, ...)
]
# Added to older databases like COMPOUND_COLUMNS. protocols.route: schema 8. orders.order_number: schema 17, a unique
# number per order (made from the date when left blank, see order_number_for) that inventory rows cross-reference.
# recons (schema 19): kind is 'injection' (default) or 'nasal'; nasal sprays keep the pump volume, sprays per dose,
# times per day and priming sprays.
# orders.archived_at (schema 22): when it was archived (Settings › Order archive); NULL for an active order.
OTHER_COLUMNS = {"source_recipes": [("lookup", "TEXT"), ("previous", "TEXT"),  # schema 29: address pattern, undo copy
                                    ("paste_only", "INTEGER NOT NULL DEFAULT 0")],  # schema 30: never fetch; guide a paste
                 "protocols": [("route", "TEXT")], "orders": [("order_number", "TEXT"), ("archived_at", "TEXT")],
                 "recons": [("kind", "TEXT"), ("spray_ml", "REAL"), ("sprays", "REAL"), ("per_day", "REAL"),
                            ("prime_sprays", "INTEGER")],
                 # metrics (schema 20): time of the reading, where it came from (manual / withings) and the id it has
                 # there, so a re-sync updates instead of duplicating (unique index idx_metrics_ext)
                 "metrics": [("recorded_at", "TEXT"), ("source", "TEXT"), ("ext_id", "TEXT")],
                 # doses (schema 34): the route it was taken by, and how it went: feel 1-5, effects and side effects
                 # noticed. site is where it went for that route (injection site, nostril, area, with food...).
                 "doses": [("route", "TEXT"), ("feel", "INTEGER"), ("effects", "TEXT"), ("side_effects", "TEXT")],
                 # inventory (schema 21): pills per strip for pills packed in strips (order pack 10x10 = 10 strips of 10).
                 # When set, on_hand_count and used count strips and a dose on hand is strips × per_unit × strength.
                 # inventory.archived_at (schema 23): when it was archived (Settings › Inventory archive), like orders
                 "inventory": [("per_unit", "REAL"), ("archived_at", "TEXT")]}

# Columns the API may read/write, with the type used to coerce input.
TABLES = {
    "orders": {
        "order_number": "text", "order_date": "date", "product": "text", "source": "text", "group_buy_source": "text",
        "dose_text": "text", "pack_size": "text", "quantity": "real", "price": "real",
        "gb_link": "text", "gb_name": "text", "order_link": "text",
        "test1": "text", "test2": "text", "test3": "text", "notes": "text",
        "transaction_id": "text", "tracking": "text",
        "coa_recorded": "bool", "received": "bool", "inventoried": "bool",
    },
    "inventory": {
        "item": "text", "strength": "real", "unit": "text", "per_pack": "real", "packs": "real", "per_unit": "real",
        "used": "real", "on_hand_amount": "real", "on_hand_count": "real",
        "source": "text", "manufacturer": "text", "test1": "text", "test2": "text",
        "dop_exp": "date", "notes": "text", "order_id": "int",
    },
    "protocols": {
        "compound": "text", "inventory_id": "int", "dose_amount": "real", "dose_unit": "text",
        "frequency": "text", "interval_days": "int", "days_of_week": "text",
        "times_per_day": "int", "time_of_day": "text",
        "start_date": "date", "end_date": "date", "active": "bool", "notes": "text", "route": "route",
    },
    "doses": {
        "taken_at": "datetime", "compound": "text", "amount": "real", "unit": "text",
        "site": "text", "protocol_id": "int", "inventory_id": "int", "notes": "text",
        "route": "route", "feel": "int", "effects": "text", "side_effects": "text",
    },
    "compounds": {
        "name": "text", "aliases": "text", "category": "text", "route": "route", "other_routes": "routes", "route_overrides": "overrides", "pill": "pill", "images": "images",
        "mechanism_of_action": "text", "pharmacokinetics": "text", "contraindications": "text", "warnings": "text",
        "drug_interactions": "text", "categories": "categories", "cycling": "text",
        "std_form": "form", "std_concentration": "real", "std_volume_ml": "real", "components": "text", "summary": "text",
        "typical_dose": "text", "typical_frequency": "text", "vial_sizes": "text",
        "reconstitution": "text", "storage": "text", "half_life_hours": "real",
        "pubchem_cid": "int", "molecular_formula": "text", "molecular_weight": "real",
        "reference_links": "text", "notes": "text", "needs_review": "bool",
        "std_vial_amount": "real", "std_vial_unit": "text", "std_water_ml": "real", "cycle_length": "text",
        "dosage_chart": "chart", "protocol_overview": "text", "research_applications": "text",
        "benefits": "text", "side_effects": "text", "results_timeline": "text", "stacking": "text",
        "lifestyle": "text", "regulatory_status": "text", "evidence_level": "evidence",
    },
    "recons": {
        "made_on": "date", "compound": "text", "inventory_id": "int", "vial_amount": "real", "vial_unit": "text",
        "water_ml": "real", "dose_amount": "real", "dose_unit": "text", "draw_units": "real", "syringe": "int",
        "frequency": "text", "notes": "text",
        "kind": "text", "spray_ml": "real", "sprays": "real", "per_day": "real", "prime_sprays": "int",
    },
    "metrics": {"recorded_on": "date", "kind": "text", "value": "real", "unit": "text", "notes": "text",
                "recorded_at": "datetime", "source": "text"},
    "sources": {"name": "text", "icon": "text", "description": "text", "link": "text", "notes": "text"},
    "journal_notes": {"noted_at": "datetime", "kind": "text", "compound": "text", "rating": "int", "text": "text"},
    "future_buys": {"item": "text", "source": "text", "link": "text", "expires_on": "date",
                    "images": "images", "status": "text", "notes": "text"},
    "experiences": {
        "compound_id": "int", "source_type": "text", "source_name": "text", "source_url": "text", "reported_on": "date",
        "dose_amount": "real", "dose_unit": "text", "frequency": "text", "duration": "text", "route": "route",
        "outcome": "text", "side_effects": "text", "rating": "int", "tags": "text", "notes": "text", "protocol_id": "int",
    },
}
EXPERIENCE_SOURCES = ("me", "forum", "podcast", "video", "practitioner", "article", "friend", "other")
ORDER_BY = {
    "orders": "order_date DESC, id DESC", "inventory": "item COLLATE NOCASE, id",
    "protocols": "active DESC, compound COLLATE NOCASE", "doses": "taken_at DESC",
    "compounds": "name COLLATE NOCASE", "metrics": "recorded_on DESC, id DESC",
    "sources": "name COLLATE NOCASE", "recons": "made_on DESC, id DESC",
    "experiences": "reported_on DESC, id DESC",
    "future_buys": "status != 'open', expires_on IS NULL, expires_on, id DESC",
    "journal_notes": "noted_at DESC, id DESC",
}
BUY_STATUSES = ("open", "bought", "passed")
NOTE_KINDS = ("note", "mood", "energy", "sleep", "symptom", "side_effect")
INJECTION_ROUTES = ("subq", "im")
BUY_ITEM_MARKS = ("interested", "bought", "skip")
MAX_BUY_ITEMS = 50

# --------------------------------------------------------------------------- parsing helpers

DATE_FORMATS = ("%Y-%m-%d", "%m/%d/%Y", "%m/%d/%y", "%Y/%m/%d", "%m-%d-%Y")


def parse_date(value):
    s = (value or "").strip()
    if not s:
        return None
    for fmt in DATE_FORMATS:
        try:
            return datetime.strptime(s, fmt).date().isoformat()
        except ValueError:
            pass
    return None


def parse_datetime(value):
    s = (value or "").strip()
    if not s:
        return None
    for fmt in ("%Y-%m-%dT%H:%M:%S", "%Y-%m-%dT%H:%M", "%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M"):
        try:
            return datetime.strptime(s, fmt).isoformat(timespec="minutes")
        except ValueError:
            pass
    d = parse_date(s)
    return f"{d}T00:00" if d else None


def parse_number(value):
    s = str(value if value is not None else "").strip().replace("$", "").replace(",", "")
    if not s:
        return None
    try:
        return float(s)
    except ValueError:
        return None


PACK_RE = re.compile(r"^\s*(\d+(?:\.\d+)?)\s*(?:[x×*]\s*(\d+(?:\.\d+)?))?\s*$", re.IGNORECASE)


def parse_pack(text):
    """An order's pack: '10' is 10 vials (or strips, bottles) per box; '10x10' is 10 strips of 10 pills.
    Returns (units per box, pills per strip or None); (None, None) when it isn't either form."""
    m = PACK_RE.match(str(text or ""))
    if not m:
        return None, None
    return float(m.group(1)), (float(m.group(2)) if m.group(2) else None)


def dose_on_hand(count, per_unit, strength):
    """Total dose left: vials × strength, or strips × pills per strip × strength."""
    if count is None or not strength:
        return None
    return count * (per_unit or 1) * strength


DOSE_RE = re.compile(r"^\s*(\d+(?:\.\d+)?)\s*(mg|mcg|ug|µg|iu|g|ml)?\s*$", re.IGNORECASE)


def parse_dose(text):
    m = DOSE_RE.match(text or "")
    if not m:
        return None, None
    unit = (m.group(2) or "").lower().replace("ug", "mcg").replace("µg", "mcg") or None
    return float(m.group(1)), unit


def is_yes(value):
    return 1 if (value or "").strip() in ("👍", "✅", "✔", "yes", "Yes", "Y", "y", "TRUE", "true", "1", "x", "X") else 0


CHART_UNITS = {"mg": "mg", "mcg": "mcg", "ug": "mcg", "µg": "mcg", "iu": "iu", "ml": "ml"}


def _short(value, limit):
    return re.sub(r"\s+", " ", str(value if value is not None else "")).strip()[:limit]


# Routes of administration (codes match ROUTES in app.js) and how dosing information is backed.
ROUTE_CODES = ("subq", "im", "iv", "oral", "sublingual", "nasal", "topical", "transdermal", "inhaled", "ophthalmic",
               "rectal", "other")
EVIDENCE_CODES = ("clinical", "label", "preclinical", "protocol", "anecdotal")
# words in imported text -> route code
ROUTE_WORDS = [("subq", r"sub-?q\b|sub-?cut(aneous(ly)?)?|\bsc\b"), ("im", r"intramuscular(ly)?|\bim\b"),
               ("iv", r"intravenous(ly)?|\biv\b|infusion"), ("nasal", r"nasal(ly)?|nose spray|nostril|insufflation"),
               ("sublingual", r"sublingual(ly)?|under the tongue|buccal(ly)?|orobuccal"), ("oral", r"\boral(ly)?\b|capsule|tablet"),
               ("topical", r"topical(ly)?|cream"), ("transdermal", r"transdermal|patch")]


def find_route(text):
    for code, pattern in ROUTE_WORDS:
        if re.search(pattern, text or "", re.IGNORECASE):
            return code
    return None


def coerce_route(value):
    v = _short(value, 20).lower()
    if not v:
        return None
    if v not in ROUTE_CODES:
        raise ValueError(f"Unknown route '{v}'")
    return v


# Research categories (the ones peptide-reference.com uses, plus cardiovascular and hormonal for medications);
# codes match RESEARCH_CATEGORIES in app.js
CATEGORY_CODES = ("bodybuilding", "beauty", "weight-loss", "healing", "anti-aging", "sleep", "sexual-health",
                  "cognitive", "immune", "metabolic", "cardiovascular", "hormonal", "bioregulator")


# words on other sites -> research category codes (a site's "Category: Weight Loss", a /category/healing link)
CATEGORY_WORDS = [(r"bioregulat|khavinson", "bioregulator"), (r"hormon|fertility|endocrin", "hormonal"),
                  (r"cardio|heart|vascular", "cardiovascular"), (r"cognit|nootrop|brain|neuro", "cognitive"),
                  (r"heal|recover|repair", "healing"), (r"immun", "immune"), (r"anti-?aging|longevity", "anti-aging"),
                  (r"sexual|libido", "sexual-health"), (r"weight|fat loss|obesity", "weight-loss"), (r"sleep", "sleep"),
                  (r"metabol|diabet", "metabolic"), (r"skin|hair|beauty|cosmetic|tanning", "beauty"),
                  (r"growth hormone|muscle|bodybuild|performance", "bodybuilding")]


def category_codes(text):
    """'Weight Loss, Healing' or 'weight-loss' -> ['weight-loss', 'healing']; words that fit no category are left out."""
    codes = []
    for part in re.split(r"[,;/|&]|\band\b", str(text or "")):
        part = part.strip().lower()
        code = part.replace(" ", "-") if part.replace(" ", "-") in CATEGORY_CODES else \
            next((c for rx, c in CATEGORY_WORDS if re.search(rx, part)), None)
        if code and code not in codes:
            codes.append(code)
    return codes


def coerce_categories(value):
    """A list (or comma-separated text) of category codes -> 'healing,bodybuilding', unknown codes left out."""
    items = value if isinstance(value, list) else str(value or "").split(",")
    codes = [c for c in dict.fromkeys(_short(x, 30).lower() for x in items) if c in CATEGORY_CODES]
    return ",".join(codes) or None


def coerce_routes(value):
    """A list (or comma-separated text) of route codes -> 'nasal,oral', unknown codes left out."""
    items = value if isinstance(value, list) else str(value or "").split(",")
    codes = [c for c in dict.fromkeys(_short(x, 20).lower() for x in items) if c in ROUTE_CODES]
    return ",".join(codes) or None


# Compound fields that can differ between routes; everything else is shared by all of a compound's routes.
ROUTE_FIELDS = ("typical_dose", "typical_frequency", "protocol_overview", "cycling", "reconstitution", "storage")


def coerce_overrides(value):
    """{route: {field: text}} (or its JSON text) -> JSON text keeping known routes, route fields and non-blank
    values; None when nothing is left. A blank field means 'same as the main route'."""
    if isinstance(value, str):
        if not value.strip():
            return None
        try:
            value = json.loads(value)
        except ValueError as exc:
            raise ValueError("The route-specific values could not be read") from exc
    if not isinstance(value, dict):
        return None
    out = {}
    for route, fields in value.items():
        if route in ROUTE_CODES and isinstance(fields, dict):
            kept = {k: str(fields[k]).strip()[:20000] for k in ROUTE_FIELDS
                    if fields.get(k) is not None and str(fields[k]).strip()}
            if kept:
                out[route] = kept
    return json.dumps(out, ensure_ascii=False) if out else None


def tidy_routes(values):
    """The main route is never also an 'other' route or one with its own values."""
    main = values.get("route")
    if not main:
        return values
    if values.get("other_routes"):
        values["other_routes"] = ",".join(r for r in values["other_routes"].split(",") if r != main) or None
    if values.get("route_overrides"):
        ov = json.loads(values["route_overrides"])
        ov.pop(main, None)
        values["route_overrides"] = json.dumps(ov, ensure_ascii=False) if ov else None
    return values


def coerce_chart(value):
    """Dosage chart rows -> JSON text, or None when there are none. Accepts a list or its JSON text."""
    if isinstance(value, str):
        if not value.strip():
            return None
        try:
            value = json.loads(value)
        except ValueError as exc:
            raise ValueError("The dosage chart could not be read") from exc
    if not isinstance(value, list):
        raise ValueError("The dosage chart must be a list of rows")
    rows = []
    for r in value[:40]:
        if not isinstance(r, dict):
            continue
        row = {"weeks": _short(r.get("weeks"), 40), "dose": parse_number(r.get("dose")),
               "unit": CHART_UNITS.get(_short(r.get("unit"), 10).lower()),
               "frequency": _short(r.get("frequency"), 80), "notes": _short(r.get("notes"), 300)}
        route, evidence = _short(r.get("route"), 20).lower(), _short(r.get("evidence"), 20).lower()
        if route in ROUTE_CODES:
            row["route"] = route
        if evidence in EVIDENCE_CODES:
            row["evidence"] = evidence
        if row["weeks"] or row["dose"] is not None or row["frequency"] or row["notes"]:
            rows.append(row)
    return json.dumps(rows, ensure_ascii=False) if rows else None


def coerce(kind, value):
    if kind == "chart":
        return coerce_chart(value)
    if kind == "evidence":
        v = _short(value, 20).lower()
        return v if v in EVIDENCE_CODES else None
    if kind == "route":
        return coerce_route(value)
    if kind == "routes":
        return coerce_routes(value)
    if kind == "categories":
        return coerce_categories(value)
    if kind == "form":
        v = _short(value, 20).lower()
        return v if v in ("powder", "premixed") else None
    if kind == "overrides":
        return coerce_overrides(value)
    if kind == "pill":
        return coerce_pill(value)
    if kind == "images":
        return coerce_images(value)
    if value is None:
        return None
    if kind == "bool":
        return 1 if value in (True, 1, "1", "true", "on", "yes") else 0
    if isinstance(value, str):
        value = value.strip()
        if value == "":
            return None
    if kind == "real":
        return parse_number(value)
    if kind == "int":
        n = parse_number(value)
        return int(n) if n is not None else None
    if kind == "date":
        return parse_date(str(value))
    if kind == "datetime":
        return parse_datetime(str(value))
    return str(value)


# --------------------------------------------------------------------------- database

class Store:
    """Holds the user-selected database path and opens short-lived connections to it."""

    def __init__(self):
        self.path = None
        self.lock = threading.Lock()
        self.seeds = Seeds(SEED_FILE)

    @contextmanager
    def connect(self):
        if not self.path:
            raise NoDatabase()
        conn = sqlite3.connect(self.path, timeout=10)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        try:
            self.seeds.sync(conn)  # picks up a starter file changed on disk, e.g. by git pull
            yield conn
        finally:
            conn.close()

    def open(self, path, create, remember=True):
        if DEMO and remember:
            raise ValueError("Demo mode can't open another database. Close the demo and run the app normally.")
        p = Path(path).expanduser()
        if not p.is_absolute():
            raise ValueError("Enter a full path, for example C:\\Users\\you\\Documents\\peptides.sqlite")
        if p.exists() and p.is_dir():
            raise ValueError("That path is a folder. Add a file name such as peptides.sqlite")
        if not p.exists():
            if not create:
                raise ValueError("No file at that path. Tick 'Create it' to start a new database there.")
            if not p.parent.exists():
                raise ValueError(f"Folder does not exist: {p.parent}")
        notice = check_version_and_backup(p) if p.exists() and p.stat().st_size > 0 else None
        conn = sqlite3.connect(str(p), timeout=10)
        conn.row_factory = sqlite3.Row
        try:
            conn.execute("PRAGMA journal_mode = WAL")
            conn.executescript(SCHEMA)
            have = {r[1] for r in conn.execute("PRAGMA table_info(compounds)")}
            for col, decl in COMPOUND_COLUMNS:
                if col not in have:
                    conn.execute(f"ALTER TABLE compounds ADD COLUMN {col} {decl}")
            for table, cols in OTHER_COLUMNS.items():
                have = {r[1] for r in conn.execute(f"PRAGMA table_info({table})")}
                for col, decl in cols:
                    if col not in have:
                        conn.execute(f"ALTER TABLE {table} ADD COLUMN {col} {decl}")
            conn.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_metrics_ext ON metrics(ext_id)")
            version = conn.execute("PRAGMA user_version").fetchone()[0]
            if version < 2:
                add_sources_from_orders(conn)  # start the Sources list from names already on orders
            if version < 3:  # start the Compounds list from products already ordered
                ensure_compounds(conn, [r[0] for r in conn.execute("SELECT DISTINCT product FROM orders")])
            share_attachments(conn)
            assign_order_numbers(conn)
            conn.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_number ON orders(order_number)")
            sync_order_flags(conn)
            if version < 24:
                import_legacy_library(conn)
            if version < 32:
                move_buy_prices(conn)
            if version < 34:
                fill_dose_routes(conn)
            if version < SCHEMA_VERSION:
                conn.execute(f"PRAGMA user_version = {SCHEMA_VERSION}")
            set_setting(conn, "app_version", APP_VERSION)
            if notice:
                set_setting(conn, "upgrade_notice", notice)  # shown in the app until dismissed
            conn.commit()
            if version < 15:
                for row in conn.execute("SELECT id, benefits_side_effects, benefits, side_effects FROM compounds "
                                        "WHERE benefits_side_effects IS NOT NULL").fetchall():
                    v = migrate_benefits(dict(row))
                    conn.execute("UPDATE compounds SET benefits = ?, side_effects = ?, benefits_side_effects = ? WHERE id = ?",
                                 (v["benefits"], v["side_effects"], v["benefits_side_effects"], row["id"]))
                conn.commit()
            conn.execute("PRAGMA foreign_keys = ON")
            self.seeds.sync(conn, reopen=True)
        except sqlite3.DatabaseError as exc:
            raise ValueError(f"Not a usable SQLite database: {exc}") from exc
        finally:
            conn.close()
        with self.lock:
            self.path = str(p)
        if remember:
            save_config({"db_path": str(p)})
        return str(p)


class NoDatabase(Exception):
    pass


def load_config():
    try:
        return json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def save_config(cfg):
    CONFIG_DIR.mkdir(parents=True, exist_ok=True)
    CONFIG_FILE.write_text(json.dumps(cfg, indent=2), encoding="utf-8")


def get_setting(conn, key, default=None):
    row = conn.execute("SELECT value FROM settings WHERE key = ?", (key,)).fetchone()
    return json.loads(row[0]) if row else default


def set_setting(conn, key, value):
    conn.execute("INSERT INTO settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                 (key, json.dumps(value)))


# --------------------------------------------------------------------------- compound files (export / import)
# Compounds live in the database. A compound file (JSON, the same format the app used to mirror to
# library/compounds.json) is how they are exported, imported into another database, or, for a database from
# before schema 24, taken in once from the old library file.

LIBRARY_FORMAT = 1
LIBRARY_COLUMNS = ["name", "half_life_hours", "notes"] + [c for c, _ in COMPOUND_COLUMNS]


def compound_record(row):
    """A compounds row -> the dict stored in the library file (empty fields left out)."""
    rec = {"id": row["id"]}
    for col in LIBRARY_COLUMNS:
        v = row[col]
        if v is None or v == "" or (col == "needs_review" and not v):
            continue
        if col in ("dosage_chart", "route_overrides", "pill", "images"):
            try:
                v = json.loads(v)
            except ValueError:
                pass
        rec[col] = v
    return rec


def library_text(conn):
    rows = conn.execute("SELECT * FROM compounds ORDER BY id")
    data = {"format": LIBRARY_FORMAT,
            "about": "Peptide Tracker compounds, exported from a database. Compound profiles and their notes; no "
                     "orders, doses or other records. Import it in Settings.",
            "compounds": [compound_record(r) for r in rows]}
    return json.dumps(data, ensure_ascii=False, indent=2) + "\n"


def parse_library(text, label="The compound file"):
    """The compound records in compound-file text. Raises ValueError when it can't be used."""
    try:
        data = json.loads(text)
    except ValueError as exc:
        raise ValueError(f"{label} is not valid JSON ({exc})") from exc
    if not isinstance(data, dict) or not isinstance(data.get("compounds"), list):
        raise ValueError(f"{label} has no compounds list")
    if data.get("format", 1) > LIBRARY_FORMAT:
        raise ValueError(f"{label} was written by a newer version of Peptide Tracker. Update the app.")
    return [r for r in data["compounds"] if isinstance(r, dict)]


def read_library(path):
    try:
        text = path.read_text(encoding="utf-8")
    except (OSError, UnicodeDecodeError) as exc:
        raise ValueError(f"{path} could not be read ({exc})") from exc
    return parse_library(text, str(path))


SIDE_EFFECT_RE = re.compile(
    r"side[- ]effect|adverse|reaction|\brisks?\b|safety|warning|caution|tolera|nausea|vomit|headache|dizz|fatigue|"
    r"injection[- ]site|irritation|rash|itch|contraindicat|\bavoid\b|toxic|overdose|hypoglyc|hypotens|flush|insomnia|"
    r"anxiety|allerg|call your doctor|stop (using|taking)|seek (medical|emergency)|emergency medical|get medical help|⚠",
    re.IGNORECASE)


def split_benefits(text):
    """Old combined 'Benefits & side effects' text -> (benefits, side effects). A '## heading' and what follows it
    goes by its heading when the heading says which. Otherwise lines go by what they mention, and a side-effect
    lead-in ("Common side effects include:") takes the list after it, up to a blank line or heading."""
    benefits, side = [], []
    for block in re.split(r"\n(?=## )", str(text or "").strip()):
        lines = block.split("\n")
        if lines[0].startswith("## ") and (SIDE_EFFECT_RE.search(lines[0]) or re.search(
                r"benefit|effects? on|healing|support|improv|repair|growth|loss|gain", lines[0], re.I)):
            (side if SIDE_EFFECT_RE.search(lines[0]) else benefits).append(block)
            continue
        follow = False  # inside a list that a side-effect lead-in introduced
        for line in lines:
            t = line.strip()
            if not t or t.startswith("## "):
                follow = False
                (side if t and SIDE_EFFECT_RE.search(t) else benefits).append(line)
                continue
            bullet = bool(re.match(r"^[•·*–-]\s|^\d+[.)]\s", t))
            is_side = (follow == "all" and (bullet or len(t) < 90)) or (follow and bullet) or bool(SIDE_EFFECT_RE.search(t))
            (side if is_side else benefits).append(line)
            if is_side and t.endswith(":"):
                follow = "all"      # "Common side effects include:" takes the short lines and bullets after it
            elif is_side:  # an "include:" list keeps going; otherwise bullets right after a side-effect line stay with it
                follow = "all" if follow == "all" and (bullet or len(t) < 90) else "bullets"
            else:
                follow = False
    tidy = lambda parts: re.sub(r"\n{3,}", "\n\n", "\n".join(parts)).strip() or None
    return tidy(benefits), tidy(side)


def migrate_benefits(values):
    """Split an old combined value into benefits / side_effects (only when those are still empty)."""
    old = values.get("benefits_side_effects")
    if old and not values.get("benefits") and not values.get("side_effects"):
        values["benefits"], values["side_effects"] = split_benefits(old)
    if old and (values.get("benefits") or values.get("side_effects")):
        values["benefits_side_effects"] = None
    return values


def library_row(rec):
    """A library record -> (id, {column: value}) checked like input from the form; None if unusable."""
    try:
        cid = int(rec.get("id"))
    except (TypeError, ValueError):
        return None
    values = {}
    for col in LIBRARY_COLUMNS:
        v = rec.get(col)
        if v is None:
            continue
        try:
            values[col] = coerce(TABLES["compounds"].get(col, "text"), v)
        except ValueError:
            continue
    values["needs_review"] = values.get("needs_review") or 0
    migrate_benefits(values)  # a library file from before 1.25 has the combined field
    name = values.get("name")
    return (cid, values) if cid > 0 and name and str(name).strip() else None


def apply_library(conn, records, first):
    """Make the compounds table match the library records, keeping attachment links by id.
    first=True is a database that has never been synced: its compounds that aren't in the library are kept
    (and so get added to it), and ones whose name matches a library entry under another id take that id."""
    lib = {}
    names = set()
    for rec in records:
        parsed = library_row(rec)
        if parsed and parsed[0] not in lib and parsed[1]["name"].casefold() not in names:
            lib[parsed[0]] = parsed[1]
            names.add(parsed[1]["name"].casefold())
    by_name = {v["name"].casefold(): cid for cid, v in lib.items()}
    mapping = {}  # database id -> id after the sync; ids missing here are dropped
    keep = {}
    if first:
        db_rows = [dict(r) for r in conn.execute("SELECT * FROM compounds ORDER BY id")]
        next_id = max([*lib, *(r["id"] for r in db_rows), 0]) + 1
        for r in db_rows:
            target = by_name.get(r["name"].casefold())
            if target is None and r["id"] in lib:
                target, next_id = next_id, next_id + 1  # a compound only in this database; its id is taken
            if target is None:
                target = r["id"]
            mapping[r["id"]] = target
            if target not in lib:
                keep[target] = {c: r[c] for c in LIBRARY_COLUMNS}
    else:
        mapping = {cid: cid for cid in lib}
    links = conn.execute("SELECT attachment_id, compound_id, added_at FROM attachment_links").fetchall()
    conn.execute("DELETE FROM attachment_links")
    conn.execute("DELETE FROM compounds")
    for cid, values in [*lib.items(), *keep.items()]:
        cols = ["id", *values]
        conn.execute(f"INSERT INTO compounds ({', '.join(cols)}) VALUES ({', '.join('?' * len(cols))})",
                     [cid, *values.values()])
    final = set(lib) | set(keep)
    for aid, cid, added in links:
        new = mapping.get(cid) if first else cid
        if new in final:
            conn.execute("INSERT OR IGNORE INTO attachment_links(attachment_id, compound_id, added_at) VALUES (?, ?, ?)",
                         (aid, new, added))


def import_legacy_library(conn):
    """Once, for a database from before schema 24: take in the compounds of the old library/compounds.json (if it is
    still there), as the app used to on every open, so nothing edited only in that file is lost."""
    if not LEGACY_LIBRARY_FILE.is_file():
        return
    try:
        records = read_library(LEGACY_LIBRARY_FILE)
    except ValueError as exc:
        print(f"Old compound library not taken in: {exc}", file=sys.stderr)
        return
    if records:
        apply_library(conn, records, first=not get_setting(conn, "library_synced"))
    set_setting(conn, "library_synced", True)


def import_compounds(conn, text, overwrite=False):
    """Add the compounds of an exported compound file, matched by name (ignoring case). New names are added.
    For names already here, empty fields are filled in, or with overwrite every field in the file replaces ours.
    Ids in the file are ignored (they belong to the database it came from). Returns counts."""
    records = parse_library(text)
    have = {r["name"].casefold(): dict(r) for r in conn.execute("SELECT * FROM compounds")}
    added, updated, unchanged, skipped = [], [], 0, 0
    for rec in records:
        parsed = library_row({**rec, "id": 1})  # ids don't matter here; library_row needs a valid one
        if not parsed:
            skipped += 1
            continue
        values = parsed[1]
        name = values["name"].strip()
        values["name"] = name
        cur = have.get(name.casefold())
        if cur is None:
            cols = list(values)
            conn.execute(f"INSERT INTO compounds ({', '.join(cols)}) VALUES ({', '.join('?' * len(cols))})",
                         list(values.values()))
            have[name.casefold()] = values
            added.append(name)
            continue
        change = {c: v for c, v in values.items() if c != "name" and v not in (None, "")
                  and v != cur.get(c) and (overwrite or (cur.get(c) in (None, "") and c != "needs_review"))}
        if change:
            conn.execute(f"UPDATE compounds SET {', '.join(f'{c} = ?' for c in change)} WHERE id = ?",
                         [*change.values(), cur["id"]])
            cur.update(change)
            updated.append(name)
        else:
            unchanged += 1
    conn.commit()
    return {"added": added, "updated": updated, "unchanged": unchanged, "skipped": skipped}


# --------------------------------------------------------------------------- source recipes
# Per site, which section of a page goes to which compound field: remembered from your choices in Import from page, and
# offered again (never applied unseen) the next time a page from that site is read. A recipe is data only: heading
# patterns and field names, so a shared recipe can't run anything, and a site that changes just matches fewer headings.

# The compound fields a recipe can fill, with the names the form shows (also written into the example file)
RECIPE_FIELD_LABELS = {
    "summary": "Overview", "protocol_overview": "Protocol overview", "cycling": "Cycling", "reconstitution": "Reconstitution",
    "storage": "Storage", "stacking": "Stacking", "research_applications": "Research applications", "benefits": "Benefits",
    "results_timeline": "Results & timeline", "side_effects": "Side effects", "mechanism_of_action": "Mechanism of action",
    "pharmacokinetics": "Pharmacokinetics", "contraindications": "Contraindications", "warnings": "Warnings & precautions",
    "drug_interactions": "Drug interactions", "lifestyle": "Lifestyle factors", "regulatory_status": "Regulatory status",
    "components": "Blend composition", "reference_links": "References", "notes": "Notes"}
RECIPE_FIELDS = set(RECIPE_FIELD_LABELS)
RECIPE_STOPWORDS = {"the", "a", "an", "and", "of", "for", "to", "how", "in", "on", "with", "your", "its", "it", "is", "what",
                    "this", "these", "you", "our", "about", "do", "does", "should", "can", "i", "my"}
RECIPE_MATCH = 0.75  # share of heading words that must agree when the wording isn't identical


def _norm_words(text):
    return re.sub(r"[^a-z0-9{}]+", " ", str(text or "").lower().translate(GREEK)).split()


def heading_pattern(heading, names=()):
    """'BPC-157 Storage & Handling' with names ['BPC 157'] -> '{compound} storage handling'."""
    words = _norm_words(heading)
    for name in sorted({tuple(_norm_words(n)) for n in names if n and _norm_words(n)}, key=len, reverse=True):
        n, i, out = len(name), 0, []
        while i < len(words):
            if tuple(words[i:i + n]) == name:
                out.append("{compound}")
                i += n
            else:
                out.append(words[i])
                i += 1
        words = out
    return re.sub(r"(\{compound\}\s*)+", "{compound} ", " ".join(words)).strip()


def _pattern_similarity(a, b):
    wa = {w for w in a.split() if w not in RECIPE_STOPWORDS and w != "{compound}"}
    wb = {w for w in b.split() if w not in RECIPE_STOPWORDS and w != "{compound}"}
    if not wa or not wb:
        return 1.0 if a == b else 0.0
    return len(wa & wb) / len(wa | wb)


def match_recipe(mapping, sections, names=()):
    """[{section, field, heading}] for the sections of a page that match the recipe's remembered headings."""
    patterns = [heading_pattern(s.get("heading"), names) for s in sections]
    used, matched = set(), []
    for entry in mapping:
        best, score = None, 0.0
        for i, p in enumerate(patterns):
            if i in used:
                continue
            sc = 1.0 if p == entry["heading"] else _pattern_similarity(p, entry["heading"])
            if sc > score:
                best, score = i, sc
        if best is not None and score >= RECIPE_MATCH:
            used.add(best)
            matched.append({"section": best, "field": entry["field"], "heading": entry["heading"]})
    return sorted(matched, key=lambda m: m["section"])


def recipe_host(url):
    host = (urlparse(url if "://" in str(url or "") else f"https://{url or ''}").hostname or "").lower()
    return host.removeprefix("www.")


def _recipe_row(r):
    d = dict(r)
    d["mapping"] = json.loads(d["mapping"])
    d["has_previous"] = bool(d.pop("previous", None))
    return d


def _recipe_snapshot(row):
    return json.dumps({"name": row["name"], "mapping": json.loads(row["mapping"]), "lookup": row["lookup"],
                       "paste_only": row["paste_only"]}, ensure_ascii=False)


PAGE_READS_KEPT = 200
RETIRED_SITE_ENDPOINTS = ("peptide-reference", "peptidedge", "peptibase", "peptide-catalog")  # removed in 1.65.0
PAGE_READ_MAX = 3 * 1024 * 1024  # compressed size of one saved read


def save_page_read(conn, body):
    """Keep a page read (the result shown in Import from page) for Recent reads. A read of the same page for the same
    compound replaces the earlier one; beyond PAGE_READS_KEPT the oldest go."""
    result = body.get("result")
    if not isinstance(result, dict) or not isinstance(result.get("sections"), list):
        raise ValueError("Nothing to keep: the read has no sections")
    result = {k: v for k, v in result.items() if k not in ("saved_copy", "read_id")}
    url = _short(result.get("url"), 2000) or None
    compound = _short(body.get("compound"), 200) or None
    cid = coerce("int", body.get("compound_id"))
    if cid and not conn.execute("SELECT 1 FROM compounds WHERE id = ?", (cid,)).fetchone():
        cid = None
    if not cid and compound:
        cid = match_compound(compound_index(conn), compound)
    who = f"c{cid}" if cid else f"n{norm_key(compound or '')}"
    where = url or "text:" + hashlib.sha256(json.dumps(result.get("sections"), sort_keys=True).encode()).hexdigest()[:16]
    data = zlib.compress(json.dumps(result, ensure_ascii=False).encode("utf-8"), 6)
    if len(data) > PAGE_READ_MAX:
        raise ValueError("This read is too large to keep")
    again = body.get("again") if isinstance(body.get("again"), dict) else None
    kind = _short(body.get("kind"), 20) or ("page" if url else "pasted")
    row = (f"{who}|{where}", url, _short(result.get("site"), 200) or (recipe_host(url) if url else None),
           _short(result.get("title"), 300) or None, cid, compound, kind,
           _short((result.get("recipe") or {}).get("name"), 80) or None, len(result["sections"]),
           json.dumps(again, ensure_ascii=False) if again else None, data, datetime.now().isoformat(timespec="seconds"))
    conn.execute("INSERT INTO page_reads (read_key, url, site, title, compound_id, compound, kind, recipe, sections, again, "
                 "data, read_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(read_key) DO UPDATE SET "
                 "url = excluded.url, site = excluded.site, title = excluded.title, compound_id = excluded.compound_id, "
                 "compound = excluded.compound, kind = excluded.kind, recipe = excluded.recipe, sections = excluded.sections, "
                 "again = excluded.again, data = excluded.data, read_at = excluded.read_at", row)
    conn.execute("DELETE FROM page_reads WHERE id NOT IN (SELECT id FROM page_reads ORDER BY read_at DESC, id DESC LIMIT ?)",
                 (PAGE_READS_KEPT,))
    conn.commit()
    return {"id": conn.execute("SELECT id FROM page_reads WHERE read_key = ?", (row[0],)).fetchone()[0]}


def list_page_reads(conn, cid=None, name=None):
    """Recent reads, newest first, without their saved copies; `mine` marks the ones for this compound (by id, or by
    the name or an alias of it), which the panel lists first."""
    keys = set()
    if cid:
        c = conn.execute("SELECT * FROM compounds WHERE id = ?", (cid,)).fetchone()
        keys = compound_keys(c) if c else set()
    if name:
        keys.add(norm_key(compound_name_from_product(name)))
    keys.discard("")
    out = []
    for r in conn.execute("SELECT id, url, site, title, compound_id, compound, kind, recipe, sections, again, read_at "
                          "FROM page_reads ORDER BY read_at DESC, id DESC"):
        d = dict(r)
        d["again"] = json.loads(d["again"]) if d["again"] else None
        if d["again"] and d["again"].get("endpoint") in RETIRED_SITE_ENDPOINTS:  # the built-in site buttons are recipes now
            d["again"] = {"endpoint": "page-import", "body": {"url": d["url"]}} if d["url"] else None
        d["mine"] = bool(cid and d["compound_id"] == cid) or (
            bool(d["compound"]) and norm_key(compound_name_from_product(d["compound"])) in keys)
        out.append(d)
    return out


def get_page_read(conn, read_id):
    r = conn.execute("SELECT data, read_at FROM page_reads WHERE id = ?", (read_id,)).fetchone()
    if not r:
        raise LookupError("That read is no longer kept")
    return {**json.loads(zlib.decompress(r["data"]).decode("utf-8")), "saved_copy": r["read_at"], "read_id": read_id}


def with_recipe(result, names):
    """Add the matching recipe (if any) to a page-import result."""
    host = recipe_host(result.get("url")) if result.get("url") else ""
    if not host or not STORE.path:
        return result
    with STORE.connect() as conn:
        r = conn.execute("SELECT * FROM source_recipes WHERE host = ?", (host,)).fetchone()
        if not r:
            return {**result, "recipe_host": host}
        rec = _recipe_row(r)
        matched = match_recipe(rec["mapping"], result.get("sections") or [], names)
        conn.execute("UPDATE source_recipes SET uses = uses + 1, last_used_at = ? WHERE id = ?",
                     (datetime.now().isoformat(timespec="seconds"), rec["id"]))
        conn.commit()
    # expected counts fields, so a recipe with two headings for one field (sites that word it either way) can be complete
    return {**result, "recipe_host": host, "recipe": {"id": rec["id"], "name": rec["name"], "host": host, "matched": matched,
                                                      "expected": len({m["field"] for m in rec["mapping"]})}}


def _clean_mapping(mapping, names=()):
    out = {}
    for m in mapping if isinstance(mapping, list) else []:
        if not isinstance(m, dict) or m.get("field") not in RECIPE_FIELDS:
            continue
        pattern = heading_pattern(m.get("heading"), names) if names else " ".join(_norm_words(m.get("heading")))
        if pattern:
            out[pattern] = m["field"]
    return [{"heading": h, "field": f} for h, f in out.items()]


def save_recipe(conn, host, name, mapping, names=(), merge=True, url=None, lookup=None, paste_only=None):
    """Create or update the recipe for a site. New choices replace the field for the same heading; others are kept.
    url: the page the choices were made on, to learn the lookup address from. The version before is kept for Undo."""
    host = recipe_host(host)
    if not host or "." not in host:
        raise ValueError("A recipe needs the site's address")
    new = _clean_mapping(mapping, [n for n in names if n])
    if not new:
        raise ValueError("Nothing to remember yet: use at least one section first")
    now = datetime.now().isoformat(timespec="seconds")
    old = conn.execute("SELECT * FROM source_recipes WHERE host = ?", (host,)).fetchone()
    combined = {m["heading"]: m["field"] for m in (json.loads(old["mapping"]) if old and merge else [])}
    combined.update({m["heading"]: m["field"] for m in new})
    mapping_json = json.dumps([{"heading": h, "field": f} for h, f in combined.items()], ensure_ascii=False)
    name = re.sub(r"\s+", " ", str(name or "")).strip()[:80] or (old["name"] if old else host)
    learned = learn_lookup(url, names) if url and recipe_host(url) == host else None
    lookup = check_lookup(lookup, host) if lookup else learned or (old["lookup"] if old else None)
    paste = int(bool(paste_only)) if paste_only is not None else (old["paste_only"] if old else 0)
    if old:
        conn.execute("UPDATE source_recipes SET mapping = ?, name = ?, lookup = ?, paste_only = ?, previous = ?, updated_at = ? "
                     "WHERE id = ?", (mapping_json, name, lookup, paste, _recipe_snapshot(old), now, old["id"]))
    else:
        conn.execute("INSERT INTO source_recipes(host, name, mapping, lookup, paste_only, created_at, updated_at) "
                     "VALUES (?, ?, ?, ?, ?, ?, ?)", (host, name, mapping_json, lookup, paste, now, now))
    conn.commit()
    return _recipe_row(conn.execute("SELECT * FROM source_recipes WHERE host = ?", (host,)).fetchone())


def _recipe_or_404(conn, recipe_id):
    r = conn.execute("SELECT * FROM source_recipes WHERE id = ?", (recipe_id,)).fetchone()
    if not r:
        raise LookupError("recipe not found")
    return r


# Lookup addresses: the page a recipe was made on, with the compound's name swapped for a placeholder.
# {slug} = words joined by "-", {slug_} = by "_", {slugx} = run together (all lowercase); {query} = the name for a search box.
LOOKUP_PLACEHOLDERS = ("{slug}", "{slug_}", "{slugx}", "{query}")


def _slug_forms(name):
    words = _norm_words(name)
    return {"{slug}": "-".join(words), "{slug_}": "_".join(words), "{slugx}": "".join(words)} if words else {}


def learn_lookup(url, names):
    """'https://site/peptides/bpc-157/' + ['BPC 157'] -> 'https://site/peptides/{slug}/'; a search page
    ('...?q=bpc+157') -> '...?q={query}'. None when the name isn't in the address."""
    try:
        u = urlparse(str(url or ""))
    except ValueError:
        return None
    if u.scheme not in ("http", "https"):
        return None
    names = sorted({n for n in names if n and _norm_words(n)}, key=lambda n: len(_norm_words(n)), reverse=True)
    for key, values in parse_qs(u.query, keep_blank_values=True).items():
        for n in names:
            if values and _norm_words(values[0]) == _norm_words(n):
                query = "&".join(f"{k}={'{query}' if k == key else quote(v[0], safe='')}" for k, v in parse_qs(u.query, keep_blank_values=True).items())
                return u._replace(query=query, fragment="").geturl()
    path = u.path
    for n in names:
        # longer forms first, so "bpc-157" wins over "bpc157" when both could match
        for ph, form in sorted(_slug_forms(n).items(), key=lambda kv: -len(kv[1])):
            m = re.search(re.escape(form), path, re.IGNORECASE)
            if m and len(form) >= 3:
                return u._replace(path=path[:m.start()] + ph + path[m.end():], query=u.query, fragment="").geturl()
    return None


def fill_lookup(lookup, name):
    forms = _slug_forms(name)
    if not forms:
        return None
    out = lookup.replace("{query}", quote(str(name).strip()))
    for ph, form in forms.items():
        out = out.replace(ph, form)
    return out


def check_lookup(lookup, host):
    lookup = str(lookup or "").strip()
    if not lookup:
        return None
    if not re.match(r"^https?://", lookup, re.IGNORECASE) or not any(p in lookup for p in LOOKUP_PLACEHOLDERS):
        raise ValueError("The address must start with https:// and contain {slug}, {slug_}, {slugx} or {query} where the name goes")
    if recipe_host(lookup.replace("{", "").replace("}", "")) != host:
        raise ValueError(f"The address must be on {host}")
    return lookup


def set_recipe_paste_only(conn, recipe_id, on):
    old = _recipe_or_404(conn, recipe_id)
    conn.execute("UPDATE source_recipes SET paste_only = ?, previous = ? WHERE id = ?", (1 if on else 0, _recipe_snapshot(old), recipe_id))
    conn.commit()
    return _recipe_row(_recipe_or_404(conn, recipe_id))


def set_recipe_lookup(conn, recipe_id, lookup):
    old = _recipe_or_404(conn, recipe_id)
    lookup = check_lookup(lookup, old["host"])
    conn.execute("UPDATE source_recipes SET lookup = ?, previous = ? WHERE id = ?", (lookup, _recipe_snapshot(old), recipe_id))
    conn.commit()
    return _recipe_row(_recipe_or_404(conn, recipe_id))


def forget_recipe_heading(conn, recipe_id, heading):
    old = _recipe_or_404(conn, recipe_id)
    mapping = [m for m in json.loads(old["mapping"]) if m["heading"] != heading]
    if len(mapping) == len(json.loads(old["mapping"])):
        raise LookupError("That heading isn't in the recipe")
    conn.execute("UPDATE source_recipes SET mapping = ?, previous = ?, updated_at = ? WHERE id = ?",
                 (json.dumps(mapping, ensure_ascii=False), _recipe_snapshot(old), datetime.now().isoformat(timespec="seconds"), recipe_id))
    conn.commit()
    return _recipe_row(_recipe_or_404(conn, recipe_id))


def undo_recipe(conn, recipe_id):
    """Back to the version before the last change (one step; undoing twice swaps back)."""
    old = _recipe_or_404(conn, recipe_id)
    if not old["previous"]:
        raise ValueError("Nothing to undo")
    prev = json.loads(old["previous"])
    conn.execute("UPDATE source_recipes SET name = ?, mapping = ?, lookup = ?, paste_only = ?, previous = ?, updated_at = ? "
                 "WHERE id = ?", (prev["name"], json.dumps(prev["mapping"], ensure_ascii=False), prev.get("lookup"),
                                  int(prev.get("paste_only") or 0), _recipe_snapshot(old), datetime.now().isoformat(timespec="seconds"),
                                  recipe_id))
    conn.commit()
    return _recipe_row(_recipe_or_404(conn, recipe_id))


def _name_score(text, names):
    """How well a link (its address and text) matches the compound: share of the name's words found, best name wins."""
    hay = set(_norm_words(text))
    joined = "".join(_norm_words(text))
    best = 0.0
    for n in names:
        words = _norm_words(n)
        if not words:
            continue
        hits = sum(1 for w in words if w in hay) / len(words)
        if "".join(words) in joined:
            hits = max(hits, 1.0)
        best = max(best, hits)
    return best


def _links_on(html, base):
    out = []
    for m in re.finditer(r"<a\b[^>]*href=[\"']([^\"'#]+)[\"'][^>]*>(.*?)</a>", html, re.IGNORECASE | re.DOTALL):
        href = urljoin(base, unescape(m.group(1)))
        text = re.sub(r"\s+", " ", unescape(re.sub(r"<[^>]+>", " ", m.group(2)))).strip()
        out.append((href, text))
    return out


def _sitemap_urls(base, host, limit=4000):
    """Page addresses from the site's sitemap.xml (and up to 5 child sitemaps). base: 'https://site.com'."""
    urls, queue, seen = [], [f"{base}/sitemap.xml", f"{base}/sitemap_index.xml"], set()
    while queue and len(seen) < 7 and len(urls) < limit:
        sm = queue.pop(0)
        if sm in seen:
            continue
        seen.add(sm)
        try:
            _, xml, _ = fetch_page(sm)
        except (ValueError, LookupError):
            continue
        locs = re.findall(r"<loc>\s*([^<\s]+)\s*</loc>", xml, re.IGNORECASE)
        for loc in locs:
            loc = unescape(loc)
            if re.search(r"\.xml(\.gz)?$", loc, re.IGNORECASE):
                queue.append(loc)
            elif recipe_host(loc) == host:
                urls.append(loc)
    return urls[:limit]


def find_with_recipe(recipe_id, names):
    """Find the compound on a recipe's site. Tries the lookup address for each name; on a miss, offers candidate pages
    from the site's search (a {query} lookup) or its sitemap. Returns {"page": page-import result} or
    {"candidates": [...], "tried": [...]}."""
    names = [n for n in dict.fromkeys(n.strip() for n in names) if n]
    if not names:
        raise ValueError("Enter the compound name first")
    with STORE.connect() as conn:
        rec = _recipe_row(_recipe_or_404(conn, recipe_id))
    lookup, host, tried, candidates = rec.get("lookup"), rec["host"], [], {}
    if rec.get("paste_only"):  # never fetched: guide a paste of the compound's page instead
        page = fill_lookup(lookup, names[0]) if lookup and "{query}" not in lookup else None
        return {"paste": page or f"https://{host}/", "recipe": {"id": rec["id"], "name": rec["name"], "host": host}}
    if lookup and "{query}" not in lookup:
        for n in names:
            url = fill_lookup(lookup, n)
            if not url or url in tried:
                continue
            tried.append(url)
            try:
                return {"page": with_recipe(page_import(url=url), names), "recipe_id": recipe_id}
            except LookupError:
                continue  # not on the site under this name
            except ValueError as exc:
                raise ValueError(f"{rec['name']}: {exc}") from exc
    if lookup and "{query}" in lookup:
        for n in names[:3]:
            url = fill_lookup(lookup, n)
            tried.append(url)
            try:
                final, html, _ = fetch_page(url)
            except (ValueError, LookupError):
                continue
            for href, text in _links_on(html, final):
                if recipe_host(href) == host and href.split("?")[0] != final.split("?")[0]:
                    score = _name_score(f"{href} {text}", names)
                    if score >= 0.5 and score > candidates.get(href, (0, ""))[0]:
                        candidates[href] = (score, text)
    if not candidates:
        lu = urlparse(lookup) if lookup else None
        for loc in _sitemap_urls(f"{lu.scheme}://{lu.netloc}" if lu else f"https://{host}", host):
            score = _name_score(urlparse(loc).path, names)
            if score >= 0.5:
                candidates[loc] = (score, "")
    best = sorted(candidates.items(), key=lambda kv: (-kv[1][0], len(kv[0])))[:12]
    return {"candidates": [{"url": u, "title": t or urlparse(u).path.strip("/").replace("-", " ")[:100], "score": round(sc, 2)}
                           for u, (sc, t) in best], "tried": tried, "recipe": {"id": rec["id"], "name": rec["name"], "host": host}}


def list_recipes(conn):
    return [_recipe_row(r) for r in conn.execute("SELECT * FROM source_recipes ORDER BY name COLLATE NOCASE")]


def rename_recipe(conn, recipe_id, name):
    name = re.sub(r"\s+", " ", str(name or "")).strip()[:80]
    if not name:
        raise ValueError("Enter a name")
    old = _recipe_or_404(conn, recipe_id)
    conn.execute("UPDATE source_recipes SET name = ?, previous = ? WHERE id = ?", (name, _recipe_snapshot(old), recipe_id))
    conn.commit()
    return _recipe_row(conn.execute("SELECT * FROM source_recipes WHERE id = ?", (recipe_id,)).fetchone())


def export_recipes(conn):
    return json.dumps({"format": 1, "kind": "peptide-tracker-source-recipes",
                       "about": "Peptide Tracker source recipes: per site, which page heading goes to which compound "
                                "field. Data only. Import in Settings › Sources.",
                       "recipes": [{"host": r["host"], "name": r["name"], "mapping": r["mapping"], "lookup": r["lookup"],
                                    "paste_only": bool(r["paste_only"])} for r in list_recipes(conn)]},
                      ensure_ascii=False, indent=2) + "\n"


def example_recipes():
    """A recipes file to copy and edit by hand: one made-up site, with notes on every part. Import ignores the notes."""
    return json.dumps({
        "format": 1, "kind": "peptide-tracker-source-recipes",
        "about": "Peptide Tracker source recipes: per site, which page heading goes to which compound field. Data only. "
                 "Edit the recipe below for your site (host, name, lookup, mapping), then import it in Settings › Sources.",
        "help": {
            "host": "The site's address without https:// or www., e.g. example.com.",
            "name": "The button's label under Your sources.",
            "lookup": "The address of a compound's page, with {slug} where the name goes: {slug} = words-joined-by-dashes "
                      "(bpc-157), {slug_} = by_underscores, {slugx} = run together (bpc157), {query} = the name for a search "
                      "page (…?q={query}). Leave it out and the button offers likely pages from the site's sitemap.",
            "paste_only": "true: the app never fetches this site; the button opens the paste box with the page address instead.",
            "mapping": "One entry per page heading. Write {compound} where the heading contains the compound's name "
                       "('How does {compound} work?'). Case, punctuation and small words don't matter, and close wording "
                       "still matches. Two headings may go to the same field (sites that word it either way).",
            "fields": RECIPE_FIELD_LABELS,
        },
        "recipes": [{
            "host": "example.com", "name": "Example site", "lookup": "https://example.com/peptides/{slug}", "paste_only": False,
            "mapping": [{"heading": "{compound} overview", "field": "summary"},
                        {"heading": "How does {compound} work?", "field": "mechanism_of_action"},
                        {"heading": "Dosage", "field": "protocol_overview"},
                        {"heading": "Dosing protocol", "field": "protocol_overview"},
                        {"heading": "Storage", "field": "storage"},
                        {"heading": "Side effects", "field": "side_effects"},
                        {"heading": "References", "field": "reference_links"}]}],
    }, ensure_ascii=False, indent=2) + "\n"


def import_recipes(conn, text):
    try:
        data = json.loads(text)
    except ValueError as exc:
        raise ValueError(f"The recipes file is not valid JSON ({exc})") from exc
    if not isinstance(data, dict) or data.get("kind") != "peptide-tracker-source-recipes" or not isinstance(data.get("recipes"), list):
        raise ValueError("That isn't a Peptide Tracker recipes file")
    added, updated, skipped = [], [], 0
    for r in data["recipes"]:
        if not isinstance(r, dict):
            skipped += 1
            continue
        existed = conn.execute("SELECT 1 FROM source_recipes WHERE host = ?", (recipe_host(r.get("host")),)).fetchone()
        try:
            rec = save_recipe(conn, r.get("host"), r.get("name"), r.get("mapping"), lookup=r.get("lookup") or None,
                              paste_only=r.get("paste_only") if "paste_only" in r else None)
        except ValueError:
            skipped += 1
            continue
        (updated if existed else added).append(rec["name"])
    return {"added": added, "updated": updated, "skipped": skipped}


# --------------------------------------------------------------------------- saved copies of tests
# Test / COA links point at lab sites that can go offline (or remove a test). Keeping a copy here is optional and only
# happens when you ask: download it from the link (where the site allows), or add a PDF or image yourself. There are no
# site-specific scrapers (they break when sites change), and bot protection is never worked around.

TEST_COPY_TYPES = {"pdf": "application/pdf", "png": "image/png", "jpg": "image/jpeg", "gif": "image/gif",
                   "webp": "image/webp", "html": "text/html; charset=utf-8"}
TEST_COPY_NAME_RE = re.compile(r"^[0-9a-f]{32}\.(pdf|png|jpg|gif|webp|html)$")
TEST_LINK_RE = re.compile(r"""https?://(?:(?!https?://)[^\s<>"'])+|\bwww\.(?:(?!https?://)[^\s<>"'])+""", re.IGNORECASE)
TEST_FIELDS = {"orders": ("test1", "test2", "test3"), "inventory": ("test1", "test2")}
MAX_TEST_COPY = 15 * 1024 * 1024


def TEST_COPY_DIR():
    return ATTACH_DIR / "test-copies"


def test_links(text):
    """The links in a test field, exactly as the app shows them (same rules as allLinks in app.js)."""
    out = []
    for m in TEST_LINK_RE.finditer(str(text or "")):
        raw = re.sub(r"[).,;:!?]+$", "", m.group(0))
        out.append(raw if re.match(r"^https?:", raw, re.IGNORECASE) else "https://" + raw)
    return list(dict.fromkeys(out))


def all_test_links(conn):
    """{url: [(table, id, label)]} for every test link on orders and inventory."""
    found = {}
    for table, cols in TEST_FIELDS.items():
        name = "product" if table == "orders" else "item"
        for r in conn.execute(f"SELECT id, {name} AS label, archived_at, {', '.join(cols)} FROM {table}"):
            for col in cols:
                for url in test_links(r[col]):
                    found.setdefault(url, []).append({"table": table, "id": r["id"], "label": r["label"],
                                                      "archived": bool(r["archived_at"])})
    return found


def _sniff_ext(data, ctype):
    if data.startswith(b"%PDF"):
        return "pdf"
    kind = image_kind(data)
    if kind:
        return kind
    if "html" in ctype or re.search(rb"<(html|body|div|p)\b", data[:4000], re.IGNORECASE):
        return "html"
    return None


def _store_copy(conn, url, data, ext, method, title=None):
    TEST_COPY_DIR().mkdir(parents=True, exist_ok=True)
    stored = f"{uuid.uuid4().hex}.{ext}"
    (TEST_COPY_DIR() / stored).write_bytes(data)
    old = conn.execute("SELECT stored_name FROM test_copies WHERE url = ?", (url,)).fetchone()
    now = datetime.now().isoformat(timespec="seconds")
    conn.execute("INSERT INTO test_copies(url, method, stored_name, content_type, size, title, saved_at, last_error, last_try_at) "
                 "VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?) ON CONFLICT(url) DO UPDATE SET method = excluded.method, "
                 "stored_name = excluded.stored_name, content_type = excluded.content_type, size = excluded.size, "
                 "title = excluded.title, saved_at = excluded.saved_at, last_error = NULL, last_try_at = excluded.last_try_at",
                 (url, method, stored, TEST_COPY_TYPES[ext], len(data), title, now, now))
    conn.commit()
    if old and old["stored_name"]:
        (TEST_COPY_DIR() / old["stored_name"]).unlink(missing_ok=True)
    return test_copy_row(conn, url)


def test_copy_row(conn, url):
    r = conn.execute("SELECT * FROM test_copies WHERE url = ?", (url,)).fetchone()
    return dict(r) if r else None


def _record_failure(conn, url, message):
    now = datetime.now().isoformat(timespec="seconds")
    conn.execute("INSERT INTO test_copies(url, last_error, last_try_at) VALUES (?, ?, ?) "
                 "ON CONFLICT(url) DO UPDATE SET last_error = excluded.last_error, last_try_at = excluded.last_try_at",
                 (url, message, now))
    conn.commit()


def download_test(url):
    """(bytes, ext, title) for a test link, or raises ValueError with a plain reason the user can act on."""
    check_public_url(url)
    opener = urllib.request.build_opener(_NoInternalRedirects)
    req = urllib.request.Request(url, headers={"User-Agent": PAGE_UA, "Accept": "*/*", "Accept-Language": "en-US,en;q=0.8",
                                               "Accept-Encoding": "identity"})
    try:
        with opener.open(req, timeout=12) as r:
            ctype = (r.headers.get("Content-Type") or "").lower()
            data = r.read(MAX_TEST_COPY + 1)
    except urllib.error.HTTPError as exc:
        behind_cf = "cloudflare" in str(exc.headers.get("Server", "")).lower()
        if exc.code in (403, 429) or (exc.code == 503 and behind_cf):
            raise ValueError("The site blocks automatic downloads (bot protection). Open the test in your browser, "
                             "then add its PDF or a screenshot here.") from exc
        if exc.code == 401:
            raise ValueError("The site needs you to sign in. Open it in your browser and add a saved copy here.") from exc
        if exc.code in (404, 410):
            raise ValueError("The site says this test doesn't exist any more (HTTP 404).") from exc
        raise ValueError(f"The site returned an error (HTTP {exc.code}). Try again later.") from exc
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        reason = str(getattr(exc, "reason", exc))
        if "CERTIFICATE" in reason.upper():
            raise ValueError("The site's security certificate isn't valid, so it wasn't downloaded. Open it in your "
                             "browser and add a saved copy if you trust it.") from exc
        raise ValueError("The site isn't responding (it may be offline). Try again later, or add a copy you saved "
                         "earlier.") from exc
    if len(data) > MAX_TEST_COPY:
        raise ValueError("The test is larger than 15 MB, so it wasn't saved.")
    ext = _sniff_ext(data, ctype)
    if not ext:
        raise ValueError(f"The link returned a file type that can't be kept ({ctype.split(';')[0] or 'unknown'}).")
    title = None
    if ext == "html":
        text = data.decode("utf-8", "replace")
        m = re.search(r"<title[^>]*>(.*?)</title>", text, re.IGNORECASE | re.DOTALL)
        title = unescape(re.sub(r"\s+", " ", m.group(1))).strip()[:200] if m else None
        visible = re.sub(r"\s+", " ", unescape(re.sub(r"(?is)<(script|style|head)\b.*?</\1>|<[^>]+>", " ", text))).strip()
        if len(visible) < 200:
            raise ValueError("The page is built in the browser by JavaScript, so there is nothing to save from here. "
                             "Open it in your browser and save it as a PDF (Ctrl+P), or take a screenshot, and add it here.")
    return data, ext, title


def save_test_copy(conn, url):
    url = str(url or "").strip()
    if not re.match(r"^https?://", url, re.IGNORECASE):
        raise ValueError("Not a link")
    try:
        data, ext, title = download_test(url)
    except ValueError as exc:
        _record_failure(conn, url, str(exc))
        raise
    return _store_copy(conn, url, data, ext, "saved", title)


def upload_test_copy(conn, url, name, data_b64):
    url = str(url or "").strip()
    if not re.match(r"^https?://", url, re.IGNORECASE):
        raise ValueError("Not a link")
    try:
        data = base64.b64decode(str(data_b64 or ""), validate=True)
    except (binascii.Error, ValueError) as exc:
        raise ValueError("The file could not be read") from exc
    if not data:
        raise ValueError("The file is empty")
    if len(data) > MAX_TEST_COPY:
        raise ValueError("Saved copies can be up to 15 MB")
    ext = "pdf" if data.startswith(b"%PDF") else image_kind(data)
    if ext not in ("pdf", "png", "jpg", "gif", "webp"):
        raise ValueError("Add a PDF or an image (PNG, JPEG, GIF or WebP)")
    title = re.sub(r"\s+", " ", Path(str(name or "")).name).strip()[:200] or None
    return _store_copy(conn, url, data, ext, "uploaded", title)


def remove_test_copy(conn, copy_id):
    r = conn.execute("SELECT stored_name FROM test_copies WHERE id = ?", (copy_id,)).fetchone()
    if not r:
        raise LookupError("saved copy not found")
    conn.execute("DELETE FROM test_copies WHERE id = ?", (copy_id,))
    conn.commit()
    if r["stored_name"]:
        (TEST_COPY_DIR() / r["stored_name"]).unlink(missing_ok=True)
    return {"ok": True}


def test_copies_overview(conn):
    """Every test link with its saved copy (if any) and where it is used, for the cards, lists and Settings."""
    links = all_test_links(conn)
    copies = {r["url"]: dict(r) for r in conn.execute("SELECT * FROM test_copies")}
    items = [{"url": u, "host": (urlparse(u).hostname or "").removeprefix("www."), "used_by": used,
              "copy": copies.get(u) if copies.get(u, {}).get("stored_name") else None,
              "last_error": (copies.get(u) or {}).get("last_error"), "last_try_at": (copies.get(u) or {}).get("last_try_at")}
             for u, used in links.items()]
    saved = sum(1 for i in items if i["copy"])
    return {"items": items, "total": len(items), "saved": saved, "missing": len(items) - saved}


def backup_urls(conn, urls):
    """Try to save each link that has no copy. A site that doesn't respond is not asked again in this run."""
    done, failed, dead_hosts = [], [], {}
    for url in urls:
        row = test_copy_row(conn, url)
        if row and row["stored_name"]:
            continue
        host = urlparse(url).hostname or ""
        if host in dead_hosts:
            _record_failure(conn, url, dead_hosts[host])
            failed.append({"url": url, "error": dead_hosts[host]})
            continue
        try:
            save_test_copy(conn, url)
            done.append(url)
        except (ValueError, LookupError) as exc:
            failed.append({"url": url, "error": str(exc)})
            if "isn't responding" in str(exc) or "blocks automatic" in str(exc):
                dead_hosts[host] = str(exc)
    return {"saved": done, "failed": failed}


def backup_missing_tests(conn):
    return backup_urls(conn, list(all_test_links(conn)))


# --------------------------------------------------------------------------- anecdotal experiences
# Personal and community reports about a compound (a forum post, a podcast, a practitioner, your own run), kept in
# their own table so they never blur into the established profile fields.

def check_experience(conn, values):
    if "compound_id" in values and values["compound_id"] is not None and not conn.execute(
            "SELECT 1 FROM compounds WHERE id = ?", (values["compound_id"],)).fetchone():
        raise ValueError("Choose a compound for this experience")
    if values.get("source_type") and values["source_type"] not in EXPERIENCE_SOURCES:
        values["source_type"] = "other"
    if values.get("rating") is not None:
        values["rating"] = min(5, max(1, values["rating"]))
    if values.get("source_url") and not re.match(r"^https?://", values["source_url"], re.IGNORECASE):
        values["source_url"] = "https://" + values["source_url"].strip()


DOSE_RE = re.compile(r"(?<![\w.])(\d+(?:[.,]\d+)?)\s*(mcg|µg|ug|mg|iu|ml|units?)\b", re.IGNORECASE)
FREQ_WORDS = [("twice daily", r"\b(twice|2x|two times) (a |per )?day\b|\bbid\b|\btwice daily\b"),
              ("daily", r"\b(daily|every day|once a day|per day|/day|ed)\b"),
              ("every other day", r"\b(every other day|eod)\b"),
              ("twice weekly", r"\b(twice|2x|two times) (a |per )?week\b|\btwice weekly\b"),
              ("weekly", r"\b(weekly|once a week|per week|/week|ew)\b")]
DURATION_RE = re.compile(r"\b(?:for|over|after|run(?:ning)?|cycle of)\s+(\d+(?:\s*-\s*\d+)?\s*(?:days?|weeks?|months?))\b",
                         re.IGNORECASE)


def guess_protocol(text):
    """The first dose, frequency, duration and route mentioned in free text (a starting point for the form)."""
    out = {}
    m = DOSE_RE.search(text)
    if m:
        out["dose_amount"] = parse_number(m.group(1).replace(",", "."))
        unit = m.group(2).lower()
        out["dose_unit"] = {"µg": "mcg", "ug": "mcg", "unit": "units", "iu": "IU", "ml": "mL"}.get(unit, unit)
    every = re.search(r"\bevery (\d+) days?\b|\be(\d)d\b", text, re.IGNORECASE)
    for label, rx in FREQ_WORDS:
        m = re.search(rx, text, re.IGNORECASE)
        if m and not (every and every.start() < m.start()):
            out["frequency"] = label
            break
    else:
        if every:
            out["frequency"] = f"every {every.group(1) or every.group(2)} days"
    m = DURATION_RE.search(text)
    if m:
        out["duration"] = re.sub(r"\s+", " ", m.group(1))
    for code, rx in ROUTE_WORDS:
        if re.search(rx, text, re.IGNORECASE):
            out["route"] = code
            break
    return out


def experience_from_page(url=None, text=None):
    """Read a page (or pasted text) into a starting point for an experience: source, date, an excerpt and the
    first dose / frequency / duration / route it mentions. The user checks everything before saving."""
    url = (url or "").strip()
    if url:
        blocked = restricted_site(url)
        if blocked:
            raise ValueError(f"{blocked[0]} isn't read automatically: {blocked[1]}. Copy the part you want and use "
                             "Paste text instead.")
        final, html, _ = fetch_page(url)
    else:
        final, html = None, str(text or "")
        if not html.strip():
            raise ValueError("Paste a link or some text first")
    meta = lambda *names: next((m.group(1).strip() for n in names for m in [re.search(
        rf'<meta[^>]+(?:property|name)=["\']{re.escape(n)}["\'][^>]+content=["\']([^"\']+)', html, re.IGNORECASE)] if m), "")
    title = meta("og:title", "twitter:title") or (re.search(r"<title[^>]*>(.*?)</title>", html, re.IGNORECASE | re.DOTALL) or [None, ""])[1]
    site = meta("og:site_name") or (urlparse(final).hostname or "").removeprefix("www.") if final else ""
    author = meta("author", "article:author", "twitter:creator")
    published = parse_date((meta("article:published_time", "og:published_time", "date", "pubdate") or "")[:10]) if html else None
    body = re.sub(r"(?is)<(head|script|style|nav|header|footer|aside|noscript)\b.*?</\1>", " ", html)
    body = re.sub(r"(?i)<br\s*/?>|</(p|div|li|h\d)>", "\n", body)
    body = unescape(re.sub(r"<[^>]+>", " ", body))
    body = "\n".join(t for t in (re.sub(r"[ \t ]+", " ", ln).strip() for ln in body.splitlines()) if t)
    excerpt = body[:1500].rsplit(" ", 1)[0] + "…" if len(body) > 1500 else body
    out = {"source_url": final or None, "source_name": ", ".join(x for x in (author, site) if x) or None,
           "reported_on": published, "notes": ((unescape(title).strip() + "\n\n") if title else "") + excerpt,
           **guess_protocol(body[:20000])}
    host = (urlparse(final).hostname or "") if final else ""
    out["source_type"] = ("forum" if re.search(r"reddit|forum|discord|community|board", host + site, re.I) else
                          "video" if re.search(r"youtube|youtu\.be|tiktok|rumble|vimeo", host, re.I) else
                          "podcast" if re.search(r"podcast|spotify|apple\.com/.*podcast|podbean|libsyn", (final or ""), re.I) else
                          "article" if final else "other")
    return {k: v for k, v in out.items() if v not in (None, "")}


def experience_to_protocol(conn, exp_id):
    """Make a protocol from an experience (Use as protocol): same compound, dose, route and schedule, starting today,
    noted as anecdotal with its source. Returns the protocol id."""
    e = conn.execute("SELECT e.*, c.name AS compound FROM experiences e JOIN compounds c ON c.id = e.compound_id "
                     "WHERE e.id = ?", (exp_id,)).fetchone()
    if not e:
        raise LookupError("experience not found")
    freq = (e["frequency"] or "").lower()
    sched = {"frequency": "daily", "interval_days": 1, "times_per_day": 1}
    if re.search(r"twice (a |per )?day|twice daily|2x daily|bid", freq):
        sched["times_per_day"] = 2
    elif m := re.search(r"every (\d+) days?", freq):
        sched.update(frequency="every_n_days", interval_days=int(m.group(1)))
    elif re.search(r"every other day|eod", freq):
        sched.update(frequency="every_n_days", interval_days=2)
    elif re.search(r"twice (a |per )?week|twice weekly", freq):
        sched.update(frequency="weekly_days", days_of_week="0,3")  # Mon and Thu
    elif re.search(r"week", freq):
        sched.update(frequency="every_n_days", interval_days=7)
    source = " · ".join(x for x in (e["source_name"], e["source_url"]) if x) or (e["source_type"] or "anecdotal report")
    notes = (f"Anecdotal protocol, from {source}" + (f" ({e['reported_on']})" if e["reported_on"] else "") + "."
             + (f" Schedule as reported: {e['frequency']}." if e["frequency"] else "")
             + (f" Duration as reported: {e['duration']}." if e["duration"] else ""))
    unit = {"IU": "iu", "mL": "ml"}.get(e["dose_unit"] or "", (e["dose_unit"] or "mg").lower())
    vals = {"compound": e["compound"], "dose_amount": e["dose_amount"], "dose_unit": unit, "route": e["route"],
            "start_date": date.today().isoformat(), "active": 1, "notes": notes, **sched}
    cols = [k for k, v in vals.items() if v is not None]
    pid = conn.execute(f"INSERT INTO protocols ({', '.join(cols)}) VALUES ({', '.join('?' * len(cols))})",
                       [vals[k] for k in cols]).lastrowid
    conn.execute("UPDATE experiences SET protocol_id = ? WHERE id = ?", (pid, exp_id))
    conn.commit()
    return pid


# --------------------------------------------------------------------------- starter compounds
# library/seed.json ships with the app: established compounds, each with a stable seed_id. Every database takes them
# in (adopting a compound it already has under the same name or alias, filling only its empty fields). seed_state
# keeps the starter values as last applied, so when the file changes (an app update), each field is merged three
# ways: a field the user never changed follows the file; a field the user edited is kept and reported. A starter
# compound the user deleted stays deleted until restored in Settings.

SEED_FIELDS = [c for c in LIBRARY_COLUMNS if c not in ("notes", "needs_review", "benefits_side_effects")]
SEED_ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]{0,60}$")


def seed_values(rec):
    """A starter record -> {column: value} in database form (as the compound form would store it)."""
    parsed = library_row({**rec, "id": 1})
    if not parsed:
        return {}
    return {c: v for c, v in parsed[1].items() if c in SEED_FIELDS and v not in (None, "")}


def read_seed(path):
    """(records, content hash) from the starter file. Raises ValueError when it can't be used."""
    try:
        text = path.read_text(encoding="utf-8")
    except (OSError, UnicodeDecodeError) as exc:
        raise ValueError(f"{path} could not be read ({exc})") from exc
    records, seen = [], set()
    for rec in parse_library(text, str(path)):
        sid = str(rec.get("seed_id") or "")
        if not SEED_ID_RE.match(sid) or sid in seen or not str(rec.get("name") or "").strip():
            raise ValueError(f"{path}: every compound needs a unique seed_id (lowercase letters, digits, -) and a name "
                             f"(problem at {sid or rec.get('name') or 'an entry'})")
        seen.add(sid)
        records.append(rec)
    return records, hashlib.sha256(text.encode("utf-8")).hexdigest()


def _blank(v):
    return None if v == "" else v


def apply_seed(conn, records):
    """Bring the database's starter compounds in line with the records. Returns a report of what changed."""
    report = {"added": [], "linked": [], "updated": [], "kept": []}
    state = {r["seed_id"]: dict(r) for r in conn.execute("SELECT * FROM seed_state")}
    rows = {r["id"]: dict(r) for r in conn.execute("SELECT * FROM compounds")}
    linked = {s["compound_id"] for s in state.values() if s["compound_id"]}
    now = datetime.now().isoformat(timespec="seconds")

    def keys_of(name, aliases):
        return {k for k in (norm_key(x) for x in [name, *split_aliases(aliases)]) if k}

    def set_fields(cid, change):
        conn.execute(f"UPDATE compounds SET {', '.join(f'{c} = ?' for c in change)} WHERE id = ?", [*change.values(), cid])
        rows[cid].update(change)

    for rec in records:
        sid, vals = rec["seed_id"], seed_values(rec)
        if not vals.get("name"):
            continue
        st = state.get(sid)
        if st and (st["compound_id"] is None or st["compound_id"] not in rows):
            continue  # deleted by the user: stays deleted
        if st:
            cid, row, base = st["compound_id"], rows[st["compound_id"]], json.loads(st["snapshot"])
            change, kept = {}, []
            for f in sorted(set(vals) | set(base)):
                new, old, cur = vals.get(f), base.get(f), _blank(row.get(f))
                if new == old or cur == new:
                    continue
                taken = f == "name" and any(r["name"].casefold() == new.casefold() and i != cid for i, r in rows.items())
                if cur == old and not taken:
                    change[f] = new
                else:
                    kept.append(f)
            if change:
                set_fields(cid, change)
                report["updated"].append({"name": row["name"], "fields": sorted(change)})
            if kept:
                report["kept"].append({"name": row["name"], "fields": kept})
            if vals != base:
                conn.execute("UPDATE seed_state SET snapshot = ?, applied_at = ? WHERE seed_id = ?",
                             (json.dumps(vals, ensure_ascii=False, sort_keys=True), now, sid))
            continue
        want = keys_of(vals["name"], vals.get("aliases"))
        cid = next((i for i, r in rows.items() if i not in linked and keys_of(r["name"], r["aliases"]) & want), None)
        if cid:  # the user already has it: link it and fill only its empty fields
            fill = {f: v for f, v in vals.items() if f != "name" and _blank(rows[cid].get(f)) is None}
            if fill:
                set_fields(cid, fill)
            report["linked"].append({"name": rows[cid]["name"], "fields": sorted(fill)})
        else:
            cols = list(vals)
            cid = conn.execute(f"INSERT INTO compounds ({', '.join(cols)}) VALUES ({', '.join('?' * len(cols))})",
                               list(vals.values())).lastrowid
            rows[cid] = dict(conn.execute("SELECT * FROM compounds WHERE id = ?", (cid,)).fetchone())
            report["added"].append(vals["name"])
        linked.add(cid)
        conn.execute("INSERT INTO seed_state(seed_id, compound_id, snapshot, applied_at) VALUES (?, ?, ?, ?)",
                     (sid, cid, json.dumps(vals, ensure_ascii=False, sort_keys=True), now))
    return report


class Seeds:
    """Applies library/seed.json to each database when it is opened and whenever the file changes on disk."""

    def __init__(self, path):
        self.path = Path(path)
        self.lock = threading.RLock()
        self.mtime = None  # file time when last applied in this process
        self.error = None

    def _stat(self):
        try:
            return self.path.stat().st_mtime_ns
        except OSError:
            return None

    def sync(self, conn, reopen=False, force=False):
        """Apply the file if it changed since this database last took it in. reopen: a database was just opened
        (check its record even if the file time is unchanged). force: apply even if unchanged (after a restore).
        Commits when anything was applied."""
        with self.lock:
            mtime = self._stat()
            if mtime is None or (mtime == self.mtime and not (reopen or force)):
                return
            try:
                records, digest = read_seed(self.path)
            except ValueError as exc:
                self.error, self.mtime = f"Starter compounds not loaded: {exc}", mtime
                print(self.error, file=sys.stderr)
                return
            self.error, self.mtime = None, mtime
            if not force and get_setting(conn, "seed_hash") == digest:
                return
            report = apply_seed(conn, records)
            set_setting(conn, "seed_hash", digest)
            if any(report.values()):
                set_setting(conn, "seed_report", {"at": datetime.now().isoformat(timespec="seconds"), **report})
            conn.commit()

    def status(self, conn):
        try:
            records, _ = read_seed(self.path)
        except ValueError as exc:
            records, self.error = [], str(exc)
        names = {r["seed_id"]: r["name"] for r in records}
        hidden = [{"seed_id": r[0], "name": names.get(r[0]) or json.loads(r[1]).get("name", r[0])}
                  for r in conn.execute("SELECT seed_id, snapshot FROM seed_state WHERE compound_id IS NULL ORDER BY seed_id")
                  if r[0] in names]
        return {"file": str(self.path), "count": len(records), "error": self.error, "hidden": hidden,
                "report": get_setting(conn, "seed_report")}

    def restore(self, conn, seed_id):
        """Bring back a deleted starter compound (or all of them when seed_id is empty)."""
        if seed_id:
            conn.execute("DELETE FROM seed_state WHERE seed_id = ? AND compound_id IS NULL", (str(seed_id),))
        else:
            conn.execute("DELETE FROM seed_state WHERE compound_id IS NULL")
        conn.commit()
        self.sync(conn, force=True)
        return self.status(conn)


# --------------------------------------------------------------------------- demo mode
# python app.py --demo: for showing the app to someone. A new temporary database is filled with random orders,
# inventory, protocols, doses, metrics and suppliers; compounds are the starter ones (library/seed.json).

# made-up names, clearly not real vendors (demo mode is used for screenshots)
DEMO_SOURCES = [("Example Peptides", "🧪"), ("Sample Bio", "🐟"), ("Demo Research Labs", "⛰️"),
                ("Placeholder Compounds", "⚓"), ("Fictional Peptide Co.", "🌲"), ("Mock Labs", "💡")]
# preferred demo compounds: name -> (vial strengths in mg, dose, dose unit, frequency, interval days)
DEMO_REGIMENS = {
    "Semaglutide": ([5, 10], 0.5, "mg", "weekly", 7), "Tirzepatide": ([10, 15, 30], 5, "mg", "weekly", 7),
    "Retatrutide": ([10, 20], 2, "mg", "weekly", 7), "BPC 157": ([5, 10], 250, "mcg", "daily", 1),
    "TB4": ([5, 10], 2, "mg", "every_n_days", 3), "GHK Cu": ([50, 100], 1, "mg", "daily", 1),
    "KPV": ([10], 500, "mcg", "daily", 1), "Selank": ([5, 10], 300, "mcg", "daily", 1),
    "MOTS C": ([10, 40], 5, "mg", "every_n_days", 3), "Tesamorelin": ([5, 10], 1, "mg", "daily", 1),
    "SS31": ([10, 50], 5, "mg", "every_n_days", 2), "Cortagen": ([20], 2, "mg", "daily", 1),
    "Thymosin Alpha-1": ([5, 10], 1.6, "mg", "every_n_days", 3),
}
DEMO_SITES = ["Abdomen upper R", "Abdomen upper L", "Abdomen lower R", "Abdomen lower L", "Thigh R", "Thigh L",
              "Deltoid R", "Deltoid L", "Glute R", "Glute L"]


def generate_demo_data(conn, rng=None):
    """Fill an empty database with random sample records that look like real use."""
    rng = rng or random.Random()
    today = date.today()
    names = {r["name"].casefold(): r["name"] for r in conn.execute("SELECT name FROM compounds")}
    picks = [names[n.casefold()] for n in DEMO_REGIMENS if n.casefold() in names]
    if len(picks) < 4:  # an unusual library: fall back to any reviewed compounds
        picks += [r[0] for r in conn.execute("SELECT name FROM compounds WHERE needs_review = 0 ORDER BY random() LIMIT 6")]
    picks = list(dict.fromkeys(picks))
    rng.shuffle(picks)
    picks = picks[:8]
    regimen = {n: DEMO_REGIMENS.get(n, ([5, 10], 1, "mg", "daily", 1)) for n in picks}

    sources = rng.sample(DEMO_SOURCES, 4)
    for name, icon in sources:
        conn.execute("INSERT INTO sources(name, icon, description, link) VALUES (?, ?, ?, ?)",
                     (name, icon, "Sample supplier (demo data)", "https://example.com/" + name.split()[0].lower()))

    latest = {}  # compound -> its most recent received order
    for _ in range(rng.randint(22, 30)):
        name = rng.choice(picks)
        strength = rng.choice(regimen[name][0])
        ordered = today - timedelta(days=rng.randint(3, 360))
        kit = rng.random() < 0.35
        qty = rng.randint(1, 3)
        price = round(qty * rng.uniform(25, 70) * (strength / 10) ** 0.5 * (7 if kit else 1), 2)
        received = (today - ordered).days > 12 or rng.random() < 0.3
        dose_text = f"{strength:g}mg"
        amount, unit = parse_dose(dose_text)
        cur = conn.execute(
            "INSERT INTO orders(order_date, product, source, dose_text, dose_amount, dose_unit, pack_size, quantity, "
            "price, tracking, coa_recorded, received, inventoried, notes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (ordered.isoformat(), name, rng.choice(sources)[0], dose_text, amount, unit, "kit of 10" if kit else "vial",
             qty, price, f"DEMO{rng.randint(10**9, 10**10 - 1)}", int(rng.random() < 0.6), int(received),
             int(received), "Sample order (demo data)"))
        if received and (name not in latest or latest[name]["date"] < ordered):
            latest[name] = {"id": cur.lastrowid, "date": ordered, "strength": strength, "qty": qty, "kit": kit}

    inv_ids = {}
    for name, o in latest.items():
        vials = o["qty"] * (10 if o["kit"] else 1)
        used = rng.randint(0, max(0, vials - 1))
        cur = conn.execute(
            "INSERT INTO inventory(item, strength, unit, per_pack, packs, used, on_hand_amount, on_hand_count, source, "
            "dop_exp, notes, order_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
            (name, o["strength"], "mg", 10 if o["kit"] else 1, o["qty"], used, o["strength"] * (vials - used),
             vials - used, conn.execute("SELECT source FROM orders WHERE id = ?", (o["id"],)).fetchone()[0],
             (o["date"] + timedelta(days=730)).isoformat(), "Sample inventory (demo data)", o["id"]))
        inv_ids[name] = cur.lastrowid

    on_protocol = [n for n in picks if n in inv_ids][:3] or picks[:2]
    for i, name in enumerate(on_protocol + [n for n in picks if n not in on_protocol][:1]):
        _, dose, unit, freq, every = regimen[name]
        active = i < len(on_protocol)
        start = today - timedelta(days=rng.randint(45, 100) if active else rng.randint(160, 220))
        end = None if active else start + timedelta(days=rng.randint(42, 70))
        kind = {"weekly": "weekly_days"}.get(freq, freq)
        cur = conn.execute(
            "INSERT INTO protocols(compound, inventory_id, dose_amount, dose_unit, frequency, interval_days, days_of_week, "
            "times_per_day, time_of_day, start_date, end_date, active, notes, route) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'subq')",
            (name, inv_ids.get(name), dose, unit, kind, every if kind == "every_n_days" else 1,
             str(start.weekday()) if kind == "weekly_days" else None, 1, "08:00", start.isoformat(),
             end.isoformat() if end else None, int(active), "Sample protocol (demo data)"))
        pid, day = cur.lastrowid, start
        stop = end or today - timedelta(days=1)
        while day <= stop:
            if rng.random() > 0.07:  # the odd missed dose
                at = datetime.combine(day, datetime.min.time()) + timedelta(hours=7, minutes=rng.randint(30, 150))
                conn.execute("INSERT INTO doses(taken_at, compound, amount, unit, route, site, protocol_id, inventory_id) "
                             "VALUES (?,?,?,?,'subq',?,?,?)", (at.isoformat(timespec="minutes"), name, dose, unit,
                                                               rng.choice(DEMO_SITES), pid, inv_ids.get(name)))
            day += timedelta(days=every)

    weight = rng.uniform(185, 225)
    for d in range(120, -1, -1):
        day = (today - timedelta(days=d)).isoformat()
        weight -= rng.uniform(-0.15, 0.3)
        if d % 4 == 0:
            conn.execute("INSERT INTO metrics(recorded_on, kind, value, unit) VALUES (?, 'weight', ?, 'lb')",
                         (day, round(weight + rng.uniform(-1, 1), 1)))
        if d % 7 == 2:
            conn.execute("INSERT INTO metrics(recorded_on, kind, value, unit) VALUES (?, 'resting_hr', ?, 'bpm')",
                         (day, rng.randint(56, 70)))
            conn.execute("INSERT INTO metrics(recorded_on, kind, value, unit) VALUES (?, 'sleep_hours', ?, 'h')",
                         (day, round(rng.uniform(6, 8.5), 1)))
    conn.commit()


def start_demo():
    """Switch this process to demo mode: temporary database, attachments and images folders."""
    global DEMO, ATTACH_DIR, IMAGE_DIR
    DEMO = True
    for old in Path(tempfile.gettempdir()).glob("PeptideTrackerDemo-*"):  # left by a demo that was killed
        try:
            if time.time() - old.stat().st_mtime > 86400:
                shutil.rmtree(old, ignore_errors=True)
        except OSError:
            pass
    folder = Path(tempfile.mkdtemp(prefix="PeptideTrackerDemo-"))
    atexit.register(shutil.rmtree, folder, True)
    ATTACH_DIR = folder / "attachments"
    IMAGE_DIR = folder / "images"
    STORE.open(str(folder / "demo.sqlite"), create=True, remember=False)
    with STORE.connect() as conn:
        generate_demo_data(conn)


# --------------------------------------------------------------------------- versions & backups

def ro_uri(path):
    """Read-only SQLite URI for a file path (spaces and # in folder names are encoded)."""
    return "file:" + quote(Path(path).as_posix(), safe="/:") + "?mode=ro"


def backup_dir(db_path):
    return Path(db_path).parent / "backups"


def backup_database(db_path, label):
    """Copy the database with SQLite's online backup (consistent even with a -wal file) into the backups
    folder next to it. Returns the new file's path."""
    src_path = Path(db_path)
    folder = backup_dir(src_path)
    folder.mkdir(exist_ok=True)
    stamp = datetime.now().strftime("%Y-%m-%d_%H%M%S")
    dest = folder / f"{src_path.stem}_{stamp}_{re.sub(r'[^A-Za-z0-9.-]+', '-', label).strip('-')}.sqlite"
    src = sqlite3.connect(ro_uri(src_path), uri=True, timeout=10)
    try:
        dst = sqlite3.connect(str(dest))
        try:
            src.backup(dst)
        finally:
            dst.close()
    finally:
        src.close()
    return dest


def prune_auto_backups(db_path):
    autos = sorted(backup_dir(db_path).glob(f"{Path(db_path).stem}_*_auto-*.sqlite"),
                   key=lambda f: f.stat().st_mtime, reverse=True)
    for old in autos[AUTO_BACKUPS_KEPT:]:
        try:
            old.unlink()
        except OSError:
            pass


def list_backups(db_path):
    folder = backup_dir(db_path)
    if not folder.is_dir():
        return []
    files = sorted(folder.glob(f"{Path(db_path).stem}_*.sqlite"), key=lambda f: f.stat().st_mtime, reverse=True)
    return [{"name": f.name, "size": f.stat().st_size, "automatic": "_auto-" in f.name,
             "created": datetime.fromtimestamp(f.stat().st_mtime).isoformat(timespec="seconds")} for f in files[:30]]


def check_version_and_backup(path):
    """Before an existing database is opened: if it was last used by a different app version, or its schema
    is older than this version needs, back it up and return the notice to show. Raises if the backup fails,
    so no upgrade runs without one."""
    try:
        conn = sqlite3.connect(ro_uri(path), uri=True, timeout=10)
        try:
            schema = conn.execute("PRAGMA user_version").fetchone()[0]
            tables = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
            row = conn.execute("SELECT value FROM settings WHERE key = 'app_version'").fetchone() \
                if "settings" in tables else None
        finally:
            conn.close()
    except sqlite3.DatabaseError as exc:
        raise ValueError(f"Not a usable SQLite database: {exc}") from exc
    if not tables:
        return None  # an empty file: nothing to back up
    last = json.loads(row[0]) if row else None
    if last == APP_VERSION and schema >= SCHEMA_VERSION:
        return None
    label = f"auto-v{last or 'unknown'}-to-v{APP_VERSION}"
    try:
        dest = backup_database(path, label)
    except (sqlite3.Error, OSError) as exc:
        raise ValueError(f"A new version was detected but the database could not be backed up ({exc}). "
                         "Nothing was changed. Free up space or check the folder, then try again.") from exc
    prune_auto_backups(path)
    print(f"New version detected ({last or 'earlier version'} -> {APP_VERSION}). Database backed up to {dest}")
    return {"from": last, "to": APP_VERSION, "schema_from": schema, "schema_to": SCHEMA_VERSION,
            "backup": str(dest), "at": datetime.now().isoformat(timespec="seconds"),
            "downgrade": bool(last) and version_tuple(last) > version_tuple(APP_VERSION),
            "changes": changes_since(last)}


# --------------------------------------------------------------------------- CSV import

ORDER_COLUMNS = {
    "date": "order_date", "product": "product", "source": "source",
    "group buy source": "group_buy_source", "dose": "dose_text", "vial/box": "pack_size",
    "quantity": "quantity", "price": "price", "gb": "gb_link", "gb name": "gb_name",
    "order link": "order_link", "test": "test1", "second test": "test2", "third test": "test3",
    "notes": "notes", "transaction id": "transaction_id", "tracking": "tracking",
    "coa recorded": "coa_recorded", "received": "received", "inventoried": "inventoried",
    "order number": "order_number", "order #": "order_number", "order no": "order_number",
}
INVENTORY_COLUMNS = {
    "item": "item", "vial/box dose": "strength", "units": "unit",
    "quantity in kit/ strip/ bottle": "per_pack", "quantity": "packs", "used": "used",
    "on hand dose": "on_hand_amount", "on hand kit/ strip/ bottle": "on_hand_count",
    "source buy": "source", "manufacturer": "manufacturer", "test": "test1", "test 2": "test2",
    "dop/exp": "dop_exp", "notes": "notes",
}
FLAG_COLUMNS = {"coa_recorded", "received", "inventoried"}


SOURCE_COLUMNS = {
    "name": "name", "source": "name", "vendor": "name", "source name": "name", "maker": "name",
    "icon": "icon", "emoji": "icon", "logo": "icon", "image": "icon",
    "description": "description", "desc": "description", "about": "description", "type": "description",
    "link": "link", "url": "link", "website": "link", "site": "link", "contact": "link",
    "notes": "notes", "note": "notes", "comments": "notes",
}


def import_sources(conn, text):
    """Add sources from a sheet. New names are inserted; for names already present, only empty
    fields are filled in, so edits made in the app are never overwritten."""
    rows = list(csv.reader(io.StringIO(text.lstrip("\ufeff"), newline="")))
    if not rows:
        return {"imported": 0, "updated": 0, "skipped_duplicates": 0, "skipped_empty": 0,
                "skipped_no_name_lines": [], "warnings": []}
    header = [SOURCE_COLUMNS.get(h.strip().lower()) for h in rows[0]]
    if "name" not in header:
        raise ValueError(f"No Name column found. Header: {rows[0][:8]}. "
                         "Use a column called Name (or Source / Vendor).")
    added = updated = unchanged = empty = 0
    no_name, warnings = [], []
    for line_no, cells in enumerate(rows[1:], start=2):
        if not any(c.strip() for c in cells):
            empty += 1
            continue
        rec = {}
        for col, raw in zip(header, cells):
            if col and raw.strip() and col not in rec:
                rec[col] = raw.strip()
        if not rec.get("name"):
            no_name.append(line_no)
            continue
        if "icon" in rec:
            try:
                check_source({"icon": rec["icon"]})
            except ValueError as exc:
                warnings.append(f"line {line_no}: icon left empty ({exc})")
                del rec["icon"]
        row = conn.execute("SELECT * FROM sources WHERE name = ? COLLATE NOCASE", (rec["name"],)).fetchone()
        if not row:
            cols = list(rec)
            conn.execute(f"INSERT INTO sources ({', '.join(cols)}) VALUES ({', '.join('?' * len(cols))})",
                         [rec[c] for c in cols])
            added += 1
            continue
        fill = {k: v for k, v in rec.items() if k != "name" and not row[k]}
        if fill:
            conn.execute(f"UPDATE sources SET {', '.join(f'{k} = ?' for k in fill)} WHERE id = ?",
                         [*fill.values(), row["id"]])
            updated += 1
        else:
            unchanged += 1
    conn.commit()
    return {"imported": added, "updated": updated, "skipped_duplicates": unchanged, "skipped_empty": empty,
            "skipped_no_name_lines": no_name, "warnings": warnings}


def import_csv(conn, kind, text):
    """Import one spreadsheet export. Unknown or unparseable cells are kept in the row's `extra` JSON.
    Re-importing the same file skips rows already imported (matched by a hash of the row)."""
    if kind == "sources":
        return import_sources(conn, text)
    if kind not in ("orders", "inventory"):
        raise ValueError("kind must be 'orders', 'inventory' or 'sources'")
    mapping = ORDER_COLUMNS if kind == "orders" else INVENTORY_COLUMNS
    types = TABLES[kind]
    rows = list(csv.reader(io.StringIO(text.lstrip("\ufeff"), newline="")))
    if not rows:
        return {"imported": 0, "skipped_duplicates": 0, "skipped_empty": 0}
    header = [h.strip() for h in rows[0]]
    known = {h.lower() for h in mapping}
    if not any(h.lower() in known for h in header):
        raise ValueError(f"None of the expected {kind} columns were found. Header: {header[:8]}")
    imported = dup = empty = 0
    seen = {}  # identical lines in one file are separate records (e.g. two kits); number them
    no_name, products = [], []
    for line_no, cells in enumerate(rows[1:], start=2):
        if not any(c.strip() for c in cells):
            empty += 1
            continue
        record, extra = {}, {}
        for i, raw in enumerate(cells):
            raw = raw.strip()
            if not raw:
                continue
            name = header[i] if i < len(header) and header[i] else f"column {i + 1}"
            col = mapping.get(name.lower())
            if col is None:
                extra[name] = raw
            elif col in FLAG_COLUMNS:
                record[col] = is_yes(raw)
                if not record[col]:
                    extra[name] = raw  # keep markers such as 🚫 / 🚬
            else:
                value = coerce(types[col], raw)
                if value is None:
                    extra[name] = raw  # e.g. price "unk", quantity "two boxes", odd dates
                else:
                    record[col] = value
        if not record.get("product" if kind == "orders" else "item"):
            no_name.append(line_no)  # notes / scratch rows, not records
            continue
        if kind == "orders":
            record["dose_amount"], record["dose_unit"] = parse_dose(record.get("dose_text"))
        content = json.dumps([kind, [c.strip() for c in cells]], ensure_ascii=False)
        seen[content] = seen.get(content, 0) + 1
        digest = hashlib.sha256(f"{content}#{seen[content]}".encode()).hexdigest()
        record["import_hash"] = digest
        record["extra"] = json.dumps({"source_line": line_no, **extra}, ensure_ascii=False)
        cols = list(record)
        cur = conn.execute(
            f"INSERT OR IGNORE INTO {kind} ({', '.join(cols)}) VALUES ({', '.join('?' * len(cols))})",
            [record[c] for c in cols])
        if cur.rowcount:
            imported += 1
            if kind == "orders":
                products.append(record["product"])
        else:
            dup += 1
    new_compounds = []
    if kind == "orders":
        add_sources_from_orders(conn)
        new_compounds = ensure_compounds(conn, products)
        assign_order_numbers(conn)
    sync_order_flags(conn)  # the spreadsheet's COA / Inventoried columns give way to what the data shows
    conn.commit()
    return {"imported": imported, "skipped_duplicates": dup, "skipped_empty": empty,
            "skipped_no_name_lines": no_name, "new_compounds": new_compounds}


# --------------------------------------------------------------------------- domain logic

def add_sources_from_orders(conn):
    """Make sure every source / group-buy maker named on an order exists in the Sources table."""
    conn.execute(
        "INSERT OR IGNORE INTO sources(name) SELECT DISTINCT TRIM(n) FROM ("
        "SELECT source AS n FROM orders UNION SELECT group_buy_source FROM orders) "
        "WHERE n IS NOT NULL AND TRIM(n) <> ''")


ICON_DATA_RE = re.compile(r"^data:image/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$")


def check_source(values):
    icon = values.get("icon")
    if icon and icon.startswith("data:"):
        if not ICON_DATA_RE.match(icon) or len(icon) > 300_000:
            raise ValueError("Icon image must be a PNG, JPEG, GIF or WebP under about 200 KB")
    elif icon and "://" in icon and not icon.lower().startswith("https://"):
        raise ValueError("Icon link must start with https://")
    elif icon and "://" not in icon and len(icon) > 16:
        raise ValueError("Icon text should be an emoji or a few characters; use an image or https:// link otherwise")


def rename_source(conn, old, new):
    """Keep orders, inventory and future buys pointing at a source after it is renamed."""
    if not old or not new or old == new:
        return
    for table, col in (("orders", "source"), ("orders", "group_buy_source"),
                       ("inventory", "source"), ("inventory", "manufacturer"), ("future_buys", "source")):
        conn.execute(f"UPDATE {table} SET {col} = ? WHERE {col} = ? COLLATE NOCASE", (new, old))


def check_future_buy(values, items=None):
    """Tidy a future buy: a name (made from its items when left blank), a known status (open when not given or
    unknown), and a web link."""
    if "item" in values and not values["item"] and items:
        names = [i["item"] for i in items]
        values["item"] = ", ".join(names[:2]) + (f" +{len(names) - 2}" if len(names) > 2 else "")
    if "item" in values and not values["item"]:
        raise ValueError("Give the deal a name, or add an item")
    if "status" in values:
        values["status"] = (values["status"] or "open").lower()
        if values["status"] not in BUY_STATUSES:
            values["status"] = "open"
    link = values.get("link")
    if link:
        if "://" not in link:
            link = "https://" + link
        if not re.match(r"https?://\S+$", link, re.IGNORECASE):
            raise ValueError("The link should be a web address (https://...)")
        values["link"] = link


BUY_REMIND_DAYS = 7  # reminders start this many days before a deal ends and repeat daily until its last day


def buy_reminders(conn, today=None):
    """Open deals ending within BUY_REMIND_DAYS (today included), soonest first: one entry per deal, with the items
    still wanted and whether today's desktop reminder was already shown (notified_today)."""
    today = today or date.today()
    items = buy_items_by_buy(conn)
    out = []
    for r in conn.execute("SELECT id, item, source, link, expires_on, notified_on FROM future_buys WHERE status = 'open' "
                          "AND expires_on BETWEEN ? AND ? ORDER BY expires_on, id",
                          (today.isoformat(), (today + timedelta(days=BUY_REMIND_DAYS)).isoformat())):
        d = dict(r)
        d["days_left"] = (date.fromisoformat(r["expires_on"]) - today).days
        d["items"] = [i["item"] for i in items.get(r["id"], []) if i["mark"] == "interested"]
        d["notified_today"] = r["notified_on"] == today.isoformat()
        out.append(d)
    return out


def mark_buys_notified(conn, ids, today=None):
    ids = [int(i) for i in ids or [] if str(i).isdigit()]
    if ids:
        conn.execute(f"UPDATE future_buys SET notified_on = ? WHERE id IN ({', '.join('?' * len(ids))})",
                     ((today or date.today()).isoformat(), *ids))
        conn.commit()
    return {"marked": len(ids)}


def orders_from_buy(conn, buy_id, item_ids, order_date=None):
    """Make one order per chosen item of a future buy: product, dose, pack, quantity and price from the item, source
    and link from the deal. The items are marked bought; the deal becomes 'bought' when none is left 'interested'."""
    b = conn.execute("SELECT * FROM future_buys WHERE id = ?", (buy_id,)).fetchone()
    if not b:
        raise LookupError("future buy not found")
    wanted = {int(i) for i in item_ids or [] if str(i).isdigit()}
    lines = [i for i in buy_items_by_buy(conn).get(buy_id, []) if i["id"] in wanted]
    if not lines:
        raise ValueError("Tick at least one item to order")
    order_date = parse_date(order_date) or date.today().isoformat()
    per_box = bool(get_setting(conn, "price_is_per_unit", False))
    made = []
    for i in lines:
        qty = i["quantity"] or 1
        price = None if i["price"] is None else (i["price"] if per_box else round(i["price"] * qty, 2))
        values = {"order_date": order_date, "product": i["item"], "dose_text": i["dose_text"],
                  "dose_amount": i["dose_amount"], "dose_unit": i["dose_unit"], "pack_size": i["pack_size"],
                  "quantity": qty, "price": price, "source": b["source"], "order_link": b["link"],
                  "notes": f"From future buy: {b['item']}"}
        check_order_number(conn, values, None)
        keys = list(values)
        cur = conn.execute(f"INSERT INTO orders ({', '.join(keys)}) VALUES ({', '.join('?' * len(keys))})",
                           [values[k] for k in keys])
        conn.execute("UPDATE future_buy_items SET mark = 'bought' WHERE id = ?", (i["id"],))
        made.append({"id": cur.lastrowid, "order_number": values["order_number"], "product": i["item"]})
    if not conn.execute("SELECT 1 FROM future_buy_items WHERE buy_id = ? AND mark = 'interested'", (buy_id,)).fetchone():
        conn.execute("UPDATE future_buys SET status = 'bought' WHERE id = ?", (buy_id,))
    created = ensure_compounds(conn, [m["product"] for m in made])
    sync_order_flags(conn)
    conn.commit()
    status = conn.execute("SELECT status FROM future_buys WHERE id = ?", (buy_id,)).fetchone()[0]
    return {"orders": made, "new_compounds": created, "status": status}


def check_dose(conn, values, row_id=None):
    """A dose's feel is 1-5. A new dose without a route takes its protocol's, else its compound's (an injection site
    alone means SubQ)."""
    if values.get("feel") is not None:
        values["feel"] = min(5, max(1, values["feel"]))
    if row_id or values.get("route"):
        return
    route = None
    if values.get("protocol_id"):
        r = conn.execute("SELECT route FROM protocols WHERE id = ?", (values["protocol_id"],)).fetchone()
        route = r["route"] if r else None
    if not route and values.get("compound"):
        cid = match_compound(compound_index(conn), values["compound"])
        r = conn.execute("SELECT route FROM compounds WHERE id = ?", (cid,)).fetchone() if cid else None
        route = r["route"] if r else None
    if not route and values.get("site"):
        route = "subq"
    if route:
        values["route"] = route


def check_journal_note(values):
    if "kind" in values:
        values["kind"] = values["kind"] if values["kind"] in NOTE_KINDS else "note"
    if values.get("rating") is not None:
        values["rating"] = min(5, max(1, values["rating"]))


def fill_dose_routes(conn):
    """Schema 34: doses recorded before routes existed get one: their protocol's, else their compound's, else SubQ when
    they have an injection site."""
    conn.execute("UPDATE doses SET route = (SELECT p.route FROM protocols p WHERE p.id = doses.protocol_id) "
                 "WHERE route IS NULL AND protocol_id IS NOT NULL")
    index = compound_index(conn)
    routes = {r["id"]: r["route"] for r in conn.execute("SELECT id, route FROM compounds WHERE route IS NOT NULL")}
    for d in conn.execute("SELECT id, compound, site FROM doses WHERE route IS NULL").fetchall():
        route = routes.get(match_compound(index, d["compound"])) or ("subq" if d["site"] else None)
        if route:
            conn.execute("UPDATE doses SET route = ? WHERE id = ?", (route, d["id"]))


def clean_buy_items(value):
    """A future buy's item lines from the form -> checked dicts; lines without an item name are dropped."""
    if not isinstance(value, list):
        raise ValueError("Items should be a list")
    out = []
    for raw in value[:MAX_BUY_ITEMS]:
        if not isinstance(raw, dict):
            continue
        item = _short(raw.get("item"), 200)
        if not item:
            continue
        dose_text = _short(raw.get("dose_text"), 60) or None
        amount, unit = parse_dose(dose_text)
        mark = str(raw.get("mark") or "interested").lower()
        out.append({"item": item, "dose_text": dose_text, "dose_amount": amount, "dose_unit": unit,
                    "pack_size": _short(raw.get("pack_size"), 30) or None,
                    "quantity": coerce("real", raw.get("quantity")), "price": coerce("real", raw.get("price")),
                    "mark": mark if mark in BUY_ITEM_MARKS else "interested"})
    return out


def save_buy_items(conn, buy_id, items):
    conn.execute("DELETE FROM future_buy_items WHERE buy_id = ?", (buy_id,))
    for pos, i in enumerate(items):
        conn.execute("INSERT INTO future_buy_items (buy_id, position, item, dose_text, dose_amount, dose_unit, pack_size, "
                     "quantity, price, mark) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                     (buy_id, pos, i["item"], i["dose_text"], i["dose_amount"], i["dose_unit"], i["pack_size"],
                      i["quantity"], i["price"], i["mark"]))


def buy_items_by_buy(conn):
    """future buy id -> its item lines, in order, each with the compound it names (compound_id)."""
    index = compound_index(conn)
    out = {}
    for r in conn.execute("SELECT * FROM future_buy_items ORDER BY buy_id, position, id"):
        d = dict(r)
        d["compound_id"] = match_compound(index, d["item"])
        out.setdefault(d["buy_id"], []).append(d)
    return out


def move_buy_prices(conn):
    """Schema 32: a schema 31 future buy had one item and price. Make them its first item line."""
    rows = conn.execute("SELECT id, item, price FROM future_buys WHERE id NOT IN (SELECT buy_id FROM future_buy_items) "
                        "AND item IS NOT NULL").fetchall()
    for r in rows:
        save_buy_items(conn, r["id"], [{"item": r["item"], "dose_text": None, "dose_amount": None, "dose_unit": None,
                                        "pack_size": None, "quantity": None, "price": r["price"], "mark": "interested"}])
    conn.execute("UPDATE future_buys SET price = NULL")


# -- compounds ---------------------------------------------------------------
# Orders, inventory, protocols and doses name compounds as free text. They are linked to a compound
# when the text matches its name or one of its aliases, ignoring case, spaces and punctuation, so
# "BPC 157", "bpc-157" and "BPC157" are the same compound.

GREEK = str.maketrans({"α": "a", "ɑ": "a", "β": "b", "γ": "g", "δ": "d", "µ": "u", "μ": "u"})
STRENGTH_SUFFIX_RE = re.compile(r"\s+\d+(?:\.\d+)?\s*(?:mg|mcg|ug|µg|iu|ml|g)\b.*$", re.IGNORECASE)
ALIAS_SPLIT_RE = re.compile(r"[\n;,]+")


def norm_key(text):
    return re.sub(r"[^a-z0-9]+", "", (text or "").lower().translate(GREEK))


def compound_name_from_product(text):
    """The compound part of a product name: whitespace tidied and a trailing strength ("10mg ...") removed."""
    name = re.sub(r"\s+", " ", (text or "").strip())
    stripped = STRENGTH_SUFFIX_RE.sub("", name).strip()
    return stripped or name


def split_aliases(text):
    return [a.strip() for a in ALIAS_SPLIT_RE.split(text or "") if a.strip()]


def compound_keys(row):
    return {k for k in (norm_key(n) for n in [row["name"], *split_aliases(row["aliases"])]) if k}


def compound_index(conn):
    """Map of normalised name/alias -> compound id."""
    index = {}
    for r in conn.execute("SELECT id, name, aliases FROM compounds ORDER BY id"):
        for k in compound_keys(r):
            index.setdefault(k, r["id"])
    return index


def match_compound(index, text):
    return index.get(norm_key(compound_name_from_product(text))) if text else None


def ensure_compounds(conn, products):
    """Add a compound for every product name that does not match an existing compound. Returns the new names."""
    index, created = compound_index(conn), []
    for product in products:
        name = compound_name_from_product(product)
        key = norm_key(name)
        if not key or key in index:
            continue
        cur = conn.execute("INSERT INTO compounds(name, needs_review) VALUES (?, 1)", (name,))
        index[key] = cur.lastrowid
        created.append(name)
    return created


def prepare_compound(conn, values, row_id):
    """Tidy aliases, refuse names/aliases that already belong to another compound, and on a rename keep the
    old name as an alias and move protocols / doses over to the new name."""
    old = conn.execute("SELECT * FROM compounds WHERE id = ?", (row_id,)).fetchone() if row_id else None
    if row_id and not old:
        raise LookupError("not found")
    if "name" in values:
        if not values["name"]:
            raise ValueError("'name' is required")
        values["name"] = re.sub(r"\s+", " ", values["name"])
    name = values.get("name") or (old["name"] if old else "")
    aliases = split_aliases(values["aliases"] if "aliases" in values else (old["aliases"] if old else ""))
    if old and name != old["name"]:
        aliases.append(old["name"])
    tidy, seen = [], {norm_key(name)}
    for a in aliases:
        k = norm_key(a)
        if k and k not in seen:
            seen.add(k)
            tidy.append(a)
    if "aliases" in values or (old and name != old["name"]):
        values["aliases"] = "\n".join(tidy) or None
    for r in conn.execute("SELECT id, name, aliases FROM compounds WHERE id != ?", (row_id or 0,)):
        clash = seen & compound_keys(r)
        if clash:
            label = next(n for n in [name, *tidy] if norm_key(n) in clash)
            raise ValueError(f"“{label}” already matches the compound “{r['name']}”. "
                             "Use Merge on that compound instead.")
    if old and name != old["name"]:
        for table in ("protocols", "doses", "recons"):
            conn.execute(f"UPDATE {table} SET compound = ? WHERE compound = ? COLLATE NOCASE", (name, old["name"]))
    return values


def _spend_expr(conn):
    return "price * COALESCE(quantity, 1)" if get_setting(conn, "price_is_per_unit", False) else "price"


def compounds_overview(conn):
    """All compounds with order count, last order date and vials on hand."""
    index = compound_index(conn)
    stats = {}
    for o in conn.execute("SELECT product, order_date FROM orders WHERE product IS NOT NULL"):
        cid = match_compound(index, o["product"])
        if cid:
            s = stats.setdefault(cid, {"order_count": 0, "last_ordered": None, "on_hand": 0})
            s["order_count"] += 1
            if o["order_date"] and (not s["last_ordered"] or o["order_date"] > s["last_ordered"]):
                s["last_ordered"] = o["order_date"]
    for i in conn.execute("SELECT item, on_hand_count FROM inventory"):
        cid = match_compound(index, i["item"])
        if cid:
            stats.setdefault(cid, {"order_count": 0, "last_ordered": None, "on_hand": 0})["on_hand"] += i["on_hand_count"] or 0
    empty = {"order_count": 0, "last_ordered": None, "on_hand": 0}
    seeded = dict(conn.execute("SELECT compound_id, seed_id FROM seed_state WHERE compound_id IS NOT NULL").fetchall())
    return [{**dict(r), **stats.get(r["id"], empty), "seed_id": seeded.get(r["id"])}
            for r in conn.execute(f"SELECT * FROM compounds ORDER BY {ORDER_BY['compounds']}")]


def compound_detail(conn, cid):
    c = conn.execute("SELECT * FROM compounds WHERE id = ?", (cid,)).fetchone()
    if not c:
        raise LookupError("compound not found")
    keys = compound_keys(c)
    mine = lambda text: norm_key(compound_name_from_product(text)) in keys
    spend = _spend_expr(conn)
    orders = [dict(r) for r in conn.execute(f"SELECT *, {spend} AS line_total FROM orders ORDER BY {ORDER_BY['orders']}")
              if mine(r["product"])]
    inventory = [dict(r) for r in conn.execute(f"SELECT * FROM inventory ORDER BY {ORDER_BY['inventory']}") if mine(r["item"])]
    protocols = [dict(r) for r in conn.execute(f"SELECT * FROM protocols ORDER BY {ORDER_BY['protocols']}") if mine(r["compound"])]
    doses = [dict(r) for r in conn.execute("SELECT * FROM doses ORDER BY taken_at DESC") if mine(r["compound"])]
    seed = conn.execute("SELECT seed_id FROM seed_state WHERE compound_id = ?", (cid,)).fetchone()
    return {
        "compound": {**dict(c), "seed_id": seed[0] if seed else None},
        "orders": orders, "inventory": inventory, "protocols": protocols,
        "doses": doses[:25], "dose_count": len(doses),
        "stats": {
            "orders": len(orders),
            "spend": round(sum(o["line_total"] or 0 for o in orders), 2),
            "unpriced_orders": sum(1 for o in orders if o["price"] is None),
            "on_hand": sum(i["on_hand_count"] or 0 for i in inventory),
            "in_transit": sum(1 for o in orders if not o["received"]),
            "last_ordered": max((o["order_date"] for o in orders if o["order_date"]), default=None),
            "sources": sorted({o["source"] for o in orders if o["source"]}, key=str.lower),
        },
        "others": [dict(r) for r in conn.execute("SELECT id, name FROM compounds WHERE id != ? ORDER BY name COLLATE NOCASE", (cid,))],
        "attachments": list_attachments(conn, cid),
        "experiences": [dict(r) for r in conn.execute(
            f"SELECT * FROM experiences WHERE compound_id = ? ORDER BY {ORDER_BY['experiences']}", (cid,))],
        "prices": price_points(conn, c),
    }


# -- price history -------------------------------------------------------------
# Prices are compared per vial (or pill) and per mg (per IU for compounds sold in IU), worked out from what the price
# covers: an order's price is for one box (or the whole quantity, see price_is_per_unit), a future-buy item's price is
# for one pack; a pack of '10' is 10 vials and '10x10' is 100 pills; a blank pack is one vial.
AMOUNT_UNITS = {"mg": ("mg", 1.0), "mcg": ("mg", 0.001), "g": ("mg", 1000.0), "iu": ("iu", 1.0)}


def unit_prices(per_pack, pack_size, dose_amount, dose_unit):
    """Price for one pack -> {per_unit, per_amount, amount_unit}; per_amount is None when the dose isn't a mass or IU."""
    if per_pack is None:
        return {"per_unit": None, "per_amount": None, "amount_unit": None}
    a, b = parse_pack(pack_size)
    if a is None:  # wording such as "kit of 10": the first number in it
        m = re.search(r"\d+(?:\.\d+)?", str(pack_size or ""))
        a = float(m.group(0)) if m and float(m.group(0)) > 0 else None
    per_unit = per_pack / ((a or 1) * (b or 1))
    unit, factor = AMOUNT_UNITS.get((dose_unit or "").lower(), (None, None))
    per_amount = per_unit / (dose_amount * factor) if unit and dose_amount else None
    return {"per_unit": round(per_unit, 4), "per_amount": round(per_amount, 6) if per_amount is not None else None,
            "amount_unit": unit if per_amount is not None else None}


def price_points(conn, compound):
    """Every price recorded for a compound (by name or alias), oldest first: what was paid on orders ('paid') and
    what future buys offered ('quoted', kept after the deal ends or is passed)."""
    keys = compound_keys(compound)
    mine = lambda text: bool(text) and norm_key(compound_name_from_product(text)) in keys
    per_box = bool(get_setting(conn, "price_is_per_unit", False))
    points = []
    for o in conn.execute("SELECT * FROM orders WHERE price IS NOT NULL ORDER BY order_date, id"):
        if not mine(o["product"]):
            continue
        per_pack = o["price"] if per_box else o["price"] / (o["quantity"] or 1)
        points.append({"kind": "paid", "date": o["order_date"], "source": o["source"], "item": o["product"],
                       "dose_text": o["dose_text"], "pack_size": o["pack_size"], "quantity": o["quantity"],
                       "per_pack": round(per_pack, 2), "order_id": o["id"], "label": o["order_number"],
                       **unit_prices(per_pack, o["pack_size"], o["dose_amount"], o["dose_unit"])})
    for i in conn.execute("SELECT i.*, b.item AS deal, b.source, b.status, b.expires_on, substr(b.created_at, 1, 10) AS seen "
                          "FROM future_buy_items i JOIN future_buys b ON b.id = i.buy_id WHERE i.price IS NOT NULL "
                          "ORDER BY b.created_at, i.position"):
        if not mine(i["item"]):
            continue
        points.append({"kind": "quoted", "date": i["seen"], "source": i["source"], "item": i["item"],
                       "dose_text": i["dose_text"], "pack_size": i["pack_size"], "quantity": i["quantity"],
                       "per_pack": i["price"], "buy_id": i["buy_id"], "label": i["deal"], "mark": i["mark"],
                       "expires_on": i["expires_on"],
                       **unit_prices(i["price"], i["pack_size"], i["dose_amount"], i["dose_unit"])})
    points.sort(key=lambda p: p["date"] or "")
    return points


def price_check(conn, item, dose_text=None, pack_size=None, price=None):
    """For a future-buy line: the compound it names, the last and lowest price paid for it, and this price per vial
    and per mg, to compare. compound_id is None when the item matches no compound."""
    cid = match_compound(compound_index(conn), item)
    if not cid:
        return {"compound_id": None}
    c = conn.execute("SELECT * FROM compounds WHERE id = ?", (cid,)).fetchone()
    paid = [p for p in price_points(conn, c) if p["kind"] == "paid"]
    amount, unit = parse_dose(dose_text)
    quote = unit_prices(parse_number(price) if price not in (None, "") else None, pack_size, amount, unit)
    basis = "per_amount" if quote["per_amount"] is not None else "per_unit"
    comparable = [p for p in paid if p[basis] is not None and (basis == "per_unit" or p["amount_unit"] == quote["amount_unit"])]
    return {"compound_id": cid, "compound": c["name"], "paid_count": len(paid), "quote": quote, "basis": basis,
            "last_paid": comparable[-1] if comparable else (paid[-1] if paid else None),
            "lowest_paid": min(comparable, key=lambda p: p[basis]) if comparable else None}


def merge_compounds(conn, src_id, dst_id):
    """Fold one compound into another: its name and aliases become aliases of the target, empty fields on the
    target are filled from it, notes are combined, and protocols / doses that named it are renamed."""
    if src_id == dst_id:
        raise ValueError("Choose a different compound to merge into")
    src = conn.execute("SELECT * FROM compounds WHERE id = ?", (src_id,)).fetchone()
    dst = conn.execute("SELECT * FROM compounds WHERE id = ?", (dst_id,)).fetchone()
    if not src or not dst:
        raise LookupError("compound not found")
    aliases, seen = [], {norm_key(dst["name"])}
    for a in [*split_aliases(dst["aliases"]), src["name"], *split_aliases(src["aliases"])]:
        if norm_key(a) and norm_key(a) not in seen:
            seen.add(norm_key(a))
            aliases.append(a)
    fill = {"aliases": "\n".join(aliases) or None, "needs_review": 0}
    for col in TABLES["compounds"]:
        if col in ("name", "aliases", "notes", "needs_review"):
            continue
        if dst[col] in (None, "") and src[col] not in (None, ""):
            fill[col] = src[col]
    notes = [n for n in (dst["notes"], src["notes"]) if n]
    fill["notes"] = "\n\n".join(notes) if notes else None
    for table in ("protocols", "doses", "recons"):
        conn.execute(f"UPDATE {table} SET compound = ? WHERE compound = ? COLLATE NOCASE", (dst["name"], src["name"]))
    conn.execute("INSERT OR IGNORE INTO attachment_links(attachment_id, compound_id, added_at) "
                 "SELECT attachment_id, ?, added_at FROM attachment_links WHERE compound_id = ?", (dst_id, src_id))
    conn.execute("DELETE FROM attachment_links WHERE compound_id = ?", (src_id,))
    conn.execute("UPDATE experiences SET compound_id = ? WHERE compound_id = ?", (dst_id, src_id))
    if not conn.execute("SELECT 1 FROM seed_state WHERE compound_id = ?", (dst_id,)).fetchone():
        conn.execute("UPDATE seed_state SET compound_id = ? WHERE compound_id = ?", (dst_id, src_id))  # target takes it over
    conn.execute("DELETE FROM compounds WHERE id = ?", (src_id,))
    conn.execute(f"UPDATE compounds SET {', '.join(f'{k} = ?' for k in fill)} WHERE id = ?", [*fill.values(), dst_id])
    conn.commit()


# -- attachments ---------------------------------------------------------------
# Files are stored under a random name in ATTACH_DIR; the database keeps the title and original name.
# Only document and image types are accepted: HTML, SVG and scripts could run code inside the app.
ATTACH_TYPES = {
    "pdf": "application/pdf", "png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg",
    "gif": "image/gif", "webp": "image/webp", "txt": "text/plain; charset=utf-8",
    "md": "text/plain; charset=utf-8", "csv": "text/plain; charset=utf-8",
    "doc": "application/msword", "xls": "application/vnd.ms-excel",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
}
INLINE_TYPES = {"pdf", "png", "jpg", "jpeg", "gif", "webp", "txt", "md", "csv"}  # shown in the browser
MAX_ATTACHMENT = 15 * 1024 * 1024
STORED_NAME_RE = re.compile(r"^[0-9a-f]{32}\.[a-z0-9]{1,5}$")


def share_attachments(conn):
    """Schema 4: attachments used to belong to one compound (attachments.compound_id). Move those into
    attachment_links and rebuild the table without the column, so deleting a compound no longer deletes an
    attachment that other compounds still use. Runs only on a database that still has the old column."""
    if "compound_id" not in {r[1] for r in conn.execute("PRAGMA table_info(attachments)")}:
        return
    cols = "id, kind, title, url, stored_name, original_name, content_type, size, created_at"
    conn.execute("INSERT OR IGNORE INTO attachment_links(attachment_id, compound_id, added_at) "
                 "SELECT id, compound_id, created_at FROM attachments WHERE compound_id IS NOT NULL")
    conn.execute("""CREATE TABLE attachments_v4 (
        id INTEGER PRIMARY KEY, kind TEXT NOT NULL, title TEXT, url TEXT,
        stored_name TEXT, original_name TEXT, content_type TEXT, size INTEGER,
        created_at TEXT DEFAULT (datetime('now', 'localtime')))""")
    conn.execute(f"INSERT INTO attachments_v4 ({cols}) SELECT {cols} FROM attachments")
    conn.execute("DROP TABLE attachments")
    conn.execute("ALTER TABLE attachments_v4 RENAME TO attachments")


def _attachment_dict(r):
    a = dict(r)
    if a["kind"] == "file":
        ext = a["stored_name"].rsplit(".", 1)[-1]
        a["href"] = f"/files/{a['stored_name']}"
        a["ext"], a["inline"] = ext, ext in INLINE_TYPES
        a["missing"] = not (ATTACH_DIR / a["stored_name"]).is_file()
    return a


def _attachment_users(conn):
    """attachment id -> [{id, name}] of the compounds it is attached to."""
    users = {}
    for r in conn.execute("SELECT l.attachment_id, c.id, c.name FROM attachment_links l "
                          "JOIN compounds c ON c.id = l.compound_id ORDER BY c.name COLLATE NOCASE"):
        users.setdefault(r[0], []).append({"id": r[1], "name": r[2]})
    return users


def list_attachments(conn, cid):
    """A compound's attachments, each with the other compounds that share it."""
    users = _attachment_users(conn)
    out = []
    for r in conn.execute("SELECT a.*, l.added_at FROM attachments a JOIN attachment_links l ON l.attachment_id = a.id "
                          "WHERE l.compound_id = ? ORDER BY l.added_at, a.id", (cid,)):
        a = _attachment_dict(r)
        a["shared_with"] = [u for u in users.get(a["id"], []) if u["id"] != cid]
        out.append(a)
    return out


def attachment_library(conn, exclude_cid=None):
    """Every attachment in the database, newest first, with the compounds using it. `already` marks the ones
    already on `exclude_cid`, so the library can offer only the others."""
    users = _attachment_users(conn)
    out = []
    for r in conn.execute("SELECT * FROM attachments ORDER BY created_at DESC, id DESC"):
        a = _attachment_dict(r)
        a["used_by"] = users.get(a["id"], [])
        a["already"] = any(u["id"] == exclude_cid for u in a["used_by"])
        out.append(a)
    return out


def _link(conn, aid, cid):
    conn.execute("INSERT OR IGNORE INTO attachment_links(attachment_id, compound_id) VALUES (?, ?)", (aid, cid))


def add_attachment(conn, cid, body):
    if not conn.execute("SELECT 1 FROM compounds WHERE id = ?", (cid,)).fetchone():
        raise LookupError("compound not found")
    title = re.sub(r"\s+", " ", str(body.get("title") or "")).strip()[:200] or None
    if body.get("kind") == "existing":  # from the local library
        aid = coerce("int", body.get("attachment_id"))
        if not aid or not conn.execute("SELECT 1 FROM attachments WHERE id = ?", (aid,)).fetchone():
            raise LookupError("attachment not found")
        if conn.execute("SELECT 1 FROM attachment_links WHERE attachment_id = ? AND compound_id = ?", (aid, cid)).fetchone():
            raise ValueError("That attachment is already on this compound")
        _link(conn, aid, cid)
        conn.commit()
        return aid
    if body.get("kind") == "link":
        url = str(body.get("url") or "").strip()
        if not re.match(r"^https?://[^\s/]+\.[^\s]+$", url, re.IGNORECASE):
            raise ValueError("Enter a full link starting with https://")
        cur = conn.execute("INSERT INTO attachments(kind, title, url) VALUES ('link', ?, ?)", (title or url, url))
        _link(conn, cur.lastrowid, cid)
        conn.commit()
        return cur.lastrowid
    if body.get("kind") != "file":
        raise ValueError("kind must be 'file', 'link' or 'existing'")
    name = Path(str(body.get("name") or "")).name.strip()
    ext = name.rsplit(".", 1)[-1].lower() if "." in name else ""
    if ext not in ATTACH_TYPES:
        raise ValueError(f"Can't attach .{ext or '?'} files. Allowed: {', '.join(sorted(ATTACH_TYPES))}")
    try:
        data = base64.b64decode(str(body.get("data") or ""), validate=True)
    except (ValueError, binascii.Error) as exc:
        raise ValueError("The file could not be read") from exc
    if not data:
        raise ValueError("The file is empty")
    if len(data) > MAX_ATTACHMENT:
        raise ValueError(f"Files can be up to {MAX_ATTACHMENT // (1024 * 1024)} MB")
    ATTACH_DIR.mkdir(exist_ok=True)
    stored = f"{uuid.uuid4().hex}.{ext}"
    (ATTACH_DIR / stored).write_bytes(data)
    try:
        cur = conn.execute(
            "INSERT INTO attachments(kind, title, stored_name, original_name, content_type, size) "
            "VALUES ('file', ?, ?, ?, ?, ?)", (title or name, stored, name, ATTACH_TYPES[ext], len(data)))
        _link(conn, cur.lastrowid, cid)
        conn.commit()
    except sqlite3.Error:
        (ATTACH_DIR / stored).unlink(missing_ok=True)
        raise
    return cur.lastrowid


def rename_attachment(conn, aid, title):
    title = re.sub(r"\s+", " ", str(title or "")).strip()[:200]
    if not title:
        raise ValueError("Enter a name for the attachment")
    cur = conn.execute("UPDATE attachments SET title = ? WHERE id = ?", (title, aid))
    if not cur.rowcount:
        raise LookupError("attachment not found")
    conn.commit()


def remove_files(names):
    for n in names:
        if n and STORED_NAME_RE.match(n):
            (ATTACH_DIR / n).unlink(missing_ok=True)


def delete_orphan_attachments(conn, ids=None):
    """Delete attachments no compound uses any more (optionally only among `ids`), and their files."""
    sql = "SELECT id, stored_name FROM attachments WHERE id NOT IN (SELECT attachment_id FROM attachment_links)"
    rows = [r for r in conn.execute(sql) if ids is None or r["id"] in ids]
    for r in rows:
        conn.execute("DELETE FROM attachments WHERE id = ?", (r["id"],))
    return [r["stored_name"] for r in rows]


def unlink_attachment(conn, aid, cid):
    """Take an attachment off one compound. It is deleted, with its file, only when no compound uses it."""
    if not conn.execute("SELECT 1 FROM attachments WHERE id = ?", (aid,)).fetchone():
        raise LookupError("attachment not found")
    conn.execute("DELETE FROM attachment_links WHERE attachment_id = ? AND compound_id = ?", (aid, cid))
    files = delete_orphan_attachments(conn, {aid})
    conn.commit()
    remove_files(files)
    return {"ok": True, "deleted": bool(files) or not conn.execute(
        "SELECT 1 FROM attachment_links WHERE attachment_id = ?", (aid,)).fetchone()}


def delete_attachment(conn, aid):
    """Delete an attachment everywhere (all compounds) and its file."""
    r = conn.execute("SELECT stored_name FROM attachments WHERE id = ?", (aid,)).fetchone()
    if not r:
        raise LookupError("attachment not found")
    conn.execute("DELETE FROM attachment_links WHERE attachment_id = ?", (aid,))
    conn.execute("DELETE FROM attachments WHERE id = ?", (aid,))
    conn.commit()
    remove_files([r["stored_name"]])


# -- PubChem -------------------------------------------------------------------
# PubChem (NIH) publishes PUG REST for programmatic use; keep to a few requests per lookup.
PUBCHEM = "https://pubchem.ncbi.nlm.nih.gov/rest/pug"


PUBCHEM_VIEW = "https://pubchem.ncbi.nlm.nih.gov/rest/pug_view"
# PUG View headings read from a compound record -> key returned to the browser.
PUBCHEM_SECTIONS = {
    "Record Description": "description", "Drug Indication": "indication", "Drug Classes": "drug_classes",
    "Mechanism of Action": "mechanism", "Biological Half-Life": "half_life", "Storage Conditions": "storage",
}
_PUBCHEM_ERRORS = (urllib.error.URLError, TimeoutError, OSError, KeyError, IndexError, TypeError, ValueError)


def _pubchem(path, data=None, base=PUBCHEM, timeout=15):
    req = urllib.request.Request(base + path, data=urlencode(data).encode() if data else None,
                                 headers={"User-Agent": f"PeptideTracker/{APP_VERSION} (personal, local)"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.load(r)
    except urllib.error.HTTPError:
        raise
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        raise ValueError(f"Could not reach PubChem: {getattr(exc, 'reason', exc)}") from exc


HALF_LIFE_RE = re.compile(
    r"(\d+(?:\.\d+)?)(?:\s*(?:-|–|to)\s*(\d+(?:\.\d+)?))?\s*"
    r"(hours?|hrs?|h|days?|d|minutes?|mins?|min|weeks?|wks?)\b", re.IGNORECASE)
HOURS_PER = {"m": 1 / 60, "h": 1, "d": 24, "w": 168}
NUMBER_WORDS = {w: str(i) for i, w in enumerate(
    "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen "
    "seventeen eighteen nineteen twenty".split())}
NUMBER_WORDS.update({"thirty": "30", "forty": "40", "forty-eight": "48", "twenty-four": "24", "seventy-two": "72"})
NUMBER_WORD_RE = re.compile(r"\b(" + "|".join(sorted(map(re.escape, NUMBER_WORDS), key=len, reverse=True)) + r")\b",
                            re.IGNORECASE)


def half_life_candidates(texts, near=False):
    """Pull half-life values from PubChem sentences, converted to hours. Values near the words 'half-life'
    come first. These are suggestions for the user to check, never saved automatically."""
    found = []
    for text in texts:
        text = NUMBER_WORD_RE.sub(lambda m: NUMBER_WORDS[m.group(1).lower()], text)  # "five days" -> "5 days"
        anchor = re.search(r"half[- ]?li(fe|ves)|t\s*1/2|t½", text, re.IGNORECASE)
        matches = list(HALF_LIFE_RE.finditer(text))
        if anchor:  # skip values before the first mention of half-life (e.g. "Tmax 56 h; t1/2 2.5 h")
            matches = [m for m in matches if m.start() >= anchor.start()]
        if near:  # a web page: only the value right after each "half-life" ("2 half-lives (~12-16 days)" is a count)
            picked = []
            for am in re.finditer(r"half[- ]?li(fe|ves)|t\s*1/2|t½", text, re.IGNORECASE):
                if re.search(r"(\d|\b(two|three|four|five|several|few))\s*$", text[:am.start()], re.IGNORECASE):
                    continue
                nxt = next((m for m in matches if am.end() <= m.start() <= am.end() + 80), None)
                if nxt and nxt not in picked:
                    picked.append(nxt)
            matches = [m for m in picked if not (m.start() and text[m.start() - 1].isalpha()) and m.group(3) not in ("D", "H")]
        for m in matches:
            lo, hi, unit = float(m.group(1)), m.group(2), m.group(3).lower()
            factor = HOURS_PER["m" if unit.startswith("min") else unit[0]]
            hours = round(((lo + float(hi)) / 2 if hi else lo) * factor, 2)
            if 0 < hours < 24 * 365 and all(abs(f["hours"] - hours) > 1e-6 for f in found):
                found.append({"hours": hours, "match": m.group(0), "range": bool(hi)})
    return found[:6]


def _view_text(info):
    value = info.get("Value") or {}
    parts = [m.get("String", "") for m in value.get("StringWithMarkup", [])]
    text = "\n".join(p for p in parts if p).replace("**", "").strip()
    return text[:1500] + ("…" if len(text) > 1500 else "")


MOVED_RE = re.compile(r"/compound/(\d+)$")


def pubchem_record(cid, _followed=False):
    """Everything the compound form can use from one PubChem record: identity, synonyms, and the text
    sections listed in PUBCHEM_SECTIONS with their original source (DrugBank, ChEBI, LiverTox, ...).
    A stub record whose annotations 'moved to' another CID is followed once."""
    try:
        cid = int(cid)
    except (TypeError, ValueError):
        raise ValueError("PubChem CID must be a number") from None
    try:
        p = _pubchem(f"/compound/cid/{cid}/property/Title,MolecularFormula,MolecularWeight/JSON")["PropertyTable"]["Properties"][0]
    except urllib.error.HTTPError as exc:
        if exc.code in (400, 404):
            raise LookupError(f"PubChem has no compound with CID {cid}") from exc
        raise ValueError(f"PubChem returned an error ({exc.code}). Try again later.") from exc
    synonyms, sections, moved_to = [], {k: [] for k in PUBCHEM_SECTIONS.values()}, []
    try:
        synonyms = _pubchem(f"/compound/cid/{cid}/synonyms/JSON")["InformationList"]["Information"][0].get("Synonym", [])
    except (urllib.error.HTTPError, *_PUBCHEM_ERRORS):
        pass
    try:
        record = _pubchem(f"/data/compound/{cid}/JSON", base=PUBCHEM_VIEW, timeout=40)["Record"]
        refs = {r.get("ReferenceNumber"): r for r in record.get("Reference", [])}

        def walk(secs):
            for s in secs:
                key = PUBCHEM_SECTIONS.get(s.get("TOCHeading"))
                if key:
                    for info in s.get("Information", []):
                        text = _view_text(info)
                        if "annotation moved to" in text:
                            moved_to.extend(int(m.group(1)) for sm in (info.get("Value") or {}).get("StringWithMarkup", [])
                                            for mk in sm.get("Markup", []) if (m := MOVED_RE.search(mk.get("URL", ""))))
                            continue
                        if text and len(sections[key]) < 4 and all(text != e["text"] for e in sections[key]):
                            ref = refs.get(info.get("ReferenceNumber"), {})
                            sections[key].append({"text": text, "source": ref.get("SourceName") or "PubChem",
                                                  "source_url": ref.get("URL")})
                walk(s.get("Section", []))
        walk(record.get("Section", []))
    except (urllib.error.HTTPError, *_PUBCHEM_ERRORS):
        pass  # identity data is still useful without the record text
    if moved_to and not _followed and moved_to[0] != cid:
        return {**pubchem_record(moved_to[0], _followed=True), "moved_from": cid}
    return {"found": True, "cid": cid, "title": p.get("Title"), "formula": p.get("MolecularFormula"),
            "weight": parse_number(p.get("MolecularWeight")),
            "synonyms": [s for s in synonyms if len(s) <= 40][:30],
            "sections": sections,
            "half_life_candidates": half_life_candidates(e["text"] for e in sections["half_life"]),
            "url": f"https://pubchem.ncbi.nlm.nih.gov/compound/{cid}"}


def pubchem_lookup(names):
    """Find the compound's CID by its name, then by each alias, and return its PubChem record.
    Nothing is saved: the result is shown in the edit form for the user to accept."""
    tried = []
    for name in [n for n in names if n and n.strip()][:5]:
        tried.append(name)
        try:
            cids = _pubchem("/compound/name/cids/JSON", {"name": name})["IdentifierList"]["CID"]
        except urllib.error.HTTPError as exc:
            if exc.code in (400, 404):
                continue
            raise ValueError(f"PubChem returned an error ({exc.code}). Try again later.") from exc
        except (KeyError, IndexError, TypeError):
            continue
        if cids:
            return {**pubchem_record(_best_cid(cids, name)), "matched": name}
    return {"found": False, "tried": tried}


def _best_cid(cids, name):
    """A name can map to several CIDs, some of them stub records titled 'CID 123' whose annotations moved to
    another record. Prefer the record titled like the name, then any with a real title, then the first."""
    if len(cids) == 1:
        return cids[0]
    try:
        props = _pubchem(f"/compound/cid/{','.join(str(c) for c in cids[:10])}/property/Title/JSON")["PropertyTable"]["Properties"]
    except (urllib.error.HTTPError, *_PUBCHEM_ERRORS):
        return cids[0]
    titled = [p for p in props if p.get("Title") and not re.fullmatch(r"CID \d+", p["Title"])]
    exact = [p for p in titled if norm_key(p["Title"]) == norm_key(name)]
    return (exact or titled or props)[0]["CID"]


# -- Import from a web page or pasted text ------------------------------------------
# Reads one page the user names (vendor product page, article, ...) and splits it into sections by heading so the
# compound form can offer each one for Summary / Storage / Reconstitution / Notes. Nothing is saved or applied
# automatically. Vendor pages are marketing copy: the browser labels everything as unverified.
PAGE_MAX_BYTES = 3 * 1024 * 1024
PAGE_MAX_SECTIONS = 60
PAGE_SECTION_CHARS = 6000
PAGE_UA = f"Mozilla/5.0 (Windows NT 10.0; Win64; x64) PeptideTracker/{APP_VERSION} (personal use; one page on request)"
PAGE_SKIP_TAGS = {"script", "style", "noscript", "template", "svg", "nav", "header", "footer", "aside",
                  "button", "select", "option", "iframe", "canvas", "object", "dialog"}
# class / id words of page furniture: menus, related products, cookie banners, reviews, share buttons
PAGE_SKIP_CLASS_RE = re.compile(r"(^|[\s_-])(related|upsells?|cross-sells?|cookie|consent|menu|navbar|breadcrumbs?|"
                                r"share|social|newsletter|reviews?|comments?|sidebar|widget|modal|popup|cart|"
                                r"site-header|site-footer|announcement)($|[\s_-])", re.IGNORECASE)
PAGE_VOID_TAGS = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source",
                  "track", "wbr"}
PAGE_BLOCK_TAGS = {"p", "div", "li", "dd", "dt", "blockquote", "pre", "section", "article", "main", "table", "ul",
                   "ol", "dl", "figure", "figcaption", "summary", "details", "h1", "h2", "h3", "h4", "h5", "h6", "br",
                   "hr", "tr"}
PAGE_JUNK_HEADINGS = re.compile(r"related\b|research worth|you may also like|customers also|reviews?\b|add a review|cart|"
                                r"newsletter|subscribe|sign up|log ?in|my account|search|menu|follow us|share|"
                                r"recently viewed|quick links|contact us|categories|tags", re.IGNORECASE)
# heading words -> kind of section (first match wins), which decides the buttons the form offers
PAGE_KINDS = [
    ("references", r"references|citations|bibliography|works cited|^sources$"),
    ("components", r"blend composition|^composition$|^components$|^ingredients$|what'?s in (the|this) blend"),
    ("mechanism", r"mechanism of action|mode of action|\bmechanism\b|pharmacodynamic"),
    ("interactions", r"interaction"),
    ("contraindications", r"contraindicat"),
    ("warnings", r"warnings? (and|&) precautions|boxed warning|^warnings?$|^precautions$"),
    ("pharmacokinetics", r"pharmacokinetic|absorption|bioavailability|metabolism and (elimination|excretion)"),
    ("half_life", r"half[- ]?li(fe|ves)"),
    ("reconstitution", r"reconstitut|how to mix|mixing|dilut|preparation|bacteriostatic"),
    ("storage", r"storage|storing|how to store|stability|shelf[- ]?life|handling"),
    ("regulatory", r"regulatory|legal status|\bfda\b|approval status|research use|disclaimer|important note$"),
    ("cycling", r"\bcycl(e|es|ing)\b|on[ /-]off|washout|wash-out|\bbreaks?\b|time off|how long to (run|take|use)"),
    ("dosage", r"\bdos(e|es|age|ing)\b|administration|how to use|\bcycle|protocol|titration|schedule|"
               r"injection technique|how to inject"),
    ("side_effects", r"side[- ]effect|adverse|tolerab|\brisks?\b"),
    ("results", r"timeline|what to expect|week[- ]by[- ]week|\bresults\b(?!.*\b(stud|trial))"),
    ("stacking", r"\bstack|related protocols|combin(ed|ing) with|pairs? (well )?with"),
    ("benefits", r"benefit|\beffects?$|advantages|what (it|does it) do"),
    ("lifestyle", r"lifestyle|\bdiet|nutrition|exercise|\bsleep|alcohol|hydration"),
    ("specs", r"specification|propert|chemical|molecular|identity|product details|technical|certificate|\bcoa\b|purity|"
              r"quick reference|at a glance|key facts"),
    ("summary", r"what is|overview|description|about|introduction|summary|mechanism|how (it|this|does it) works?|what does"),
    ("safety", r"safety|warning|caution|who should avoid|important notes"),
    ("research", r"research|stud(y|ies)|clinical|trial|application|benefit|\buses?\b|faq|question"),
]
PAGE_KIND_RES = [(k, re.compile(p, re.IGNORECASE)) for k, p in PAGE_KINDS]
# "Label: value" facts -> key; the form offers formula / weight / synonyms for their fields, the rest for Notes
PAGE_FACTS = [
    ("formula", r"(molecular|chemical|empirical)\s+formula|formula"),
    ("weight", r"molecular\s+(weight|mass)|mol\.?\s*w(eigh)?t\.?|\bm\.?w\.?|molar mass|exact mass"),
    ("cas", r"\bcas\b(\s*(no\.?|number|#|registry))?"),
    ("sequence", r"(amino acid\s+)?sequence"),
    ("synonyms", r"synonyms?|also known as|other names?|aliases|\ba\.?k\.?a\.?"),
    ("half_life", r"half[- ]?life"),
    ("purity", r"purity"),
    ("form", r"form|appearance|physical state"),
    ("developer", r"developer|developed by|originator"),
    ("pubchem", r"pubchem( cid)?"),
    ("vial", r"vial (contents|size|amount|strength)|amount per vial|per vial|vial"),
    ("water", r"final volume|(bacteriostatic|bac|sterile)\s+water|diluent|reconstitut\w*( with| volume)?|water"),
    ("cycle", r"cycle( length| duration)?|duration|length of (cycle|protocol)"),
    ("typical_dose", r"(typical|common|usual|standard|recommended|starting)?\s*(dose|dosage|dosing)( range)?|"
                     r"(daily|weekly|per[- ]dose|per[- ]injection)\s+(dose\s+)?range|dose per (injection|day)"),
    ("typical_frequency", r"(dosing\s+)?frequency|how often"),
    ("administration", r"routes?( of administration)?|administration|how (it is|it's) (taken|given)"),
    ("category", r"categor(y|ies)"),
]
PAGE_FACT_RES = [(k, re.compile(rf"^\s*(?:{p})\s*$", re.IGNORECASE)) for k, p in PAGE_FACTS]
AMOUNT_RE = re.compile(r"^\s*\d+(?:\.\d+)?\s*(mg|mcg|µg|ug|g|iu|ml|units?)\b", re.IGNORECASE)


class _NoInternalRedirects(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        check_public_url(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def check_public_url(url):
    """Only fetch http(s) pages on the public internet, never this computer or the local network."""
    u = urlparse(url)
    if u.scheme not in ("http", "https") or not u.hostname:
        raise ValueError("Enter a full web address starting with https://")
    try:
        infos = socket.getaddrinfo(u.hostname, u.port or (443 if u.scheme == "https" else 80), proto=socket.IPPROTO_TCP)
    except (socket.gaierror, UnicodeError) as exc:
        raise ValueError(f"Could not find the site {u.hostname}") from exc
    for info in infos:
        ip = ipaddress.ip_address(info[4][0].split("%")[0])
        if not ip.is_global:
            raise ValueError("Only public web pages can be read (not this computer or the local network)")
    return u


def _blocked_message(why):
    return (f"{why} Many shops block automated readers. Open the page in your browser, press Ctrl+A then Ctrl+C, "
            "and use Paste text instead.")


def fetch_page(url):
    """GET one page; returns (final_url, html_text, response_headers)."""
    url = url.strip()
    if not re.match(r"^https?://", url, re.IGNORECASE):
        url = "https://" + url
    check_public_url(url)
    opener = urllib.request.build_opener(_NoInternalRedirects)
    req = urllib.request.Request(url, headers={
        "User-Agent": PAGE_UA, "Accept": "text/html,application/xhtml+xml,text/plain;q=0.8,*/*;q=0.5",
        "Accept-Language": "en-US,en;q=0.8", "Accept-Encoding": "identity"})
    try:
        with opener.open(req, timeout=20) as r:
            ctype = (r.headers.get("Content-Type") or "").lower()
            final = r.geturl()
            if "pdf" in ctype:
                raise ValueError("That link is a PDF. Download it and attach it with Upload files, or copy its text and use Paste text.")
            if ctype and not any(t in ctype for t in ("html", "xml", "text/plain")):
                raise ValueError(f"That link is not a web page ({ctype.split(';')[0]}).")
            raw = r.read(PAGE_MAX_BYTES)
            charset = r.headers.get_content_charset()
    except urllib.error.HTTPError as exc:
        if exc.code in (401, 403, 429, 503):
            raise ValueError(_blocked_message(f"The site refused the request (HTTP {exc.code}).")) from exc
        if exc.code == 404:
            raise LookupError("The site says that page doesn't exist (HTTP 404). Check the link.") from exc
        raise ValueError(f"The site returned an error (HTTP {exc.code}).") from exc
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        if isinstance(exc, ValueError):
            raise
        raise ValueError(f"Could not reach the site: {getattr(exc, 'reason', exc)}") from exc
    if not charset:
        m = re.search(rb"<meta[^>]+charset=[\"']?([\w-]+)", raw[:4096], re.IGNORECASE)
        charset = m.group(1).decode("ascii", "ignore") if m else "utf-8"
    try:
        text = raw.decode(charset, errors="replace")
    except LookupError:
        text = raw.decode("utf-8", errors="replace")
    if re.search(r"<title>\s*(just a moment|attention required|access denied)|cf-chl-|challenge-platform", text[:20000], re.IGNORECASE):
        raise ValueError(_blocked_message("The site showed a bot check instead of the page."))
    return final, text, ctype


# Icon fonts draw a picture from a word ('warning') or a class ('fa-check'). These become emoji; icons that are
# page furniture (menus, arrows, carts) aren't listed and are dropped.
ICON_EMOJI = {  # also sent to the browser (/api/state) for text imported before 1.11
    "warning": "⚠️", "warning_amber": "⚠️", "report_problem": "⚠️", "error": "❗", "error_outline": "❗", "report": "❗",
    "priority_high": "❗", "dangerous": "⛔", "block": "⛔", "do_not_disturb": "⛔", "cancel": "❌", "close": "❌",
    "clear": "❌", "highlight_off": "❌", "check": "✔️", "done": "✔️", "check_circle": "✅", "task_alt": "✅",
    "verified": "✅", "check_box": "✅", "star": "⭐", "grade": "⭐", "star_rate": "⭐", "info": "ℹ️", "help": "❓",
    "help_outline": "❓", "lightbulb": "💡", "tips_and_updates": "💡", "science": "🔬", "biotech": "🧬",
    "medication": "💊", "medication_liquid": "💊", "pill": "💊", "local_pharmacy": "💊", "vaccines": "💉",
    "syringe": "💉", "healing": "🩹", "psychology": "🧠", "neurology": "🧠", "ac_unit": "❄️", "thermostat": "🌡️",
    "device_thermostat": "🌡️", "schedule": "🕒", "access_time": "🕒", "timer": "⏱️", "hourglass_empty": "⏳",
    "event": "📅", "calendar_month": "📅", "calendar_today": "📅", "bolt": "⚡", "shield": "🛡️", "security": "🛡️",
    "favorite": "❤️", "monitor_heart": "❤️", "vital_signs": "📈", "monitor_weight": "⚖️", "scale": "⚖️",
    "balance": "⚖️", "fitness_center": "🏋️", "directions_run": "🏃", "spa": "🌿", "eco": "🌿", "bedtime": "🌙",
    "nightlight": "🌙", "dark_mode": "🌙", "light_mode": "☀️", "wb_sunny": "☀️", "water_drop": "💧",
    "elderly": "🧓", "school": "🎓", "menu_book": "📖", "description": "📄", "article": "📄", "trending_up": "📈",
    "trending_down": "📉", "thumb_up": "👍", "thumb_down": "👎", "lock": "🔒", "visibility": "👁️",
    "restaurant": "🍽️", "local_dining": "🍽️", "flag": "🚩", "gavel": "⚖️", "policy": "📜", "public": "🌐",
    "inventory_2": "📦", "local_shipping": "🚚", "straighten": "📏", "percent": "%",
    # Font Awesome names (class fa-…), as Material equivalents
    "times": "❌", "xmark": "❌", "times_circle": "❌", "circle_xmark": "❌", "exclamation_triangle": "⚠️",
    "triangle_exclamation": "⚠️", "exclamation_circle": "❗", "circle_exclamation": "❗", "info_circle": "ℹ️",
    "circle_info": "ℹ️", "circle_check": "✅", "check_square": "✅", "square_check": "✅", "flask": "🔬",
    "dna": "🧬", "capsules": "💊", "prescription_bottle": "💊", "heart": "❤️", "thumbs_up": "👍",
    "thumbs_down": "👎", "brain": "🧠", "snowflake": "❄️", "clock": "🕒", "calendar": "📅",
}
ICON_FONT_RE = re.compile(r"\bmaterial-(icons|symbols)")


def icon_emoji(name):
    return ICON_EMOJI.get(re.sub(r"[-\s]+", "_", (name or "").strip().lower()))


# link texts that say nothing by themselves; their address is kept next to them
LINK_KEEP_RE = r"(view |read |see |open )?(the )?(source|study|paper|article|abstract|pubmed|pmc|doi|full text|link|reference|here|more)"
# lines that are page furniture rather than content
PAGE_JUNK_LINE_RE = re.compile(
    r"^(view supplier|visit supplier|buy( now)?|add to cart|shop now|add on google|share( this page)?|print|"
    r"on this page|table of contents|contents|back to top|expand toc|view source|exit simulator|"
    r"(written|reviewed|medically reviewed) by\b.*|(published|updated|last (reviewed|updated))\b.{0,60})$", re.IGNORECASE)


def merge_reference_lines(lines):
    """Reference lists often arrive in fragments ('1', 'PubMed', '- Title', 'View Source https://…').
    Join each numbered entry into one line: '1. PubMed – Title https://…'."""
    if not any(re.fullmatch(r"(•\s*)?\d{1,3}[.)]?", ln.strip()) for ln in lines):
        return lines
    out, cur = [], None
    for ln in lines:
        s = re.sub(r"^•\s*", "", ln.strip())
        if m := re.fullmatch(r"(\d{1,3})[.)]?", s):
            if cur:
                out.append(cur)
            cur = f"{m.group(1)}."
        elif cur is not None:
            s = re.sub(r"^[-–—]\s*", "", re.sub(r"(?i)^(view |read )?source\s*", "", s)).strip()
            if s:
                cur += (" " if cur.endswith(".") or s.startswith("http") else " – ") + s
        else:
            out.append(ln)
    if cur:
        out.append(cur)
    return out


def _clean(text):
    return re.sub(r"\s+", " ", text or "").strip()


class PageParser(HTMLParser):
    """Turns HTML into a flat list of text blocks: (kind, text, in_main) where kind is h1..h6, p, li or row
    (a table row, cells joined with ' | '). Page furniture (menus, footers, related products, ...) is skipped."""

    def __init__(self, skip_classes=True):
        super().__init__(convert_charrefs=True)
        self.skip_classes = skip_classes
        self.blocks, self.buf, self.stack = [], [], []  # stack: [tag, skipping, is_main]
        self.title, self.meta, self.jsonld = "", {}, []
        self._in_title = self._in_jsonld = False
        self._jsonbuf, self._row, self._cell = [], None, None
        self._icon_at = 0  # stack depth of an open icon-font element
        self._links = []  # open <a> tags: (href, buffer, start index)
        self.links = []   # (text, href) of external links with descriptive text, for reference lists
        self.category_links = []  # (slug, text, after the h1, after an h2) of /category/<slug> links

    def _end_link(self):
        """In-page links ('On this page' lists, 'Back to top') are dropped, except citation markers like [4].
        A generic link such as 'View Source' keeps its address, so references arrive with their URLs."""
        if not self._links:
            return
        href, buf, start = self._links.pop()
        if buf is not (self._cell if self._cell is not None else self.buf):
            return  # the block was flushed while the link was open
        text = _clean("".join(buf[start:]))
        if href.startswith("#") or href.lower().startswith("javascript:"):
            if not re.fullmatch(r"\[?\d{1,3}\]?", text):
                del buf[start:]
        elif re.match(r"^https?://", href) and re.fullmatch(LINK_KEEP_RE, text, re.IGNORECASE):
            buf.append(f" {href} ")
        elif re.match(r"^https?://", href) and len(text) >= 15 and len(self.links) < 400:
            self.links.append((text, href))

    def _skipping(self):
        return any(s[1] for s in self.stack)

    def _in_main(self):
        return any(s[2] for s in self.stack)

    def _kind(self):
        for tag, *_ in reversed(self.stack):
            if tag in ("h1", "h2", "h3", "h4", "h5", "h6", "li", "dt"):
                return "p" if tag == "dt" else tag
        return "p"

    def _flush(self, kind=None):
        text = _clean("".join(self.buf))
        self.buf = []
        if text and not self._skipping():
            self.blocks.append((kind or self._kind(), text, self._in_main()))

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "meta":
            key = (a.get("property") or a.get("name") or "").lower()
            if key in ("description", "og:description", "og:title", "og:site_name") and a.get("content"):
                self.meta.setdefault(key, _clean(a["content"]))
            return
        if tag == "title":
            self._in_title = True
        if tag == "script" and "ld+json" in (a.get("type") or "").lower():
            self._in_jsonld, self._jsonbuf = True, []
        cls = a.get("class") or ""
        if tag == "img":  # an emoji drawn as an image (<img class="emoji" alt="✅">)
            alt = (a.get("alt") or "").strip()
            if alt and len(alt) <= 4 and not alt.isascii() and not self._skipping():
                self._out().append(f"{alt} ")
        if tag in PAGE_VOID_TAGS:
            if tag in ("br", "hr") and self._cell is None:
                self._flush()
            elif tag == "br" and self._cell is not None:
                self._cell.append(" ")
            return
        if tag in PAGE_BLOCK_TAGS and self._cell is None:
            self._flush()
        elif self._cell is not None and (tag in PAGE_BLOCK_TAGS or re.search(r"\b(block|flex)\b", cls)):
            self._cell.append(" ")  # "Daily SubQ<span class="block">Maintenance</span>" is two words, not "SubQMaintenance"
        if tag in ("i", "span") and not self._skipping():
            fa = next((icon_emoji(t[3:]) for t in cls.split() if t.startswith("fa-") and icon_emoji(t[3:])), None)
            if fa:  # Font Awesome: the icon is in the class name and the element is empty
                self._out().append(f"{fa} ")
            elif ICON_FONT_RE.search(cls):  # Material Icons / Symbols: the icon's name is the text
                self.stack.append([tag, True, False])
                self._icon_at = len(self.stack)
                return
        if tag == "a":
            buf = self._cell if self._cell is not None else self.buf
            self._links.append((a.get("href") or "", buf, len(buf)))
            cm = re.search(r"/categor(?:y|ies)/([a-z0-9-]+)/?$", (a.get("href") or "").split("?")[0], re.IGNORECASE)
            if cm:
                kinds = {k for k, _, _ in self.blocks}
                self.category_links.append((cm.group(1).lower(), "h1" in kinds, "h2" in kinds))
        furniture = self.skip_classes and tag not in ("html", "body") and \
            bool(PAGE_SKIP_CLASS_RE.search(f"{a.get('class') or ''} {a.get('id') or ''}"))
        structural = tag in PAGE_SKIP_TAGS
        if tag in ("header", "footer") and any(s[0] in ("main", "article", "section") for s in self.stack):
            structural = False  # a section's own header holds its heading ("03 Supplies Needed")
        skip = structural or furniture \
            or a.get("hidden") is not None or a.get("aria-hidden") == "true" or a.get("role") == "navigation"
        # class words like "menu" also appear on product content wrappers; never skip <main>/<article> themselves
        if tag in ("main", "article") or (a.get("role") == "main"):
            skip = tag in PAGE_SKIP_TAGS
        self.stack.append([tag, skip, tag in ("main", "article") or a.get("role") == "main"])
        if tag == "tr":
            self._row = []
        elif tag in ("td", "th") and self._row is not None:
            self._cell = []

    def handle_endtag(self, tag):
        if tag == "a":
            self._end_link()
        if tag == "title":
            self._in_title = False
        if tag == "script" and self._in_jsonld:
            self._in_jsonld = False
            try:
                self.jsonld.append(json.loads("".join(self._jsonbuf)))
            except ValueError:
                pass
        if tag in ("td", "th") and self._cell is not None:
            if self._row is not None:
                self._row.append(_clean("".join(self._cell)))
            self._cell = None
        elif tag == "tr" and self._row is not None:
            cells = [c for c in self._row if c]
            if cells and not self._skipping():
                self.blocks.append(("row", " | ".join(cells), self._in_main()))
            self._row = None
        elif tag in PAGE_BLOCK_TAGS and self._cell is None:
            self._flush()
        if tag in PAGE_VOID_TAGS:
            return
        for i in range(len(self.stack) - 1, -1, -1):  # tolerate unclosed tags
            if self.stack[i][0] == tag:
                del self.stack[i:]
                break
        if self._icon_at > len(self.stack):
            self._icon_at = 0

    def _out(self):
        return self._cell if self._cell is not None else self.buf

    def handle_data(self, data):
        if self._in_title:
            self.title += data
        elif self._in_jsonld:
            self._jsonbuf.append(data)
        elif self._icon_at and len(self.stack) == self._icon_at:
            if not any(s[1] for s in self.stack[:-1]) and (emoji := icon_emoji(data.strip())):
                self._out().append(f"{emoji} ")  # 'warning' -> ⚠️; menu, arrow and cart icons are dropped
        elif self._skipping():
            return
        elif self._cell is not None:
            self._cell.append(data)
        else:
            self.buf.append(data)

    def close(self):
        super().close()
        self._flush()


def text_blocks(text):
    """Pasted text -> the same block list. A heading is a '#' line, or a short line without closing punctuation
    that is followed by longer text; tab-separated lines (copied tables) become rows."""
    lines = [ln.rstrip() for ln in text.replace("\r\n", "\n").replace("\r", "\n").split("\n")]
    out = []
    nonempty = [i for i, ln in enumerate(lines) if ln.strip()]
    bullet = re.compile(r"^([•·▪●◦\-*–]|\d+[.)])\s+")
    label_value = re.compile(r"^[^:]{1,40}:\s*\S")
    for n, i in enumerate(nonempty):
        raw = lines[i]
        s = _clean(raw)
        nxt_raw = lines[nonempty[n + 1]] if n + 1 < len(nonempty) else ""
        nxt = _clean(nxt_raw)
        short = len(s) <= 80 and len(s.split()) <= 12 and not re.search(r"[.!,;]$", s) and not label_value.match(s)
        if n == 0 and short and not bullet.match(s) and "\t" not in raw.strip():
            out.append(("h1", s, True))  # the page title
        elif m := re.match(r"^(#{1,6})\s+(.+)", s):
            out.append((f"h{len(m.group(1))}", m.group(2).strip("# "), True))
        elif "\t" in raw.strip():
            out.append(("row", " | ".join(_clean(c) for c in raw.split("\t") if c.strip()), True))
        elif bullet.match(s):
            out.append(("li", bullet.sub("", s), True))
        elif short and nxt and (len(nxt) > len(s) + 15 or bullet.match(nxt) or "\t" in nxt_raw.strip()
                                or label_value.match(nxt)):
            out.append(("h3", s.rstrip(":"), True))
        else:
            out.append(("p", s, True))
    return out


def _jsonld_items(data):
    if isinstance(data, list):
        for d in data:
            yield from _jsonld_items(d)
    elif isinstance(data, dict):
        if "@graph" in data:
            yield from _jsonld_items(data["@graph"])
        yield data


def _section_kind(heading):
    for kind, rx in PAGE_KIND_RES:
        if rx.search(heading):
            return kind
    return "other"


# A subsection inherits these kinds from an enclosing heading ("How to Reconstitute › Step-by-Step Protocol").
PAGE_STRONG_KINDS = ("references", "regulatory", "half_life", "reconstitution", "storage", "dosage", "benefits",
                     "side_effects", "results", "stacking", "lifestyle")
PAGE_FAQ_RE = re.compile(r"faq|frequently asked|questions", re.IGNORECASE)


def build_sections(blocks, links=()):
    """Group blocks under their headings. A heading with no text of its own is folded into the title of the
    subsections that follow it ('How to Reconstitute › Storage'). The page title (h1) is not repeated in titles."""
    sections, parents, cur = [], {}, None
    for kind, text, _ in blocks:
        if kind.startswith("h") and kind[1:].isdigit():
            level = int(kind[1:])
            parents = {lv: h for lv, h in parents.items() if lv < level}
            cur = {"heading": text, "ancestors": [parents[lv] for lv in sorted(parents) if lv > 1], "lines": []}
            parents[level] = text
            sections.append(cur)
            continue
        if cur is None:
            cur = {"heading": "", "ancestors": [], "lines": []}
            sections.append(cur)
        if PAGE_JUNK_LINE_RE.match(text.strip(" •")):
            continue
        line = f"• {text}" if kind == "li" else text
        if not cur["lines"] or cur["lines"][-1] != line:
            cur["lines"].append(line)
    out = []
    for s in sections:
        heading, ancestors = s["heading"].strip(), s["ancestors"]
        if any(PAGE_KIND_RES[0][1].search(h) for h in [heading, *ancestors] if h):  # references
            s["lines"] = merge_reference_lines(s["lines"])
            for i, ln in enumerate(s["lines"]):  # a reference whose title is the link: keep its address
                if "http" not in ln:
                    url = next((u for t, u in links if t in ln), None)
                    if url:
                        s["lines"][i] = f"{ln} {url}"
        text = "\n".join(s["lines"]).strip()
        if not text or any(PAGE_JUNK_HEADINGS.match(h.strip()) for h in [heading, *ancestors] if h):
            continue
        if not heading and len(text) < 120:
            continue  # stray text before the first heading (prices, buttons)
        if len(text) > PAGE_SECTION_CHARS:
            text = text[:PAGE_SECTION_CHARS].rsplit(" ", 1)[0] + " …"
        title = f"{ancestors[-1]} › {heading}" if ancestors and heading else (heading or "Introduction")
        own = kind = _section_kind(heading)
        in_faq = any(PAGE_FAQ_RE.search(a) for a in ancestors)
        if kind not in PAGE_STRONG_KINDS:
            inherited = [k for k in map(_section_kind, reversed(ancestors)) if k in PAGE_STRONG_KINDS]
            if inherited:
                kind = inherited[0]
            elif in_faq or kind == "other" and ancestors:
                kind = "faq" if in_faq else _section_kind(ancestors[-1])
        root = ancestors[0] if ancestors else heading
        # Fold a subsection into the section before it when both sit under the same top heading and it doesn't
        # name a different topic ("Reconstitution Guide › Wipe both stoppers", all FAQ questions). Its heading
        # stays as a '## ' line, which the compound page shows as a subheading.
        prev = out[-1] if out else None
        if (ancestors and prev and prev["_root"] == root and (in_faq or kind == prev["kind"] or own in ("other", "faq"))
                and len(prev["text"]) + len(text) < 2 * PAGE_SECTION_CHARS):
            if prev["heading"] != root and not any(o["heading"] == root for o in out):
                # first child of a heading that had no text of its own: the section takes the top heading
                prev["text"] = f"## {prev['_own']}\n{prev['text']}"
                prev["heading"] = root
                if in_faq:
                    prev["kind"] = "faq"
            prev["text"] += f"\n\n## {heading}\n{text}"
            continue
        out.append({"heading": title, "kind": kind, "text": text, "_root": root, "_own": heading})
        if len(out) >= PAGE_MAX_SECTIONS:
            break
    for s in out:
        del s["_root"], s["_own"]
    return out


def extract_facts(blocks):
    """'Molecular formula: C12H…', 'Purity | 98%', ... -> [{key, label, value}], first value per key."""
    facts, seen = [], set()
    for n, (kind, text, _) in enumerate(blocks):
        if kind.startswith("h"):
            continue
        nxt = blocks[n + 1] if n + 1 < len(blocks) else None
        # a label on its own line with the value on the next ("Vial contents" / "10 mg Adamax")
        if (":" not in text and len(text) <= 40 and nxt and not nxt[0].startswith("h") and len(nxt[1]) <= 80
                and ":" not in nxt[1] and any(rx.match(text) for _, rx in PAGE_FACT_RES)):
            text = f"{text}: {nxt[1]}"
        # "Route: Subcutaneous | Frequency: Once daily" is two facts (a table row's " | " separates label and value)
        for part in re.split(r"\s+[•·]\s+" if kind == "row" or text.count(":") < 2 else r"\s+[•·|]\s+", text):
            if kind == "row" and part.count(" | ") == 1:
                label, value = part.split(" | ")
            elif ":" in part:
                label, value = part.split(":", 1)
            else:
                continue
            label, value = label.strip(" •*-"), value.strip()
            if not value or len(label) > 40 or len(value) > 300:
                continue
            for key, rx in PAGE_FACT_RES:
                if key in ("vial", "water", "weight", "cas", "purity", "typical_dose") and not re.search(r"\d", value):
                    continue  # a form label with only its unit ("Vial amount: mg")
                if rx.match(label) and (key, value.lower()) not in seen:
                    seen.add((key, value.lower()))
                    if key not in {f["key"] for f in facts} or key == "synonyms":
                        facts.append({"key": key, "label": label, "value": value})
                    break
    for f in facts:
        if f["key"] == "weight":
            m = re.search(r"\d[\d,]*(?:\.\d+)?", f["value"])
            f["number"] = parse_number(m.group(0)) if m else None
        if f["key"] == "formula":
            f["value"] = re.sub(r"\s+", "", f["value"]) if re.fullmatch(r"[A-Za-z0-9\s₀-₉]+", f["value"]) else f["value"]
        if f["key"] == "vial" and (m := re.search(r"(\d+(?:\.\d+)?)\s*(mg|iu)\b", f["value"], re.IGNORECASE)):
            f["number"], f["unit"] = float(m.group(1)), m.group(2).lower()
        if f["key"] == "water" and (m := re.search(r"(\d+(?:\.\d+)?)\s*(ml|cc)\b", f["value"], re.IGNORECASE)):
            f["number"] = float(m.group(1))
        if f["key"] == "synonyms":
            f["names"] = [n.strip(" .") for n in re.split(r"[,;/]| or ", f["value"]) if 1 < len(n.strip(" .")) <= 40][:15]
        if f["key"] == "typical_dose":
            f["value"] = _short(f["value"], 80)
        if f["key"] == "administration":  # -> the routes it names
            f.update(key="routes", label="Routes", routes=[code for code, pat in ROUTE_WORDS if re.search(pat, f["value"], re.IGNORECASE)])
            f["value"] = ", ".join(f["routes"])
        if f["key"] == "category":
            f.update(key="categories", codes=category_codes(f["value"]))
    return [f for f in facts if not (f["key"] == "routes" and not f.get("routes"))
            and not (f["key"] == "typical_frequency" and not (FREQ_LINE_RE.search(f["value"]) or CHART_FREQ_RE.search(f["value"])))]


CHART_DOSE_RE = re.compile(r"(\d+(?:[.,]\d+)?)\s*(mcg|µg|ug|mg|iu)\b", re.IGNORECASE)
CHART_PERIOD_RE = re.compile(r"\b(weeks?|wks?|phase|days?|months?|step|stage)\b|^\s*\d+\s*(?:[-–]|to)\s*\d+\s*$", re.IGNORECASE)
CHART_FREQ_RE = re.compile(r"daily|weekly|nightly|twice|once|times|\d\s*x\b|x\s*/|per (day|week)|every|/day|/week|bid|tid|eod|"
                           r"\b(am|pm)\b|morning|evening|bedtime",
                           re.IGNORECASE)


# -- dose lines -------------------------------------------------------------------
# A dose written as a sentence rather than a table: "200-800 mcg subcutaneous daily or 500-1000 mcg oral daily",
# "1-2.4 mg weekly (after titration)". Each becomes suggested baseline chart rows (added, never replacing a chart).
DOSE_LINE_RE = re.compile(r"(\d[\d,]*(?:\.\d+)?)(?:\s*(?:-|–|to)\s*(\d[\d,]*(?:\.\d+)?))?\s*"
                        r"(mcg|µg|mg|iu|units?|ml|nmol/kg|%)(?![a-z])", re.IGNORECASE)
FREQ_LINE_RE = re.compile(
    r"\d+(?:\s*-\s*\d+)?\s*x\s*(?:daily|weekly|monthly|yearly|per (?:day|week))|"
    r"(?:once|twice)\s+(?:daily|weekly|monthly|a day|a week)|every\s+\d+\s+(?:days|weeks)|every other day|"
    r"\bdaily\b|\bweekly\b|\bmonthly\b|per (?:session|injection|dose|spray)|before bed|"
    r"\d+\+?\s*min(?:utes)? before [a-z]+|pre/post workout|post-workout", re.IGNORECASE)
DOSE_DURATION_RE = re.compile(r"for\s+(\d+(?:\s*-\s*\d+)?)\s*(days|weeks|months)|(\d+(?:\s*-\s*\d+)?)[- ](day|week)s?\s+(?:cycles?|courses?)",
                            re.IGNORECASE)


def dose_line_rows(line, label="", source=""):
    """One dosage line ("200-800 mcg subcutaneous daily or 500-1000 mcg oral daily") -> chart rows, one per route /
    clause. Lines without a dose (research only...) give none. source: the site, quoted in each row's notes."""
    evidence = "anecdotal" if re.search(r"user[- ]reported|anecdotal", line, re.IGNORECASE) else \
        "clinical" if re.search(r"\bphase\s*\d|clinical (trial|anemia|dosing)|\bfda\b", line, re.IGNORECASE) else "protocol"
    clauses = re.split(r"\.\s+(?=[A-Z])|;\s*|\s+or\s+(?=\d|[A-Z][\w/ ()-]{1,30}:)|,?\s+then\s+(?=\d)", line)
    rows = []
    for clause in clauses:
        clause = clause.strip(" .")
        m = DOSE_LINE_RE.search(clause)
        if not m:
            continue
        unit = {"mcg": "mcg", "µg": "mcg", "mg": "mg", "iu": "iu", "unit": "iu", "units": "iu", "ml": "ml"}.get(m.group(3).lower())
        lead = re.match(r"^([A-Za-z][\w/ ()-]{1,30}):\s*", clause)
        # the route named first wins ("oral or sublingual" is oral)
        hits = [(m2.start(), code) for code, pat in ROUTE_WORDS for m2 in [re.search(pat, clause, re.IGNORECASE)] if m2]
        route = min(hits)[1] if hits else None
        freq = FREQ_LINE_RE.search(clause)
        dur = DOSE_DURATION_RE.search(clause)
        weeks = label or (f"{re.sub(r'\s+', '', dur.group(1) or dur.group(3))} {(dur.group(2) or dur.group(4) + 's').lower()}" if dur else "")
        if not weeks and re.search(r"\(loading\)", clause, re.IGNORECASE):
            weeks = "Loading"
        elif not weeks and rows and re.search(r"then\s*$", line[:line.find(clause)].strip() or "", re.IGNORECASE):
            weeks = "Maintenance"
            route = route or rows[-1]["route"]  # "… subcutaneous … then 2-5 mg every 2 weeks" stays subcutaneous
        low = parse_number(m.group(1).replace(",", ""))
        rng = f"range {m.group(1)}–{m.group(2)} {m.group(3)}" if m.group(2) else ""
        rows.append({"weeks": weeks[:40], "dose": low if unit else None, "unit": unit or "mcg",
                     "route": route or "", "frequency": (freq.group(0) if freq else "")[:80], "evidence": evidence,
                     "notes": _short(" · ".join(x for x in (rng, f"{source}: {clause}" if source else clause) if x), 300)})
    return rows


def sched_frequency(text):
    """A schedule cell ("Daily SubQ Maintenance", "AM + PM SubQ Standard") -> its frequency: the frequency words, or
    what comes before the route."""
    m = FREQ_LINE_RE.search(text)
    if m:
        return m.group(0)
    cut = min((r.start() for _, pat in ROUTE_WORDS for r in [re.search(pat, text, re.IGNORECASE)] if r), default=len(text))
    return (text[:cut].strip(" ,;") or text)[:40]


DOSE_SECTION_RE = re.compile(r"\bdos(e|es|age|ages|ing)\b", re.IGNORECASE)
MAX_DOSE_LINE_ROWS = 8


def dose_line_chart(sections, facts, source):
    """Dose lines in a page's dosage sections -> (chart rows, the first such line). Used when the page has no dosing
    table. A line needs a dose and a frequency or route; syringe-unit conversions are skipped. A short label on the line
    before ("Common dose", "Range") names the row; the page's one route fills rows that name none."""
    routes = next((f["routes"] for f in facts if f["key"] == "routes"), [])
    only_route = routes[0] if len(routes) == 1 else ""
    rows, seen, first = [], set(), ""
    for sec in sections:
        if sec.get("kind") != "dosage" and not DOSE_SECTION_RE.search(sec.get("heading") or ""):
            continue
        lines = [ln.strip(" •●*-–") for ln in sec["text"].split("\n")]
        for n, line in enumerate(lines):
            if not line or len(line) > 220 or not DOSE_LINE_RE.search(line) or re.search(r"u-?100|syringe|\bper ml\b|/ml", line, re.IGNORECASE):
                continue
            if not (FREQ_LINE_RE.search(line) or any(re.search(pat, line, re.IGNORECASE) for _, pat in ROUTE_WORDS)):
                continue
            prev = lines[n - 1] if n else ""
            label = prev if prev and len(prev) <= 30 and not re.search(r"\d", prev) and not prev.startswith("#") else ""
            for row in dose_line_rows(line, label, source):
                if not row["route"] and only_route:
                    row["route"] = only_route
                key = (row["dose"], row["unit"], row["route"], row["frequency"].lower())
                if row["dose"] is None or key in seen:
                    continue
                seen.add(key)
                rows.append(row)
                first = first or line
            if len(rows) >= MAX_DOSE_LINE_ROWS:
                return rows[:MAX_DOSE_LINE_ROWS], first
    return rows, first


def extract_chart(blocks):
    """Table rows that read like a dosing schedule (a period cell such as 'Weeks 1–4' and a dose such as
    '250 mcg') -> dosage chart rows. Returns the longest run of such rows, or []."""
    runs, run, header = [], [], None
    for kind, text, _ in blocks:
        if kind != "row":
            if run:
                runs.append(run)
            run, header = [], None
            continue
        cells = [c.strip() for c in text.split(" | ")]
        dose_i = next((i for i, c in enumerate(cells) if CHART_DOSE_RE.search(c)), None)
        if dose_i is None:
            if any(CHART_PERIOD_RE.search(c) or re.search(r"schedule|frequency|how often|timing", c, re.IGNORECASE) for c in cells):
                header = cells  # e.g. Week | Daily dose | Units, or Dose | Syringe units | Schedule
            continue
        period_i = next((i for i, c in enumerate(cells) if i != dose_i and CHART_PERIOD_RE.search(c)), None)
        if period_i is None and header:
            period_i = next((i for i, h in enumerate(header) if CHART_PERIOD_RE.search(h) and i != dose_i), None)
        # a table without weeks counts when its header has a Schedule / Frequency column (not a list of studies)
        sched_i = next((i for i, h in enumerate(header or []) if i != dose_i and i < len(cells)
                        and re.search(r"schedule|frequency|how often|timing", h, re.IGNORECASE)), None)
        if period_i is None and sched_i is None:
            continue  # neither a period nor a schedule: a conversion or price table
        if period_i is None:  # Dose | … | Schedule ("Daily SubQ"): no period, the schedule cell gives frequency and route
            m = CHART_DOSE_RE.search(cells[dose_i])
            sched = cells[sched_i]
            row = {"weeks": "", "dose": parse_number(m.group(1).replace(",", ".")), "unit": CHART_UNITS.get(m.group(2).lower()),
                   "frequency": sched_frequency(sched),
                   "notes": " · ".join(c for i, c in enumerate(cells) if i != dose_i)[:300]}
            route = find_route(sched)
            if route:
                row["route"] = route
            run.append(row)
            continue
        m = CHART_DOSE_RE.search(cells[dose_i])
        freq = next((c for i, c in enumerate(cells) if i not in (dose_i, period_i) and CHART_FREQ_RE.search(c)), "")
        if not freq and header and CHART_FREQ_RE.search(header[dose_i] if dose_i < len(header) else ""):
            freq = re.sub(r"\s*dose\s*", "", header[dose_i], flags=re.IGNORECASE).strip()  # "Daily Dose" -> "Daily"
        if not freq and CHART_FREQ_RE.search(cells[period_i]):  # "Weekly (start dose) Weeks 1-4"
            fm = FREQ_LINE_RE.search(cells[period_i]) or CHART_FREQ_RE.search(cells[period_i])
            freq = fm.group(0)
        rest = [c for i, c in enumerate(cells) if i not in (dose_i, period_i) and c != freq]
        row = {"weeks": cells[period_i][:40], "dose": parse_number(m.group(1).replace(",", ".")),
               "unit": CHART_UNITS.get(m.group(2).lower()), "frequency": freq[:80], "notes": " · ".join(rest)[:300]}
        route = find_route(text)
        if route:
            row["route"] = route
        run.append(row)
    if run:
        runs.append(run)
    return max(runs, key=len) if runs else []


def woo_product(page_url):
    """WooCommerce shops publish a public product API; its dosage options make a good 'Vial sizes' line."""
    u = urlparse(page_url)
    m = re.search(r"/product/([^/?#]+)/?$", u.path)
    if not m:
        return None
    api_url = f"{u.scheme}://{u.netloc}/wp-json/wc/store/v1/products?slug={quote(m.group(1))}"
    try:
        check_public_url(api_url)
        req = urllib.request.Request(api_url, headers={"User-Agent": PAGE_UA, "Accept": "application/json"})
        with urllib.request.build_opener(_NoInternalRedirects).open(req, timeout=10) as r:
            items = json.loads(r.read(PAGE_MAX_BYTES).decode("utf-8", "replace"))
        p = items[0] if isinstance(items, list) and items else None
    except (urllib.error.URLError, TimeoutError, OSError, ValueError, KeyError, IndexError):
        return None
    if not isinstance(p, dict):
        return None
    options = []
    for att in p.get("attributes") or []:
        values = [unescape(t["name"]) for t in att.get("terms") or [] if t.get("name")]
        if values:
            options.append({"name": att.get("name") or "Option", "values": values,
                            "amounts": all(AMOUNT_RE.match(v) for v in values)})
    return {"name": unescape(_clean(p.get("name"))), "categories": [unescape(c["name"]) for c in p.get("categories") or [] if c.get("name")],
            "options": options}


# Sites whose terms of use forbid automated access to (or republishing of) their content. Read page declines them;
# their text can still be pasted by hand, and is then flagged so it is reworded before it is shared.
RESTRICTED_SITES = {
    "peptidedosages.com": "its terms forbid automated tools and republishing its dosage protocols without written authorization",
    "peptideinitiative.com": "its terms forbid scraping and reproducing its content without written consent",
}


def restricted_site(url):
    """(domain, reason) when a page address belongs to a restricted site, else None."""
    host = (urlparse(url if "://" in (url or "") else f"https://{url or ''}").hostname or "").lower().removeprefix("www.")
    return next(((d, why) for d, why in RESTRICTED_SITES.items() if host == d or host.endswith("." + d)), None)


def page_import(url=None, text=None, source=""):
    """Read a page (or pasted text / HTML) into sections, facts and half-life suggestions for the compound form.
    source: for pasted text, the address it was copied from (cited, and checked against RESTRICTED_SITES)."""
    warnings, woo, final, title, site, description = [], None, None, "", "", ""
    blocked = restricted_site(url) if url else None
    if blocked:
        raise ValueError(f"{blocked[0]} isn't read automatically: {blocked[1]}. Open the page in your browser, copy its "
                         "text and use Paste text (put the address in “Copied from” so it is cited).")
    if url:
        final, html, ctype = fetch_page(url)
        is_html = "html" in ctype or "xml" in ctype or bool(re.search(r"<(html|body|p|div)\b", html[:5000], re.IGNORECASE))
    else:
        html = str(text or "")
        if not html.strip():
            raise ValueError("Paste the page's text first")
        if len(html) > PAGE_MAX_BYTES:
            html = html[:PAGE_MAX_BYTES]
        is_html = bool(re.match(r"\s*<", html)) and bool(re.search(r"</(p|div|h\d|li|td)>", html, re.IGNORECASE))
    jsonld, links = [], []
    if is_html:
        try:
            parser = PageParser()
            parser.feed(html)
            parser.close()
            if sum(len(t) for _, t, _ in parser.blocks) < 300:  # the class filter hid the content wrapper; retry without it
                parser = PageParser(skip_classes=False)
                parser.feed(html)
                parser.close()
        except Exception as exc:  # html.parser is lenient; anything raised here is a malformed page
            raise ValueError(f"Could not read that page: {exc}") from exc
        blocks = parser.blocks
        main_chars = sum(len(t) for _, t, m in blocks if m)
        if main_chars > 500:
            blocks = [b for b in blocks if b[2]]
        title = parser.meta.get("og:title") or _clean(parser.title)
        site = parser.meta.get("og:site_name", "")
        description = parser.meta.get("og:description") or parser.meta.get("description", "")
        jsonld, links = parser.jsonld, parser.links
    else:
        blocks = text_blocks(html)
        title = next((t for k, t, _ in blocks if k in ("h1", "h2")), "")
    facts_extra = []
    for item in _jsonld_items(jsonld):
        types = item.get("@type")
        types = types if isinstance(types, list) else [types]
        if not any(t in ("Product", "Drug", "ChemicalSubstance", "MolecularEntity", "MedicalEntity") for t in types):
            continue
        if item.get("description") and isinstance(item["description"], str):
            blocks = [("h2", "Product description (structured data)", True), ("p", _clean(item["description"]), True)] + blocks
        for key, field in (("formula", "molecularFormula"), ("weight", "molecularWeight"), ("synonyms", "alternateName")):
            v = item.get(field)
            if v:
                facts_extra.append(f"{field}: {', '.join(v) if isinstance(v, list) else v}")
    if facts_extra:
        blocks = blocks + [("p", f, True) for f in facts_extra]
    sections = build_sections(blocks, links)
    facts = extract_facts(blocks)
    cats = list(dict.fromkeys(slug for slug, after_h1, after_h2 in (parser.category_links if is_html else [])
                              if after_h1 and not after_h2))  # tags under the page title, not the site menu
    if cats and not any(f["key"] == "categories" for f in facts):
        facts.append({"key": "categories", "label": "Research categories",
                      "value": ", ".join(c.replace("-", " ").title() for c in cats), "codes": category_codes(", ".join(cats))})
    # half-life: from the page's own sections (not related-product cards), plus a "Half-life" fact
    hl_texts = [f"{s['heading']}: {s['text']}" for s in sections
                if re.search(r"half[- ]?li(fe|ves)|t\s*1/2|t½", f"{s['heading']} {s['text']}", re.IGNORECASE)]
    hl_texts += [f"Half-life: {f['value']}" for f in facts if f["key"] == "half_life"]
    chart, chart_mode = extract_chart(blocks), None
    routes_fact = next((f for f in facts if f["key"] == "routes"), None)
    if routes_fact and len(routes_fact["routes"]) == 1:  # the page's one route, for table rows that name none
        for row in chart:
            row.setdefault("route", routes_fact["routes"][0])
    if not chart:  # no dosing table: dose lines in the dosage sections become baseline rows
        where = final or url or source  # for pasted text, the address it was copied from
        chart, first_line = dose_line_chart(sections, facts, recipe_host(where) if where else "page")
        if chart:
            chart_mode = "append"
            dm = DOSE_LINE_RE.search(first_line)
            if dm and not any(f["key"] == "typical_dose" for f in facts):
                facts.append({"key": "typical_dose", "label": "Typical dose", "value": _short(first_line[:dm.end()].split(":")[-1].strip(), 80)})
            fm = FREQ_LINE_RE.search(first_line)
            if fm and not any(f["key"] == "typical_frequency" for f in facts):
                facts.append({"key": "typical_frequency", "label": "Frequency", "value": fm.group(0)})
            rts = list(dict.fromkeys(r["route"] for r in chart if r.get("route")))
            if rts and not any(f["key"] == "routes" for f in facts):
                facts.append({"key": "routes", "label": "Routes", "value": ", ".join(rts), "routes": rts})
    if chart and not any(f["key"] == "typical_dose" for f in facts):  # the page states none: the chart's range
        doses = [r["dose"] for r in chart if r.get("dose") is not None and r.get("unit") == chart[0].get("unit")]
        if doses:
            lo, hi, unit = min(doses), max(doses), chart[0].get("unit") or ""
            facts.append({"key": "typical_dose", "label": "Typical dose",
                          "value": f"{lo:g}–{hi:g} {unit}" if hi != lo else f"{lo:g} {unit}"})
    if chart and not any(f["key"] == "typical_frequency" for f in facts):
        freqs = [r["frequency"] for r in chart if r.get("frequency")]
        if freqs:
            facts.append({"key": "typical_frequency", "label": "Frequency", "value": max(set(freqs), key=freqs.count)})
    if final and is_html and re.search(r"woocommerce", html, re.IGNORECASE):
        woo = woo_product(final)
    if not sections:
        warnings.append("No readable sections were found. The page may be built with JavaScript; use Paste text instead.")
    elif url and sum(len(s["text"]) for s in sections) < 400:
        warnings.append("Very little text was found. If the page looks fuller in your browser, use Paste text instead.")
    restricted = ""
    source = _short(source, 500)
    if not url and source:  # pasted by hand: cite where it came from
        final = source if "://" in source else f"https://{source}"
        hit = restricted_site(final)
        if hit:
            restricted = hit[0]
            warnings.append(f"Pasted from {hit[0]}: {hit[1]}. Keep it for your own reference and reword it (or keep only the "
                            "numbers) before sharing it, for example in an exported compound file. Its References line is marked.")
    return {"url": final, "title": title[:200], "site": site or (urlparse(final).hostname or "").removeprefix("www.") if final else site,
            "description": description[:1000], "sections": sections, "facts": facts, "chart": chart, "chart_mode": chart_mode,
            "half_life_candidates": half_life_candidates(hl_texts, near=True), "woo": woo, "warnings": warnings,
            "read_on": date.today().isoformat(), "restricted": restricted}

def to_mg(amount, unit):
    if amount is None:
        return None, unit
    u = (unit or "").lower()
    if u == "mcg":
        return amount / 1000.0, "mg"
    if u == "g":
        return amount * 1000.0, "mg"
    return amount, (u or "mg")


def protocol_due(p, day):
    if not p["active"]:
        return False
    start = date.fromisoformat(p["start_date"]) if p["start_date"] else None
    end = date.fromisoformat(p["end_date"]) if p["end_date"] else None
    if (start and day < start) or (end and day > end):
        return False
    freq = p["frequency"] or "daily"
    if freq == "every_n_days":
        interval = max(1, p["interval_days"] or 1)
        return ((day - (start or day)).days % interval) == 0
    if freq == "weekly_days":
        days = {d.strip() for d in (p["days_of_week"] or "").split(",") if d.strip()}
        return str(day.weekday()) in days
    return True


def today_schedule(conn, day=None):
    day = day or date.today()
    items = []
    for p in conn.execute("SELECT * FROM protocols WHERE active = 1 ORDER BY time_of_day, compound"):
        if not protocol_due(p, day):
            continue
        taken = conn.execute(
            "SELECT COUNT(*) FROM doses WHERE protocol_id = ? AND substr(taken_at, 1, 10) = ?",
            (p["id"], day.isoformat())).fetchone()[0]
        items.append({**dict(p), "taken_today": taken, "expected_today": p["times_per_day"] or 1})
    return items


def active_levels(conn, hours):
    """Estimated amount remaining per compound, assuming each dose decays exponentially by its half-life.
    This is a rough single-compartment estimate, not a pharmacokinetic model."""
    now = datetime.now()
    start = now - timedelta(hours=hours)
    half_lives = {}
    for r in conn.execute("SELECT name, aliases, half_life_hours FROM compounds WHERE half_life_hours > 0"):
        for k in compound_keys(r):
            half_lives.setdefault(k, r["half_life_hours"])
    series = {}
    if not half_lives:
        return {"start": start.isoformat(timespec="minutes"), "end": now.isoformat(timespec="minutes"),
                "series": [], "missing_half_life": []}
    lookback = start - timedelta(hours=max(half_lives.values()) * 6)
    doses = conn.execute("SELECT taken_at, compound, amount, unit FROM doses WHERE taken_at >= ? AND taken_at <= ?",
                         (lookback.isoformat(timespec="minutes"), now.isoformat(timespec="minutes"))).fetchall()
    missing = set()
    for d in doses:
        hl = half_lives.get(norm_key(d["compound"]))
        if not hl:
            missing.add(d["compound"])
            continue
        amt, unit = to_mg(d["amount"], d["unit"])
        if amt is None:
            continue
        key = (d["compound"].strip(), unit)
        series.setdefault(key, {"half_life": hl, "doses": []})["doses"].append(
            (datetime.fromisoformat(d["taken_at"]), amt))
    steps = 72
    out = []
    for (name, unit), info in sorted(series.items()):
        points = []
        for i in range(steps + 1):
            t = start + (now - start) * (i / steps)
            total = sum(a * 0.5 ** ((t - ts).total_seconds() / 3600 / info["half_life"])
                        for ts, a in info["doses"] if ts <= t)
            points.append([t.isoformat(timespec="minutes"), round(total, 4)])
        if any(v for _, v in points):
            out.append({"compound": name, "unit": unit, "half_life_hours": info["half_life"], "points": points})
    return {"start": start.isoformat(timespec="minutes"), "end": now.isoformat(timespec="minutes"),
            "series": out, "missing_half_life": sorted(m for m in missing if m)}


def summary(conn):
    today = date.today()
    per_unit = bool(get_setting(conn, "price_is_per_unit", False))
    spend_expr = "price * COALESCE(quantity, 1)" if per_unit else "price"
    one = lambda sql, *a: conn.execute(sql, a).fetchone()[0]

    spend_by_month = []
    first = today.replace(day=1)
    months = []
    for i in range(11, -1, -1):
        y, m = first.year, first.month - i
        while m <= 0:
            m += 12
            y -= 1
        months.append(f"{y:04d}-{m:02d}")
    rows = dict(conn.execute(
        f"SELECT substr(order_date, 1, 7), SUM({spend_expr}) FROM orders "
        "WHERE order_date >= ? GROUP BY 1", (months[0] + "-01",)).fetchall())
    spend_by_month = [{"month": m, "total": round(rows.get(m) or 0, 2)} for m in months]


    metrics = {}
    since = (today - timedelta(days=180)).isoformat()
    for r in conn.execute("SELECT kind, recorded_on, value, unit FROM metrics WHERE recorded_on >= ? "
                          "ORDER BY recorded_on", (since,)):
        metrics.setdefault(r["kind"], []).append({"date": r["recorded_on"], "value": r["value"], "unit": r["unit"]})

    return {
        "today": today.isoformat(),
        "db_path": STORE.path,
        "price_is_per_unit": per_unit,
        "counts": {
            "protocols_active": one("SELECT COUNT(*) FROM protocols WHERE active = 1"),
            "inventory_rows": one("SELECT COUNT(*) FROM inventory WHERE archived_at IS NULL"),
            "inventory_in_stock": one("SELECT COUNT(*) FROM inventory WHERE COALESCE(on_hand_count, 0) > 0 "
                                      "AND archived_at IS NULL"),
            "compounds_in_stock": one("SELECT COUNT(DISTINCT lower(item)) FROM inventory WHERE COALESCE(on_hand_count, 0) > 0 "
                                      "AND archived_at IS NULL"),
            "orders": one("SELECT COUNT(*) FROM orders"),
            # archived orders are done with: they leave these to-do counts (spending still includes them)
            "orders_archived": one("SELECT COUNT(*) FROM orders WHERE archived_at IS NOT NULL"),
            "orders_not_received": one("SELECT COUNT(*) FROM orders WHERE received = 0 AND product IS NOT NULL "
                                       "AND archived_at IS NULL"),
            "orders_no_coa": one("SELECT COUNT(*) FROM orders WHERE coa_recorded = 0 AND product IS NOT NULL "
                                 "AND archived_at IS NULL"),
            "orders_not_inventoried": one("SELECT COUNT(*) FROM orders WHERE received = 1 AND inventoried = 0 "
                                          "AND archived_at IS NULL"),
            "orders_unknown_price": one("SELECT COUNT(*) FROM orders WHERE price IS NULL AND product IS NOT NULL "
                                        "AND archived_at IS NULL"),
            "doses_7d": one("SELECT COUNT(*) FROM doses WHERE taken_at >= ?",
                            (datetime.now() - timedelta(days=7)).isoformat(timespec="minutes")),
        },
        "spend": {
            "all_time": round(one(f"SELECT COALESCE(SUM({spend_expr}), 0) FROM orders"), 2),
            "this_year": round(one(f"SELECT COALESCE(SUM({spend_expr}), 0) FROM orders WHERE order_date >= ?",
                                   f"{today.year}-01-01"), 2),
            "last_30_days": round(one(f"SELECT COALESCE(SUM({spend_expr}), 0) FROM orders WHERE order_date >= ?",
                                      (today - timedelta(days=30)).isoformat()), 2),
            "by_month": spend_by_month,
            "by_source": [dict(r) for r in conn.execute(
                f"SELECT COALESCE(source, '(none)') AS source, ROUND(SUM({spend_expr}), 2) AS total, COUNT(*) AS orders "
                "FROM orders WHERE price IS NOT NULL GROUP BY 1 ORDER BY total DESC LIMIT 8")],
        },
        "schedule": today_schedule(conn, today),
        "attention": {
            "not_received": [dict(r) for r in conn.execute(
                "SELECT id, order_date, product, dose_text, source, tracking FROM orders "
                "WHERE received = 0 AND product IS NOT NULL AND archived_at IS NULL ORDER BY order_date DESC LIMIT 8")],
            "not_inventoried": [dict(r) for r in conn.execute(
                "SELECT id, order_date, product, dose_text, source FROM orders "
                "WHERE received = 1 AND inventoried = 0 AND archived_at IS NULL ORDER BY order_date DESC LIMIT 8")],
            "ending_soon": buy_reminders(conn, today),
            "low_stock": [dict(r) for r in conn.execute(
                "SELECT id, item, strength, unit, on_hand_count, source FROM inventory "
                "WHERE on_hand_count IS NOT NULL AND on_hand_count <= 1 AND archived_at IS NULL "
                "ORDER BY on_hand_count, item LIMIT 8")],
        },
        "recent_doses": [dict(r) for r in conn.execute("SELECT * FROM doses ORDER BY taken_at DESC LIMIT 8")],
        "recent_notes": [dict(r) for r in conn.execute(f"SELECT * FROM journal_notes ORDER BY {ORDER_BY['journal_notes']} LIMIT 4")],
        "metrics": metrics,
    }


def order_number_for(conn, order_date, exclude_id=None):
    """The next free automatic order number for a date: PT-20260513-01, -02, ..."""
    day = (order_date or date.today().isoformat())[:10].replace("-", "")
    taken = {r[0] for r in conn.execute("SELECT order_number FROM orders WHERE order_number LIKE ? AND id IS NOT ?",
                                        (f"PT-{day}-%", exclude_id))}
    n = 1
    while f"PT-{day}-{n:02d}" in taken:
        n += 1
    return f"PT-{day}-{n:02d}"


def assign_order_numbers(conn):
    """Orders without a number get one (oldest first, so numbers follow the order they were entered)."""
    for r in conn.execute("SELECT id, order_date FROM orders WHERE TRIM(COALESCE(order_number, '')) = '' "
                          "ORDER BY order_date, id").fetchall():
        conn.execute("UPDATE orders SET order_number = ? WHERE id = ?", (order_number_for(conn, r["order_date"]), r["id"]))


def sync_order_flags(conn):
    """COA recorded and Inventoried are indicators, not choices: COA recorded when Test has an entry, Inventoried when
    an inventory row refers to the order."""
    conn.execute("UPDATE orders SET "
                 "coa_recorded = (TRIM(COALESCE(test1, '')) <> ''), "
                 "inventoried = EXISTS (SELECT 1 FROM inventory i WHERE i.order_id = orders.id)")


def check_order_number(conn, values, row_id):
    """Fills a blank order number and refuses one another order already has."""
    if "order_number" not in values and row_id:
        return
    number = (values.get("order_number") or "").strip()
    if not number:
        current = conn.execute("SELECT order_date FROM orders WHERE id = ?", (row_id,)).fetchone() if row_id else None
        values["order_number"] = order_number_for(conn, values.get("order_date") or (current and current["order_date"]),
                                                  row_id)
        return
    values["order_number"] = number
    other = conn.execute("SELECT id, order_date, product FROM orders WHERE order_number = ? COLLATE NOCASE AND id IS NOT ?",
                         (number, row_id)).fetchone()
    if other:
        raise ValueError(f"Order number {number} is already used by the {other['product'] or '?'} order of "
                         f"{other['order_date'] or 'unknown date'}. Order numbers must be unique.")


def compact_tests(values):
    """Test comes first: Second test is only kept when Test has an entry (and Third after Second), so entries move up
    to fill an empty box."""
    keys = ("test1", "test2", "test3")
    if not all(k in values for k in keys):
        return
    filled = [values[k] for k in keys if (values[k] or "").strip()]
    for k, v in zip(keys, filled + [None] * 3):
        values[k] = v


def check_inventory_order(conn, order_id, inv_id=None):
    """An order goes into inventory once. Refuses a second inventory row for the same order."""
    if not order_id:
        return
    if inv_id and conn.execute("SELECT 1 FROM inventory WHERE id = ? AND order_id = ?", (inv_id, order_id)).fetchone():
        return  # unchanged link: editing a row made before this check (an existing duplicate) still works
    o = conn.execute("SELECT order_number, product FROM orders WHERE id = ?", (order_id,)).fetchone()
    if not o:
        raise ValueError(f"No order with ID {order_id}")
    dup = conn.execute("SELECT id, item FROM inventory WHERE order_id = ? AND id IS NOT ? ORDER BY id",
                       (order_id, inv_id)).fetchone()
    if dup:
        raise ValueError(f"Order {o['order_number'] or order_id} ({o['product'] or '?'}) is already in inventory as "
                         f"{dup['item'] or '?'} (inventory row {dup['id']}). Edit that row instead.")


def order_to_inventory(conn, order_id):
    o = conn.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    if not o:
        raise LookupError("order not found")
    check_inventory_order(conn, order_id)
    per_pack, per_unit = parse_pack(o["pack_size"])  # 10x10: 10 strips per box, 10 pills per strip
    packs = o["quantity"] or 1
    count = per_pack * packs if per_pack else None  # vials, or strips
    on_hand_amount = dose_on_hand(count, per_unit, o["dose_amount"])
    cur = conn.execute(
        "INSERT INTO inventory (item, strength, unit, per_pack, packs, per_unit, used, on_hand_amount, on_hand_count, "
        "source, manufacturer, test1, test2, dop_exp, order_id) VALUES (?,?,?,?,?,?,0,?,?,?,?,?,?,?,?)",
        (o["product"], o["dose_amount"], o["dose_unit"], per_pack, packs, per_unit, on_hand_amount, count,
         o["source"], o["group_buy_source"], o["test1"], o["test2"], o["order_date"], o["id"]))
    sync_order_flags(conn)
    conn.commit()
    return cur.lastrowid


ARCHIVABLE = {"orders": "order", "inventory": "inventory item"}


def archive_row(conn, table, row_id, archived):
    """Archive (or restore) an order or inventory item. Archived rows leave their tab and the dashboard's counts and
    lists (orders still count in spending); Settings lists them."""
    cur = conn.execute(f"UPDATE {table} SET archived_at = ? WHERE id = ?",
                       (datetime.now().isoformat(timespec="seconds") if archived else None, row_id))
    if not cur.rowcount:
        raise LookupError(f"{ARCHIVABLE[table]} not found")
    conn.commit()


def archive_depleted(conn):
    """Archive every inventory item with nothing on hand. Returns how many."""
    n = conn.execute("UPDATE inventory SET archived_at = ? WHERE archived_at IS NULL AND COALESCE(on_hand_count, 0) <= 0",
                     (datetime.now().isoformat(timespec="seconds"),)).rowcount
    conn.commit()
    return n


def purge_rows(conn, table, row_id=None):
    """Delete archived rows for good: one (row_id), or every archived row of the table. Only archived rows can be
    purged. What pointed at them stays without the link (inventory from a purged order; protocols, doses and recons
    from a purged inventory item)."""
    if row_id is not None:
        row = conn.execute(f"SELECT archived_at FROM {table} WHERE id = ?", (row_id,)).fetchone()
        if not row:
            raise LookupError(f"{ARCHIVABLE[table]} not found")
        if not row["archived_at"]:
            raise ValueError(f"Only an archived {ARCHIVABLE[table]} can be purged. Archive it first.")
        n = conn.execute(f"DELETE FROM {table} WHERE id = ?", (row_id,)).rowcount
    else:
        n = conn.execute(f"DELETE FROM {table} WHERE archived_at IS NOT NULL").rowcount
    sync_order_flags(conn)  # a purged inventory item's order is no longer inventoried
    conn.commit()
    return n


def open_vial(conn, inv_id):
    """Pull one: a vial, or a strip when the row has pills per strip (its dose comes off the dose on hand)."""
    r = conn.execute("SELECT * FROM inventory WHERE id = ?", (inv_id,)).fetchone()
    if not r:
        raise LookupError("inventory item not found")
    if (r["on_hand_count"] or 0) <= 0:
        raise ValueError("Nothing on hand to open")
    amount = None
    if r["on_hand_amount"] is not None and r["strength"]:
        amount = max(0, r["on_hand_amount"] - r["strength"] * (r["per_unit"] or 1))
    conn.execute("UPDATE inventory SET used = COALESCE(used, 0) + 1, on_hand_count = on_hand_count - 1, "
                 "on_hand_amount = COALESCE(?, on_hand_amount) WHERE id = ?", (amount, inv_id))
    conn.commit()


def export_csv(conn, table):
    cols = ["id", *TABLES[table]]
    items = buy_items_by_buy(conn) if table == "future_buys" else None
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(cols + (["items"] if items is not None else []))
    for r in conn.execute(f"SELECT {', '.join(cols)} FROM {table} ORDER BY {ORDER_BY[table]}"):
        row = ["" if v is None else v for v in r]
        if items is not None:  # one cell: "GHK-Cu 50mg ×2 @ 45; KPV 10mg @ 30 (skip)"
            row.append("; ".join(" ".join(filter(None, [
                i["item"], i["dose_text"], f"×{fmt_qty(i['quantity'])}" if i["quantity"] not in (None, 1) else "",
                f"@ {fmt_qty(i['price'])}" if i["price"] is not None else "",
                f"({i['mark']})" if i["mark"] != "interested" else ""])) for i in items.get(r[0], [])))
        w.writerow(row)
    return "\ufeff" + buf.getvalue()


def fmt_qty(v):
    return f"{v:g}" if isinstance(v, (int, float)) else str(v)


# --------------------------------------------------------------------------- ClinicalTrials.gov
# Registered trials state the dose, route and schedule of each arm in plain text ("24 IU intranasal twice daily for
# 28 days"). The lookup searches by intervention name, keeps studies where this compound is one of the interventions,
# and reads those texts into dosage chart rows marked as clinical-trial evidence. The reader picks which to keep.

CT_API = "https://clinicaltrials.gov/api/v2/studies"
CT_FIELDS = ("NCTId,BriefTitle,OverallStatus,Phase,EnrollmentCount,StartDate,Condition,HasResults,WhyStopped,"
             "ArmsInterventionsModule,OutcomeMeasuresModule,AdverseEventsModule,ReferencesModule")
CT_DOSE_RE = re.compile(
    r"(?<![\w.])(\d+(?:[.,]\d+)?)(?:\s*(?:-|–|to)\s*(\d+(?:[.,]\d+)?))?\s*"
    r"(mcg|µg|ug|micrograms?|mg|milligrams?|international\s+units?|i\.?\s?u\.?s?|ie|ui|units?)\b(\s*/\s*kg)?",
    re.IGNORECASE)
CT_FREQ = [  # first match wins
    (r"(?:three|3)\s*(?:x|times)\s*(?:/|a|per)?\s*day|\btid\b|t\.i\.d", "3× daily"),
    (r"(?:four|4)\s*(?:x|times)\s*(?:/|a|per)?\s*day|\bqid\b", "4× daily"),
    (r"twice\s+(?:a\s+|per\s+)?(?:daily|day)|(?:two|2)\s*(?:x|times)\s*(?:/|a|per)?\s*day|\bbid\b|b\.i\.d", "twice daily"),
    (r"once\s+(?:a\s+|per\s+)?week|\bweekly\b|per week|each week|every week", "weekly"),
    (r"every other day|alternate days", "every other day"),
    (r"once\s+(?:a\s+|per\s+)?day|\bdaily\b|every day|each day|\bqd\b|per day|/day|a day\b", "daily"),
    (r"single[- ]dose|\bsingle\b|one[- ]time|\bonce\b", "single dose"),
]
CT_DURATION_RE = re.compile(
    r"(?:for|over|during|across|lasting)\s+(?:a\s+)?(\d+(?:\s*(?:-|–|to)\s*\d+)?)\s*(days?|weeks?|months?)"
    r"|(\d+)[- ](day|week|month)s?\s+(?:period|course|treatment|trial|phase)", re.IGNORECASE)
CT_UNIT = {"mcg": "mcg", "µg": "mcg", "ug": "mcg", "microgram": "mcg", "micrograms": "mcg",
           "mg": "mg", "milligram": "mg", "milligrams": "mg"}
CT_PHASE = {"EARLY_PHASE1": "Early phase 1", "PHASE1": "Phase 1", "PHASE2": "Phase 2", "PHASE3": "Phase 3",
            "PHASE4": "Phase 4", "NA": ""}
CT_STATUS_RANK = {"COMPLETED": 0, "ACTIVE_NOT_RECRUITING": 1, "RECRUITING": 2, "ENROLLING_BY_INVITATION": 2,
                  "NOT_YET_RECRUITING": 3, "TERMINATED": 4, "SUSPENDED": 4, "UNKNOWN": 5, "WITHDRAWN": 6}


def trial_dose(text, label=""):
    """The first dose stated in an arm or intervention text -> a dosage chart row (or None)."""
    m = CT_DOSE_RE.search(text or "")
    if not m:
        return None
    unit = CT_UNIT.get(m.group(3).lower(), "iu")
    freq = next((f for pattern, f in CT_FREQ if re.search(pattern, text, re.IGNORECASE)), "")
    d = CT_DURATION_RE.search(text)
    if d:
        n, what = (d.group(1), d.group(2)) if d.group(1) else (d.group(3), d.group(4))
        weeks = f"{re.sub(r'\s+', '', n)} {what.lower().rstrip('s')}s"
    else:
        weeks = "Single dose" if freq == "single dose" else ""
    notes = []
    if m.group(2):
        notes.append(f"range {m.group(1)}–{m.group(2)}")
    if m.group(4):
        notes.append("per kg body weight")
    return {"weeks": weeks[:40], "dose": parse_number(m.group(1).replace(",", ".")), "unit": unit,
            "route": find_route(f"{label} {text}"), "frequency": freq, "evidence": "clinical", "notes": notes}


def p_significant(text):
    """A posted p-value ('0.03', '<0.001', '>.05', 'NS') -> True (< 0.05), False (not) or None (can't tell)."""
    m = re.match(r"\s*(?:p\s*)?(<=|>=|[<>≤≥=])?\s*(\d*\.\d+|\d+(?:\.\d+)?)(?:\s*e\s*(-?\d+))?", str(text or ""), re.IGNORECASE)
    if not m:
        return False if re.match(r"\s*(ns|n\.s\.|not significant)", str(text or ""), re.IGNORECASE) else None
    value = float(m.group(2)) * (10 ** int(m.group(3)) if m.group(3) else 1)
    op = m.group(1) or "="
    if op in ("<", "<=", "≤"):
        return value <= 0.05
    if op in (">", ">=", "≥"):
        return False if value >= 0.05 else None
    return value < 0.05


def trial_outcomes(study, ours):
    """What a study's posted results say: primary outcomes (group values, p-values), serious adverse events in
    this compound's arms, results publications and why it stopped. ours(text) tells whether a group gives it."""
    ps, rs = study.get("protocolSection", {}), study.get("resultsSection", {}) or {}
    primary = []
    verdicts = []
    for o in rs.get("outcomeMeasuresModule", {}).get("outcomeMeasures", []):
        if o.get("type") != "PRIMARY":
            continue
        groups = {g["id"]: g.get("title", "") for g in o.get("groups", []) if g.get("id")}
        mine = {gid for gid, title in groups.items() if ours(title)}
        values = []
        for cls in o.get("classes", [])[:1]:
            for cat in cls.get("categories", [])[:1]:
                for m in cat.get("measurements", [])[:6]:
                    if m.get("groupId") in groups:
                        values.append({"group": _short(groups[m["groupId"]], 60), "value": m.get("value", ""),
                                       "spread": m.get("spread", ""), "ours": m["groupId"] in mine})
        analyses = []
        for a in o.get("analyses", []):
            ids = set(a.get("groupIds", []))
            if mine and not ids & mine:
                continue  # compares other arms
            sig = p_significant(a.get("pValue"))
            analyses.append({"p": a.get("pValue", ""), "method": _short(a.get("statisticalMethod"), 60), "significant": sig,
                             "groups": [_short(groups.get(g, g), 40) for g in a.get("groupIds", [])]})
            verdicts.append(sig)
        primary.append({"title": _short(o.get("title"), 200), "time_frame": _short(o.get("timeFrame"), 120),
                        "unit": _short(o.get("unitOfMeasure"), 60), "param": _short(o.get("paramType"), 40),
                        "values": values, "analyses": analyses[:4]})
    serious = []
    for g in rs.get("adverseEventsModule", {}).get("eventGroups", []):
        if ours(g.get("title", "")) or ours(g.get("description", "")):
            serious.append({"group": _short(g.get("title"), 60), "affected": g.get("seriousNumAffected"),
                            "at_risk": g.get("seriousNumAtRisk")})
    pubs = [{"pmid": r["pmid"], "citation": _short(r.get("citation"), 300),
             "url": f"https://pubmed.ncbi.nlm.nih.gov/{r['pmid']}/"}
            for r in ps.get("referencesModule", {}).get("references", []) if r.get("type") == "RESULT" and r.get("pmid")]
    why = _short(ps.get("statusModule", {}).get("whyStopped"), 200)
    if any(v is True for v in verdicts):
        verdict = ("met", "Primary outcome significant (p < 0.05)")
    elif verdicts and all(v is False for v in verdicts):
        verdict = ("not_met", "Primary outcome not significant")
    elif study.get("hasResults"):
        verdict = ("results", "Results posted, no statistical test reported" if primary else "Results posted")
    elif why:
        verdict = ("stopped", f"Stopped: {why}")
    else:
        verdict = ("none", "")
    return {"verdict": verdict[0], "verdict_text": verdict[1], "primary": primary[:3], "serious": serious[:4],
            "publications": pubs[:5], "why_stopped": why}


def clinical_trials(names, keyword="", limit=60):
    """Search ClinicalTrials.gov for studies of this compound (by name or alias) and read their dosing."""
    names = [n for n in dict.fromkeys(_short(n, 80) for n in names) if n][:6]
    if not names:
        raise ValueError("Enter the compound's name first")
    keyword = _short(keyword, 100)
    params = {"query.intr": " OR ".join(f'"{n}"' for n in names), "pageSize": limit, "countTotal": "true",
              "fields": CT_FIELDS, "format": "json"}
    if keyword:
        params["query.term"] = keyword
    req = urllib.request.Request(f"{CT_API}?{urlencode(params)}", headers={
        "User-Agent": f"PeptideTracker/{APP_VERSION} (personal, local)", "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            data = json.loads(r.read(PAGE_MAX_BYTES * 4).decode("utf-8", "replace"))
    except urllib.error.HTTPError as exc:
        raise ValueError(f"ClinicalTrials.gov answered {exc.code}. Try again later.") from exc
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as exc:
        raise ValueError(f"Could not reach ClinicalTrials.gov: {getattr(exc, 'reason', exc)}") from exc
    keys = [k for k in (norm_key(n) for n in names) if k]
    ours = lambda text: any(k in norm_key(text) for k in keys)
    studies = []
    for st in data.get("studies", []):
        ps = st.get("protocolSection", {})
        ident, status = ps.get("identificationModule", {}), ps.get("statusModule", {})
        design, arms_mod = ps.get("designModule", {}), ps.get("armsInterventionsModule", {})
        nct = ident.get("nctId")
        if not nct:
            continue
        mine = [i for i in arms_mod.get("interventions", [])
                if ours(" ".join([i.get("name", ""), *i.get("otherNames", [])]))]
        if not mine:
            continue  # the compound is only mentioned (e.g. a comparator in the text), not given
        my_names = {f"{i.get('type', '').title()}: {i.get('name', '')}".lower() for i in mine}
        texts = [(i.get("name", ""), i.get("description", "")) for i in mine]
        texts += [(a.get("label", ""), a.get("description", "")) for a in arms_mod.get("armGroups", [])
                  if a.get("type") != "PLACEBO_COMPARATOR"
                  and any(n.lower() in my_names for n in a.get("interventionNames", []))]
        phase = ", ".join(p for p in (CT_PHASE.get(x, x) for x in design.get("phases", [])) if p)
        enrolled = (design.get("enrollmentInfo") or {}).get("count")
        outcome = trial_outcomes(st, ours)
        rows, seen = [], set()
        lowered = [n.lower() for n in names]
        for label, text in texts:
            both = f"{label} {text}".lower()
            placebo = both.find("placebo")
            named = min([i for i in (both.find(n) for n in lowered) if i >= 0] or [-1])
            if placebo >= 0 and (named < 0 or placebo < named):
                continue  # a placebo arm, or the placebo half of a sentence
            row = trial_dose(text, label)
            if not row:
                continue
            sig = (row["dose"], row["unit"], row["route"], row["frequency"])
            if sig in seen:
                continue
            seen.add(sig)
            row["notes"] = " · ".join([f"{nct}{f' ({phase})' if phase else ''}", *row["notes"]])
            row["notes"] = (row["notes"] + {"met": " · primary outcome p < 0.05",
                                            "not_met": " · primary outcome not significant"}.get(outcome["verdict"], ""))[:300]
            row["source"] = _short(label, 120)
            row["text"] = _short(text, 400)
            rows.append(row)
        studies.append({
            "nct": nct, "title": ident.get("briefTitle", ""), "status": status.get("overallStatus", ""),
            "phase": phase, "enrolled": enrolled, "start": (status.get("startDateStruct") or {}).get("date", ""),
            "conditions": ps.get("conditionsModule", {}).get("conditions", [])[:4],
            "has_results": bool(st.get("hasResults")), "url": f"https://clinicaltrials.gov/study/{nct}", "rows": rows,
            **outcome,
        })
    phase_rank = lambda s: -max([int(c) for c in re.findall(r"\d", s["phase"])] or [0])
    studies.sort(key=lambda s: (not s["rows"], not s["has_results"], CT_STATUS_RANK.get(s["status"], 5),
                                phase_rank(s), -(s["enrolled"] or 0)))
    site = {"intr": " OR ".join(names)}
    if keyword:
        site["term"] = keyword
    return {"total": data.get("totalCount"), "returned": len(data.get("studies", [])), "studies": studies,
            "names": names, "keyword": keyword, "search_url": "https://clinicaltrials.gov/search?" + urlencode(site)}


# --------------------------------------------------------------------------- pill identifier (DailyMed)
# Every FDA drug label (Structured Product Labeling, on DailyMed) describes each tablet and capsule: colour, shape,
# size in mm, score, imprint per side. The lookup finds a compound's labels by name or NDC, reads those fields per
# strength, merges identical pills sold by several labellers, and the browser draws each one front and back.

DAILYMED = "https://dailymed.nlm.nih.gov/dailymed/services/v2"
HL7 = {"v": "urn:hl7-org:v3"}
PILL_SHAPES = {"BULLET", "CAPSULE", "CLOVER", "DIAMOND", "DOUBLE CIRCLE", "FREEFORM", "GEAR", "HEPTAGON (7 SIDED)",
               "HEXAGON (6 SIDED)", "OCTAGON (8 SIDED)", "OVAL", "PENTAGON (5 SIDED)", "RECTANGLE", "ROUND",
               "SEMI-CIRCLE", "SQUARE", "TEAR", "TRAPEZOID", "TRIANGLE"}
PILL_COLORS = {"BLACK", "BLUE", "BROWN", "GRAY", "GREEN", "ORANGE", "PINK", "PURPLE", "RED", "TURQUOISE", "WHITE",
               "YELLOW"}
PILL_FORM_RE = re.compile(r"tablet|capsule|caplet|pill|lozenge|troche|wafer", re.IGNORECASE)
UUID_RE = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.IGNORECASE)
NDC_RE = re.compile(r"^\d{4,5}-\d{3,4}(?:-\d{1,2})?$")


def _dailymed(path, params=None, accept="application/json"):
    url = f"{DAILYMED}{path}" + (f"?{urlencode(params)}" if params else "")
    req = urllib.request.Request(url, headers={"User-Agent": f"PeptideTracker/{APP_VERSION} (personal, local)",
                                              "Accept": accept})
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            return r.read(PAGE_MAX_BYTES * 4)
    except urllib.error.HTTPError as exc:
        raise ValueError(f"DailyMed answered {exc.code}. Try again later.") from exc
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        raise ValueError(f"Could not reach DailyMed: {getattr(exc, 'reason', exc)}") from exc


def coerce_pill(value):
    """A saved pill description (dict or JSON) -> JSON text with known, checked fields only; None when empty."""
    if isinstance(value, str):
        if not value.strip():
            return None
        try:
            value = json.loads(value)
        except ValueError as exc:
            raise ValueError("The pill description could not be read") from exc
    if not isinstance(value, dict):
        return None
    shape = _short(value.get("shape"), 30).upper()
    colors = [c for c in (_short(x, 20).upper() for x in (value.get("colors") or [])[:3]) if c in PILL_COLORS]
    size = parse_number(value.get("size_mm"))
    score = parse_number(value.get("score"))
    out = {"shape": shape if shape in PILL_SHAPES else "", "colors": colors,
           "color_text": _short(value.get("color_text"), 60), "size_mm": size if size and 1 <= size <= 40 else None,
           "score": int(score) if score and 1 <= score <= 4 else 1, "imprint": _short(value.get("imprint"), 80),
           "form": _short(value.get("form"), 80), "strength": _short(value.get("strength"), 120),
           "generic": _short(value.get("generic"), 200), "name": _short(value.get("name"), 120),
           "labeler": _short(value.get("labeler"), 120)}
    ndc = _short(value.get("ndc"), 14)
    out["ndc"] = ndc if NDC_RE.match(ndc) else ""
    setid = _short(value.get("setid"), 36)
    out["setid"] = setid if UUID_RE.match(setid) else ""
    image = _short(value.get("image"), 300)
    out["image"] = image if image.startswith("https://dailymed.nlm.nih.gov/") else ""
    return json.dumps(out, ensure_ascii=False) if out["shape"] or out["imprint"] or colors else None


def label_pills(setid, xml_bytes):
    """The tablets and capsules described in one SPL document."""
    root = ET.fromstring(xml_bytes)
    labeler = root.find(".//v:author//v:representedOrganization/v:name", HL7)
    labeler = (labeler.text or "").strip() if labeler is not None else ""
    pills = []
    for outer in root.iterfind(".//v:subject/v:manufacturedProduct", HL7):
        mp = outer.find("v:manufacturedProduct", HL7)
        if mp is None:
            continue
        form = mp.find("v:formCode", HL7)
        form = form.get("displayName", "") if form is not None else ""
        chars = {}
        colors, color_text, image = [], [], ""
        for ch in outer.findall("v:subjectOf/v:characteristic", HL7):
            code_el, val = ch.find("v:code", HL7), ch.find("v:value", HL7)
            if code_el is None or val is None:
                continue
            code = code_el.get("code")
            if code == "SPLCOLOR":
                if val.get("displayName"):
                    colors.append(val.get("displayName").upper())
                orig = val.find("v:originalText", HL7)
                if orig is not None and orig.text:
                    color_text.append(orig.text.strip())
            elif code == "SPLIMAGE":
                ref = val.find("v:reference", HL7)
                if ref is not None and re.match(r"^[\w.-]+\.(jpe?g|png|gif)$", ref.get("value", ""), re.IGNORECASE):
                    image = f"https://dailymed.nlm.nih.gov/dailymed/image.cfm?setid={setid}&name={quote(ref.get('value'))}"
            else:
                chars[code] = val.get("displayName") or val.get("value") or (val.text or "").strip()
        if not (PILL_FORM_RE.search(form) or chars.get("SPLSHAPE")):
            continue
        ings = []
        for ing in mp.findall("v:ingredient", HL7):
            if ing.get("classCode") not in ("ACTIB", "ACTIM", "ACTIR"):
                continue
            nm = ing.find(".//v:ingredientSubstance/v:name", HL7)
            num = ing.find("v:quantity/v:numerator", HL7)
            amount = f"{num.get('value')} {num.get('unit')}" if num is not None and num.get("unit") not in (None, "1") \
                else (num.get("value") if num is not None else "")
            if nm is not None and nm.text:
                ings.append((nm.text.strip().title(), amount))
        code = mp.find("v:code", HL7)
        name = mp.find("v:name", HL7)
        generic = mp.find(".//v:genericMedicine/v:name", HL7)
        packages = [c.get("code") for c in outer.iterfind(".//v:containerPackagedProduct/v:code", HL7) if c.get("code")]
        # a repackaged product names the product it was repackaged from
        source = mp.find("v:asEquivalentEntity/v:definingMaterialKind/v:code", HL7)
        pills.append({
            "setid": setid, "labeler": labeler, "ndc": code.get("code", "") if code is not None else "",
            "packages": packages[:4], "name": (name.text or "").strip() if name is not None else "",
            "generic": (generic.text or "").strip() if generic is not None else ", ".join(n for n, _ in ings),
            "form": form, "strength": ", ".join(f"{n} {a}".strip() for n, a in ings),
            "ingredients": [n for n, _ in ings],
            "shape": (chars.get("SPLSHAPE") or "").upper(), "colors": colors, "color_text": ", ".join(color_text),
            "size_mm": parse_number(chars.get("SPLSIZE")), "score": int(parse_number(chars.get("SPLSCORE")) or 1),
            "imprint": chars.get("SPLIMPRINT", ""), "image": image,
            "repackaged_from": source.get("code", "") if source is not None else "",
        })
    return pills


def pill_lookup(names, ndc="", max_labels=20):
    """Pills in the DailyMed labels for these names (or one NDC), identical ones from several labellers merged."""
    ndc = _short(ndc, 14)
    labels, tried = [], []
    if ndc:
        if not re.match(r"^\d{4,5}-\d{3,4}(?:-\d{1,2})?$|^\d{10,11}$", ndc):
            raise ValueError("An NDC looks like 0597-0152 or 0597-0152-30")
        tried.append(ndc)
        labels = json.loads(_dailymed("/spls.json", {"ndc": ndc, "pagesize": 5}))["data"]
    else:
        candidates = [n for n in dict.fromkeys(_short(n, 80) for n in names) if n]
        more = [re.sub(r"\s+(sr|er|xr|xl|cr|la|dr|odt)$", "", n, flags=re.IGNORECASE) for n in candidates]
        for n in dict.fromkeys(candidates + [m for m in more if m not in candidates]):
            tried.append(n)
            labels = json.loads(_dailymed("/spls.json", {"drug_name": n, "pagesize": 100}))["data"]
            if labels:
                query = n
                break
        if not labels:
            return {"pills": [], "tried": tried, "labels": 0, "read": 0}
        key = norm_key(query)
        # single-ingredient labels of this drug first ("JARDIANCE (EMPAGLIFLOZIN) TABLET"), then combinations
        def rank(lab):
            m = re.search(r"\(([^)]*)\)", lab.get("title", ""))
            inside = [norm_key(x) for x in re.split(r",| and ", m.group(1))] if m else []
            return (0 if inside == [key] else 1 if key in "".join(inside) else 2)
        labels.sort(key=rank)
    total = len(labels)
    labels = labels[:max_labels]

    def read(lab):
        try:
            pills = label_pills(lab["setid"], _dailymed(f"/spls/{lab['setid']}.xml", accept="*/*"))
        except (ValueError, ET.ParseError):
            return []
        for p in pills:
            p["label_size"] = len(pills)  # repackagers usually carry one strength; the maker's label lists them all
        return pills
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        found = [p for pills in pool.map(read, labels) for p in pills]
    merged = {}
    for p in found:
        k = (p["generic"].lower(), p["strength"].lower(), p["form"], p["shape"], tuple(p["colors"]), p["size_mm"],
             p["imprint"].upper())
        if k in merged:
            m = merged[k]
            better = (not p["repackaged_from"], p["label_size"]) > (not m["repackaged_from"], m["label_size"])
            if better:  # the original maker's label (not a repackager's) leads
                m.update(setid=p["setid"], labeler=p["labeler"], ndc=p["ndc"], packages=p["packages"],
                         label_size=p["label_size"], name=p["name"] or m["name"], repackaged_from=p["repackaged_from"])
                m["labelers"] = list(dict.fromkeys([p["labeler"]] + m["labelers"]))
                m["ndcs"] = list(dict.fromkeys([p["ndc"]] + m["ndcs"]))
            else:
                m["labelers"] = list(dict.fromkeys(m["labelers"] + [p["labeler"]]))
                m["ndcs"] = list(dict.fromkeys(m["ndcs"] + [p["ndc"]]))
            m["image"] = m["image"] or p["image"]
        else:
            merged[k] = {**p, "labelers": [p["labeler"]], "ndcs": [p["ndc"]]}
    pills = list(merged.values())
    single = lambda p: len(p["ingredients"]) == 1
    pills.sort(key=lambda p: (not single(p), p["generic"].lower(), parse_number(p["strength"].split()[-2] if len(p["strength"].split()) > 1 else "") or 0,
                              -len(p["labelers"])))
    return {"pills": pills[:80], "tried": tried, "labels": total, "read": len(labels)}


# --------------------------------------------------------------------------- compound images
# Extra pictures for a compound page: uploaded files (stored in IMAGE_DIR under a content hash, outside git),
# links to images on the web, or more pills drawn from FDA label data. The page cycles through them.

IMAGE_NAME_RE = re.compile(r"^[0-9a-f]{16}\.(webp|jpg|png|gif)$")
IMAGE_MAGIC = [(b"\x89PNG\r\n\x1a\n", "png"), (b"\xff\xd8\xff", "jpg"), (b"GIF87a", "gif"), (b"GIF89a", "gif")]
IMAGE_TYPES = {"png": "image/png", "jpg": "image/jpeg", "gif": "image/gif", "webp": "image/webp"}
MAX_IMAGE = 6 * 1024 * 1024
MAX_IMAGES = 12


def image_kind(data):
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    return next((kind for magic, kind in IMAGE_MAGIC if data.startswith(magic)), None)


def save_image(data_b64):
    """Store an uploaded picture (PNG, JPEG, GIF or WebP; checked by content, not name) -> its stored name."""
    try:
        data = base64.b64decode(str(data_b64 or ""), validate=True)
    except (binascii.Error, ValueError) as exc:
        raise ValueError("The image could not be read") from exc
    if not data:
        raise ValueError("The image is empty")
    if len(data) > MAX_IMAGE:
        raise ValueError(f"Images can be up to {MAX_IMAGE // (1024 * 1024)} MB")
    kind = image_kind(data)
    if not kind:
        raise ValueError("Only PNG, JPEG, GIF and WebP images can be added")
    name = f"{hashlib.sha256(data).hexdigest()[:16]}.{kind}"
    IMAGE_DIR.mkdir(parents=True, exist_ok=True)
    target = IMAGE_DIR / name
    if not target.exists():  # the same picture uploaded twice is stored once
        target.write_bytes(data)
    return name


def coerce_images(value):
    """The compound's picture list (or its JSON) -> JSON text of checked entries; None when empty."""
    if isinstance(value, str):
        if not value.strip():
            return None
        try:
            value = json.loads(value)
        except ValueError as exc:
            raise ValueError("The image list could not be read") from exc
    if not isinstance(value, list):
        return None
    out = []
    for item in value[:MAX_IMAGES]:
        if not isinstance(item, dict):
            continue
        caption = _short(item.get("caption"), 120)
        kind = item.get("kind")
        info = item.get("pill_info") if isinstance(item.get("pill_info"), dict) else {}
        info = {k: _short(info.get(k), n) for k, n in (("description", 120), ("strength", 120), ("imprint", 80),
                                                       ("ndc", 14), ("labeler", 120))}
        if not re.match(r"^[\d-]{4,14}$", info["ndc"]):
            info["ndc"] = ""
        extra = {"pill_info": info} if any(info.values()) else {}  # entered by hand for this picture
        if kind == "file" and IMAGE_NAME_RE.match(str(item.get("name", ""))):
            out.append({"kind": "file", "name": item["name"], "caption": caption, **extra})
        elif kind == "url" and re.match(r"^https://[^\s\"'<>]{4,500}$", str(item.get("url", ""))):
            out.append({"kind": "url", "url": item["url"], "caption": caption, **extra})
        elif kind == "pill":
            pill = coerce_pill(item.get("pill"))
            if pill:
                out.append({"kind": "pill", "pill": json.loads(pill), "caption": caption})
    return json.dumps(out, ensure_ascii=False) if out else None


# --------------------------------------------------------------------------- FDA label import (DailyMed)
# A label's sections carry LOINC codes, so each one can go to the right field without guessing from headings.
# The result has the same shape as page_import, so the browser shows it in the Import from page panel.

LABEL_SECTIONS = {  # LOINC section code -> section kind (PAGE_KINDS in app.js says which field each kind fills)
    "34066-1": "warnings",           # boxed warning
    "34067-9": "research",           # indications and usage
    "34068-7": "dosage",             # dosage and administration
    "34070-3": "contraindications",
    "43685-7": "warnings",           # warnings and precautions
    "34071-1": "warnings", "42232-9": "warnings",  # older labels: warnings / precautions
    "34084-4": "side_effects",       # adverse reactions
    "34073-7": "interactions",       # drug interactions
    "43679-0": "mechanism",          # mechanism of action
    "43681-6": "mechanism",          # pharmacodynamics
    "43682-4": "pharmacokinetics",
    "34090-1": "mechanism",          # clinical pharmacology (older labels without the subsections above)
    "34088-5": "safety",             # overdosage
    "34069-5": "storage", "44425-7": "storage",  # how supplied / storage and handling
    "34089-3": "specs",              # description (chemistry)
    "34092-7": "research",           # clinical studies
    "43684-0": "other",              # use in specific populations
    "34076-0": "other",              # patient counseling
    "43680-8": "other",              # nonclinical toxicology
}


def _label_text(el, skip_known=True, depth=0):
    """Readable text of a label section: paragraphs, list items as bullets, table rows with ' | ', and
    unclassified sub-sections under '## title'. Sub-sections with a known code are left for their own entry."""
    out = []
    for child in el:
        tag = child.tag.rsplit("}", 1)[-1]
        if tag == "component":
            sec = child.find("v:section", HL7)
            if sec is None:
                continue
            code = sec.find("v:code", HL7)
            if skip_known and code is not None and code.get("code") in LABEL_SECTIONS:
                continue
            title = sec.find("v:title", HL7)
            title = _clean("".join(title.itertext())) if title is not None else ""
            inner = _label_text(sec, skip_known, depth + 1)
            if inner:
                out.append((f"## {title}\n" if title else "") + inner)
        elif tag == "text":
            out.append(_label_block(child))
    return "\n".join(t for t in out if t.strip()).strip()


def _label_block(el):
    lines = []
    for node in el:
        tag = node.tag.rsplit("}", 1)[-1]
        if tag == "paragraph":
            t = _clean(" ".join(node.itertext()))
            if t:
                lines.append(t)
        elif tag == "list":
            for item in node.iterfind("v:item", HL7):
                t = _clean(" ".join(item.itertext()))
                if t:
                    lines.append(f"• {t}")
        elif tag == "table":
            for row in node.iter("{urn:hl7-org:v3}tr"):
                cells = [_clean(" ".join(c.itertext())) for c in row if c.tag.rsplit("}", 1)[-1] in ("td", "th")]
                if any(cells):
                    lines.append(" | ".join(cells))
        elif tag not in ("caption", "footnote"):
            t = _clean(" ".join(node.itertext()))
            if t:
                lines.append(t)
    if not lines:
        t = _clean(" ".join(el.itertext()))
        if t:
            lines.append(t)
    return "\n".join(lines)


HUMAN_LABEL_TYPES = {"34391-3", "34390-5"}  # human prescription / over-the-counter drug labels (not veterinary)


# Common short names DailyMed doesn't list labels under (its search matches product and ingredient names)
LABEL_SYNONYMS = {"hcg": ["chorionic gonadotropin", "choriogonadotropin alfa"], "hgh": ["somatropin"],
                  "testc": ["testosterone cypionate"], "teste": ["testosterone enanthate"], "t3": ["liothyronine"],
                  "t4": ["levothyroxine"]}
# salt and hydrate words: "ATORVASTATIN CALCIUM" is atorvastatin
LABEL_SALTS = re.compile(r"\b(calcium|sodium|potassium|magnesium|hydrochloride|hcl|hydrobromide|besylate|mesylate|maleate|"
                         r"tartrate|succinate|citrate|sulfate|acetate|phosphate|bromide|chloride|fumarate|hyclate|"
                         r"(mono|di|tri|sesqui|hemi)?hydrate|anhydrous|extended[- ]release|delayed[- ]release)\b", re.IGNORECASE)
LABEL_NOT_BRAND = re.compile(r"\b(llc|inc|corp|corporation|pharma\w*|laborator\w*|company|n/?a)\b|^\W*$", re.IGNORECASE)


def _label_title_parts(title):
    """'LIPITOR (ATORVASTATIN CALCIUM) TABLET [VIATRIS]' -> ('LIPITOR', ['atorvastatin']); nested parentheses kept."""
    start = title.find("(")
    if start < 0:  # "ATORVASTATIN CALCIUM TABLET, FILM COATED [ACCORD]": the name is the ingredient
        lead = re.split(r"\s+\[|,", title)[0]
        lead = re.sub(r"\s+(tablets?|capsules?|injection|solution|suspension|kit|cream|gel|powder|liquid|spray|"
                      r"film coated|for .*)\b.*$", "", lead, flags=re.IGNORECASE)
        return "", [norm_key(LABEL_SALTS.sub("", lead))]
    depth, end = 0, len(title)
    for i, ch in enumerate(title[start:], start):
        depth += {"(": 1, ")": -1}.get(ch, 0)
        if depth == 0:
            end = i
            break
    inside = re.split(r",(?![^(]*\))|\band\b(?![^(]*\))|/", title[start + 1:end], flags=re.IGNORECASE)
    return title[:start].strip(), [k for k in (norm_key(LABEL_SALTS.sub("", x)) for x in inside) if k]


def find_labels(names):
    """DailyMed labels for these names (and their short-name synonyms), best first: single-ingredient before
    combinations, brand before generic (the brand most labels carry first), animal labels last."""
    candidates = [n for n in dict.fromkeys(_short(n, 80) for n in names) if n]
    more = [re.sub(r"\s+(sr|er|xr|xl|cr|la|dr|odt)$", "", n, flags=re.IGNORECASE) for n in candidates]
    candidates = list(dict.fromkeys(candidates + more))
    candidates += [s_ for n in candidates for s_ in LABEL_SYNONYMS.get(norm_key(n), [])]
    tried, labels, seen, tier = [], [], set(), {}
    for n in list(dict.fromkeys(candidates))[:5]:
        tried.append(n)
        # human prescription labels, then OTC; every label type (animal, bulk…) only if a name has neither
        found = 0
        for t, doctype in enumerate(("34391-3", "34390-5", None)):
            if doctype is None and found:
                break
            params = {"drug_name": n, "pagesize": 100, **({"doctype": doctype} if doctype else {})}
            for lab in json.loads(_dailymed("/spls.json", params))["data"]:
                found += 1
                if lab.get("setid") not in seen:
                    seen.add(lab.get("setid"))
                    tier[lab.get("setid")] = t
                    labels.append(lab)
    if not labels:
        return [], tried
    keys = [k for k in (norm_key(LABEL_SALTS.sub("", n)) for n in tried) if len(k) >= 2]
    parts = [_label_title_parts(lab.get("title", "")) for lab in labels]

    def matches(ing):
        return any(k == ing or (len(k) >= 4 and (k in ing or ing in k)) for k in keys)

    def brand(lead, ings):
        return bool(lead) and not LABEL_NOT_BRAND.search(lead) and norm_key(LABEL_SALTS.sub("", lead)) not in ings
    popular = {}
    for lead, ings in parts:
        if brand(lead, ings) and len(ings) == 1:
            popular[norm_key(lead)] = popular.get(norm_key(lead), 0) + 1

    def rank(i):
        lead, ings = parts[i]
        title = labels[i].get("title", "")
        animal = bool(re.search(r"animal health|veterinar|\bfor (dogs|cats|horses|cattle)\b", title, re.IGNORECASE))
        single = len(ings) == 1 and matches(ings[0])
        combo = not single and any(matches(x) for x in ings)
        is_brand = brand(lead, ings)
        return (animal, 0 if single else 1 if combo else 2, tier.get(labels[i].get("setid"), 2), not is_brand,
                -popular.get(norm_key(lead), 0) if is_brand else 0, i)
    order = sorted(range(len(labels)), key=rank)
    for i in order:  # label_import weighs single-ingredient labels above combinations when checking candidates
        labels[i]["match"] = rank(i)[1]
    return [labels[i] for i in order], tried


# What a label's Indications and usage section names -> research categories. Only that section is read (side effects
# and warnings name conditions the drug causes, not treats), and sentences that rule a use out are skipped.
LABEL_CATEGORY_WORDS = [
    ("cardiovascular", r"hypertension|blood pressure|myocardial infarction|\bstroke|heart failure|angina|atrial fibrillation|"
                       r"coronary|cardiovascular|arrhythmi|thrombo|embolism|hyperlipid|dyslipid|hypercholesterol|LDL-C|atherosclero"),
    ("metabolic", r"diabetes mellitus|glycemic control|type 2 diabetes|hyperlipid|dyslipid|hypercholesterol|"
                  r"hypertriglycerid|LDL-C|lipodystrophy|metabolic"),
    ("weight-loss", r"weight management|weight reduction|obesity|excess abdominal fat"),
    ("hormonal", r"hypogonadism|testosterone|infertility|ovulation|hypothyroid|hyperthyroid|thyroid hormone|menopaus|"
                 r"estrogen|growth hormone deficiency|gonadotropin|androgen|endometriosis|precocious puberty|"
                 r"diabetes insipidus|cryptorchidism|adrenal insufficiency|induction of labor|postpartum"),
    ("sexual-health", r"erectile dysfunction|premature ejaculation|sexual desire|libido"),
    ("sleep", r"insomnia|narcolepsy|sleepiness|shift work|sleep apnea|wakefulness"),
    ("cognitive", r"alzheimer|dementia|attention deficit|ADHD|cognitive"),
    ("immune", r"infection|bacterial|bacteria|microorganism|antibacterial|antimicrobial|pneumonia|\bviral|herpes|zoster|parasit|strongyloid|onchocerc|transplant rejection"),
    ("beauty", r"acne|alopecia|hair loss|glabellar lines|wrinkle|hyperpigment|rosacea"),
    ("bodybuilding", r"muscle wasting|cachexia|lean body mass"),
    ("healing", r"wound healing|ulcer healing|tissue repair"),
]
# a sentence that states a use (background paragraphs about the disease name other conditions in passing)
LABEL_USE_CUE = re.compile(r"indicat|to reduce the risk|adjunct|treatment of|management of|to improve|to lower|"
                           r"for the (relief|prevention|reduction)|prophylaxis", re.IGNORECASE)
LABEL_RULE_OUT = re.compile(r"limitations? of use|not (been )?(established|indicated|recommended|approved)|has not been|"
                            r"should not be used|not for use", re.IGNORECASE)


def label_categories(text):
    """Category codes for what an Indications section says the drug treats (in LABEL_CATEGORY_WORDS order)."""
    text = re.split(r"limitations? of use", text or "", flags=re.IGNORECASE)[0]  # what follows narrows, not adds
    sentences, follow = [], False  # "…is indicated:" / "To reduce the risk of:" carry on into the bullets below
    for s_ in re.split(r"(?<=[.;])\s+|\n", text):
        s_ = s_.strip()
        if s_ and (follow or LABEL_USE_CUE.search(s_)) and not LABEL_RULE_OUT.search(s_):
            sentences.append(s_)
            follow = s_.endswith(":") or (follow and s_.startswith(("•", "-", "o ", "▪")))
        elif s_:
            follow = False
    if not sentences:  # older labels list the uses as bare bullets ("• Selected cases of hypogonadism…")
        sentences = [s_ for s_ in re.split(r"(?<=[.;])\s+|\n", text) if s_.strip() and not LABEL_RULE_OUT.search(s_)]
    kept = " ".join(sentences)
    return [code for code, pat in LABEL_CATEGORY_WORDS if re.search(pat, kept, re.IGNORECASE)]


def label_import(names, setid=""):
    """Sections of one FDA label, sorted into this app's fields. Without a setid the best label for the names is
    used: the first single-ingredient label that isn't a repackager's copy."""
    setid = _short(setid, 36)
    labels, tried = ([], [])
    chosen = None
    if setid:
        if not UUID_RE.match(setid):
            raise ValueError("That label id doesn't look right")
    else:
        labels, tried = find_labels(names)
        if not labels:
            raise ValueError(f"No FDA label on DailyMed for {', '.join(tried) or 'that name'}. US-approved "
                             "medications only; research peptides have none.")
    candidates = [setid] if setid else [lab["setid"] for lab in labels[:8]]
    # (score, setid, root), compared in order: human beats animal; an approved product (NDA, ANDA, BLA, OTC monograph)
    # beats an unapproved or homeopathic one; single-ingredient beats a combination; the original brand (NDA/BLA, not an
    # authorized generic or ANDA) beats a copy; the maker's label beats a repackager's. Candidates come best-first.
    match = {lab["setid"]: lab.get("match", 0) for lab in labels}
    best = None
    for sid in candidates:
        root = ET.fromstring(_dailymed(f"/spls/{sid}.xml", accept="*/*"))
        doc = root.find("v:code", HL7)
        human = doc is not None and doc.get("code") in HUMAN_LABEL_TYPES
        repack = root.find(".//v:asEquivalentEntity", HL7) is not None
        cats = [c.get("displayName") or "" for c in root.iterfind(".//v:subjectOf/v:approval/v:code", HL7)]
        approved = any(re.search(r"\b(NDA|ANDA|BLA)\b|monograph", c, re.IGNORECASE) for c in cats)
        original = any(c.strip().upper() in ("NDA", "BLA") for c in cats)
        score = (human, approved, -match.get(sid, 0), original, not repack)
        if best is None or score > best[0]:
            best = (score, sid, root)
        if score == (True, True, 0, True, True):
            break
    _, chosen, root = best
    title = root.find("v:title", HL7)
    title = _clean(" ".join(title.itertext())) if title is not None else ""
    labeler = root.find(".//v:author//v:representedOrganization/v:name", HL7)
    labeler = (labeler.text or "").strip() if labeler is not None else ""
    product = root.find(".//v:manufacturedProduct/v:manufacturedProduct/v:name", HL7)
    product = (product.text or "").strip() if product is not None else ""
    sections, hl_texts, indications = [], [], []
    for sec in root.iter("{urn:hl7-org:v3}section"):
        code = sec.find("v:code", HL7)
        kind = LABEL_SECTIONS.get(code.get("code") if code is not None else "")
        if kind and code.get("code") == "34067-9":
            indications.append(_label_text(sec))
        if not kind:
            continue
        heading = sec.find("v:title", HL7)
        heading = _clean(" ".join(heading.itertext())) if heading is not None else code.get("displayName", "").title()
        heading = re.sub(r"^\d+(\.\d+)*\s+", "", heading) or code.get("displayName", "").title()
        text = _label_text(sec)
        if not text:
            continue
        if len(text) > PAGE_SECTION_CHARS:
            text = text[:PAGE_SECTION_CHARS].rsplit("\n", 1)[0] + "\n…(shortened; the full text is on DailyMed)"
        sections.append({"heading": heading, "kind": kind, "text": text})
        if kind in ("pharmacokinetics", "mechanism"):
            hl_texts += [t for t in text.split("\n") if re.search(r"half[- ]?li(fe|ves)|t\s*1/2|t½", t, re.IGNORECASE)]
    url = f"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid={chosen}"
    facts = []
    codes = label_categories("\n".join(indications))
    if codes:
        facts.append({"key": "categories", "label": "Research categories", "codes": codes,
                      "value": ", ".join(c.replace("-", " ").capitalize() for c in codes) + " (from the label's indications)"})
    return {"url": url, "title": f"{product or title} label ({labeler})" if labeler else (product or title)[:200],
            "site": "DailyMed (FDA label)", "description": title[:300], "sections": sections, "facts": facts, "chart": [],
            "half_life_candidates": half_life_candidates(hl_texts), "woo": None,
            "warnings": [] if sections else ["This label has no sections this app can sort; open it on DailyMed."],
            "read_on": date.today().isoformat(), "setid": chosen,
            "labels": [{"setid": lab["setid"], "title": lab.get("title", "")[:160]} for lab in labels[:25]]}


# --------------------------------------------------------------------------- HTTP

STORE = Store()
CONTENT_TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
                 ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".ico": "image/x-icon"}


class HttpError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


class Handler(BaseHTTPRequestHandler):
    server_version = f"PeptideTracker/{APP_VERSION}"

    def log_message(self, fmt, *args):
        if self.server.verbose:
            super().log_message(fmt, *args)

    # -- guards -------------------------------------------------------------
    def _is_local(self):
        return self.client_address[0] in ("127.0.0.1", "::1")

    def _check_host(self):
        host = (self.headers.get("Host") or "").split(":")[0].lower()
        allowed = {"127.0.0.1", "localhost"} | (set(lan_addresses()) if self.server.lan else set())
        if host not in allowed:  # IP addresses and localhost only: a rebinding site's own name is refused
            raise HttpError(403, "Forbidden host")

    def _check_key(self, url):
        """Other devices (with --lan) need the access key: ?key=... once, then the cookie. Returns True when it
        answered the request itself (a redirect after setting the cookie, or the locked page)."""
        if not self.server.lan or self._is_local():
            return False
        key = lan_key()
        given = parse_qs(url.query).get("key", [""])[-1]
        if given and hmac.compare_digest(given, key):
            rest = urlencode([(k, v) for k, vs in parse_qs(url.query).items() if k != "key" for v in vs])
            self.send_response(303)
            self.send_header("Set-Cookie", f"{LAN_COOKIE}={key}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Strict")
            self.send_header("Location", url.path + (f"?{rest}" if rest else ""))
            self.send_header("Content-Length", "0")
            self.end_headers()
            return True
        cookies = dict(c.strip().split("=", 1) for c in (self.headers.get("Cookie") or "").split(";") if "=" in c)
        if hmac.compare_digest(cookies.get(LAN_COOKIE, ""), key):
            return False
        if url.path.startswith("/api/"):
            raise HttpError(401, "This device needs the access key: open the link shown in Settings on the computer running Peptide Tracker.")
        self._send(401, LOCKED_PAGE, "text/html; charset=utf-8")
        return True

    def _local_only(self):
        if not self._is_local():
            raise HttpError(403, "Only the computer running Peptide Tracker can do this.")

    def _check_write(self):
        # Browsers cannot send this header or a JSON content type cross-site without a CORS preflight,
        # which this server never approves, so other websites cannot change your data.
        if self.headers.get("X-App") != "1" or "application/json" not in (self.headers.get("Content-Type") or ""):
            raise HttpError(403, "Missing application headers")

    # -- plumbing -----------------------------------------------------------
    def _send(self, status, body, ctype="application/json; charset=utf-8", extra_headers=None):
        data = body if isinstance(body, bytes) else body.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy",
                         "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; "
                         "frame-ancestors 'none'")
        for k, v in (extra_headers or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(data)

    def _json(self, status, obj):
        self._send(status, json.dumps(obj, ensure_ascii=False, default=str))

    def _body(self):
        length = int(self.headers.get("Content-Length") or 0)
        if length > 25 * 1024 * 1024:
            raise HttpError(413, "Request too large")
        raw = self.rfile.read(length) if length else b"{}"
        try:
            return json.loads(raw.decode("utf-8"))
        except ValueError as exc:
            raise HttpError(400, f"Invalid JSON: {exc}") from exc

    def _dispatch(self, method):
        try:
            self._check_host()
            url = urlparse(self.path)
            if self._check_key(url):
                return
            if not url.path.startswith("/api/"):
                if method != "GET":
                    raise HttpError(405, "Method not allowed")
                if url.path.startswith("/files/"):
                    return self._attachment(url.path[7:], "download" in parse_qs(url.query))
                if url.path.startswith("/images/"):
                    return self._image(url.path[8:])
                if url.path.startswith("/test-copies/"):
                    return self._test_copy(url.path[13:], "download" in parse_qs(url.query))
                return self._static(url.path)
            if method != "GET":
                self._check_write()
            parts = [p for p in url.path[5:].split("/") if p]
            query = {k: v[-1] for k, v in parse_qs(url.query).items()}
            body = self._body() if method in ("POST", "PUT") else {}
            result = self._api(method, parts, query, body)
            if isinstance(result, tuple):  # (content, ctype, filename)
                content, ctype, filename = result
                return self._send(200, content, ctype,
                                  {"Content-Disposition": f'attachment; filename="{filename}"'})
            return self._json(200, result)
        except HttpError as exc:
            self._json(exc.status, {"error": str(exc)})
        except NoDatabase:
            self._json(409, {"error": "no_database"})
        except (ValueError, LookupError) as exc:
            self._json(400 if isinstance(exc, ValueError) else 404, {"error": str(exc)})
        except sqlite3.IntegrityError as exc:
            msg = "That name already exists" if "UNIQUE" in str(exc) else f"Not saved: {exc}"
            self._json(400, {"error": msg})
        except sqlite3.Error as exc:
            self._json(500, {"error": f"Database error: {exc}"})

    def do_GET(self):
        self._dispatch("GET")

    def do_POST(self):
        self._dispatch("POST")

    def do_PUT(self):
        self._dispatch("PUT")

    def do_DELETE(self):
        self._dispatch("DELETE")

    def _static(self, path):
        rel = "index.html" if path in ("", "/") else path.lstrip("/")
        target = (STATIC_DIR / rel).resolve()
        if STATIC_DIR not in target.parents or not target.is_file():
            raise HttpError(404, "Not found")
        self._send(200, target.read_bytes(), CONTENT_TYPES.get(target.suffix, "application/octet-stream"))

    def _image(self, name):
        """Serve a compound picture from IMAGE_DIR, else from library/images (pictures shipped with the app, and
        where uploads were kept before 1.51)."""
        if not IMAGE_NAME_RE.match(name):
            raise HttpError(404, "Not found")
        for folder in dict.fromkeys([IMAGE_DIR, LIBRARY_DIR / "images"]):
            target = folder / name
            if target.is_file():
                return self._send(200, target.read_bytes(), IMAGE_TYPES[name.rsplit(".", 1)[1]])
        raise HttpError(404, "Image not found")

    def _test_copy(self, name, download):
        """Serve a saved test copy. A saved web page is shown sandboxed (no scripts, no access to this app)."""
        if not TEST_COPY_NAME_RE.match(name):
            raise HttpError(404, "Not found")
        target = TEST_COPY_DIR() / name
        if not target.is_file():
            raise HttpError(404, "Saved copy not found in the attachments folder")
        ext = name.rsplit(".", 1)[-1]
        data = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", TEST_COPY_TYPES[ext])
        self.send_header("Content-Length", str(len(data)))
        self.send_header("X-Content-Type-Options", "nosniff")
        if ext == "html":
            self.send_header("Content-Security-Policy", "sandbox; default-src 'none'; img-src * data:; style-src * 'unsafe-inline'; font-src *")
        self.send_header("Content-Disposition", f'{"attachment" if download else "inline"}; filename="test-copy-{name}"')
        self.end_headers()
        self.wfile.write(data)

    def _attachment(self, name, download):
        """Serve an uploaded file. PDFs, images and text open in the browser (and may be framed by this app);
        anything else, or ?download, is sent as a download under its original name."""
        if not STORED_NAME_RE.match(name):
            raise HttpError(404, "Not found")
        target = ATTACH_DIR / name
        if not target.is_file():
            raise HttpError(404, "File not found in the attachments folder")
        ext = name.rsplit(".", 1)[-1]
        original = name
        try:  # download under the attachment's (possibly renamed) title, keeping the real extension
            with STORE.connect() as conn:
                r = conn.execute("SELECT title, original_name FROM attachments WHERE stored_name = ?", (name,)).fetchone()
            if r:
                base = (r["title"] or "").strip() or (r["original_name"] or "").rsplit(".", 1)[0]
                original = base if base.lower().endswith("." + ext) else f"{base}.{ext}"
        except NoDatabase:
            pass
        safe = re.sub(r'[^\w.\- ()]+', "_", original)[:150] or name
        disposition = "attachment" if download or ext not in INLINE_TYPES else "inline"
        data = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", ATTACH_TYPES.get(ext, "application/octet-stream"))
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Content-Disposition", f'{disposition}; filename="{safe}"')
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        # The browser's PDF viewer is itself an embedded object, so PDFs only get the framing rule.
        self.send_header("Content-Security-Policy", "frame-ancestors 'self'" if ext == "pdf" else
                         "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'self'")
        self.end_headers()
        self.wfile.write(data)

    # -- API ----------------------------------------------------------------
    def _api(self, method, parts, query, body):
        head = parts[0] if parts else ""

        if head == "state" and method == "GET":
            notice = None
            if STORE.path:
                try:
                    with STORE.connect() as conn:
                        notice = get_setting(conn, "upgrade_notice")
                except sqlite3.Error:
                    pass
            lan = {"enabled": self.server.lan, "local": self._is_local()}
            if self.server.lan and self._is_local():
                port = self.server.server_address[1]
                lan["urls"] = [f"http://{a}:{port}/?key={lan_key()}" for a in lan_addresses()]
            disk = installed_version()
            return {"restart_needed": disk != APP_VERSION, "installed_version": disk,
                    "lan": lan, "db_path": STORE.path, "configured": bool(STORE.path), "app_version": APP_VERSION,
                    "upgrade_notice": notice, "icon_emoji": ICON_EMOJI,
                    "demo": DEMO,
                    "config_file": str(CONFIG_FILE), "suggested_path": str(Path.home() / "Documents" / "peptides.sqlite")}
        if head == "withings":
            sub = parts[1] if len(parts) > 1 else ""
            if method == "GET" and not sub:
                with STORE.connect() as conn:
                    return withings_status(conn)
            if method == "POST" and sub == "config":
                self._local_only()
                w = withings_cfg()
                cid = (body.get("client_id") or "").strip()
                secret = (body.get("client_secret") or "").strip() or w.get("client_secret", "")
                cb = (body.get("callback_url") or "").strip()
                if not (cid and secret and cb):
                    raise ValueError("Client ID, secret and callback URL are all needed.")
                if not cb.lower().startswith("https://"):
                    raise ValueError("The callback URL must start with https:// (Withings does not accept localhost).")
                changed = cid != w.get("client_id") or cb != w.get("callback_url") or secret != w.get("client_secret")
                withings_save(client_id=cid, client_secret=secret, callback_url=cb,
                              **({"access_token": None, "refresh_token": None} if changed and w.get("refresh_token") else {}))
                return withings_status()
            if method == "POST" and sub == "auth-url":
                self._local_only()
                return {"url": withings_auth_url()}
            if method == "POST" and sub == "connect":
                self._local_only()
                withings_connect(body.get("pasted"))
                with STORE.connect() as conn:
                    return {"status": withings_status(conn), "sync": withings_sync(conn)}
            if method == "POST" and sub == "sync":
                with STORE.connect() as conn:
                    return {"status": withings_status(conn), "sync": withings_sync(conn, reset=bool(body.get("full")))}
            if method == "POST" and sub == "disconnect":
                self._local_only()
                withings_save(access_token=None, refresh_token=None, expires_at=None, userid=None, last_error=None)
                return withings_status()
        if head == "lan-key" and method == "POST":
            self._local_only()
            lan_key(new=True)
            return {"ok": True}
        if head == "database" and method == "POST":
            self._local_only()
            return {"db_path": STORE.open(body.get("path", ""), bool(body.get("create")))}
        if head == "pubchem" and method == "POST":
            if body.get("cid") not in (None, ""):
                return pubchem_record(body["cid"])
            return pubchem_lookup([body.get("name") or "", *split_aliases(body.get("aliases"))])
        if head == "images" and method == "POST":
            return {"name": save_image(body.get("data"))}
        if head == "pills" and method == "POST":
            return pill_lookup([body.get("name") or "", *split_aliases(body.get("aliases"))], body.get("ndc") or "")
        if head == "trials" and method == "POST":
            return clinical_trials([body.get("name") or "", *split_aliases(body.get("aliases"))], body.get("keyword") or "")
        if head == "label-import" and method == "POST":
            return label_import([body.get("name") or "", *split_aliases(body.get("aliases"))], body.get("setid") or "")
        if head == "experience-import" and method == "POST":
            return experience_from_page(url=body.get("url"), text=body.get("text"))
        if head == "source-recipes" and method == "POST" and len(parts) == 3 and parts[2] == "find":
            return find_with_recipe(int(parts[1]), [body.get("name") or "", *split_aliases(body.get("aliases"))])
        if head == "page-import" and method == "POST":
            names = [body.get("name") or "", *split_aliases(body.get("aliases"))]
            if (body.get("url") or "").strip():
                return with_recipe(page_import(url=body["url"]), names)
            return with_recipe(page_import(text=body.get("text"), source=body.get("source") or ""), names)

        with STORE.connect() as conn:
            if head == "summary" and method == "GET":
                return summary(conn)
            if head == "future_buys" and len(parts) == 3 and parts[2] == "orders" and method == "POST":
                return orders_from_buy(conn, int(parts[1]), body.get("item_ids"), body.get("order_date"))
            if head == "page-reads" and len(parts) == 1 and method == "GET":
                return list_page_reads(conn, coerce("int", query.get("compound_id")), query.get("name"))
            if head == "page-reads" and len(parts) == 1 and method == "POST":
                return save_page_read(conn, body)
            if head == "page-reads" and len(parts) == 2 and method == "GET":
                return get_page_read(conn, int(parts[1]))
            if head == "page-reads" and len(parts) == 2 and method == "DELETE":
                conn.execute("DELETE FROM page_reads WHERE id = ?", (int(parts[1]),))
                conn.commit()
                return {"ok": True}
            if head == "buy-reminders" and method == "GET":
                return buy_reminders(conn)
            if head == "buy-reminders" and method == "POST":
                return mark_buys_notified(conn, body.get("ids"))
            if head == "price-check" and method == "GET":
                return price_check(conn, query.get("item"), query.get("dose"), query.get("pack"), query.get("price"))
            if head == "levels" and method == "GET":
                hours = int(query.get("hours", 168))
                return active_levels(conn, max(1, min(hours, 24 * 365)))
            if head == "settings":
                if method == "GET":
                    return {r["key"]: json.loads(r["value"]) for r in conn.execute("SELECT * FROM settings")}
                if method == "PUT":
                    for k, v in body.items():
                        conn.execute("INSERT INTO settings(key, value) VALUES (?, ?) "
                                     "ON CONFLICT(key) DO UPDATE SET value = excluded.value", (k, json.dumps(v)))
                    conn.commit()
                    return {"ok": True}
            if head == "upgrade-notice" and method == "DELETE":
                conn.execute("DELETE FROM settings WHERE key = 'upgrade_notice'")
                conn.commit()
                return {"ok": True}
            if head == "backups" and method == "GET":
                return {"folder": str(backup_dir(STORE.path)), "app_version": APP_VERSION,
                        "schema_version": SCHEMA_VERSION, "kept_automatic": AUTO_BACKUPS_KEPT,
                        "changelog": [{"version": v, "text": t} for v, t in CHANGELOG],
                        "backups": list_backups(STORE.path)}
            if head == "backups" and method == "POST":
                try:
                    dest = backup_database(STORE.path, f"manual-v{APP_VERSION}")
                except (sqlite3.Error, OSError) as exc:
                    raise ValueError(f"Backup failed: {exc}") from exc
                return {"path": str(dest)}
            if head == "import" and method == "POST":
                return import_csv(conn, body.get("kind"), body.get("text") or "")
            if head == "experiences" and len(parts) == 3 and parts[2] == "protocol" and method == "POST":
                return {"protocol_id": experience_to_protocol(conn, int(parts[1]))}
            if head == "test-copies" and method == "GET" and len(parts) == 1:
                return test_copies_overview(conn)
            if head == "test-copies" and method == "POST" and len(parts) == 2 and parts[1] == "save":
                return save_test_copy(conn, body.get("url"))
            if head == "test-copies" and method == "POST" and len(parts) == 2 and parts[1] == "upload":
                return upload_test_copy(conn, body.get("url"), body.get("name"), body.get("data"))
            if head == "test-copies" and method == "POST" and len(parts) == 2 and parts[1] == "backup-missing":
                return backup_missing_tests(conn)
            if head == "test-copies" and method == "DELETE" and len(parts) == 2:
                return remove_test_copy(conn, int(parts[1]))
            if head == "source-recipes" and method == "GET" and len(parts) == 1:
                return list_recipes(conn)
            if head == "source-recipes" and method == "GET" and parts[1:] == ["example"]:
                return example_recipes(), "application/json; charset=utf-8", "source-recipe-example.json"
            if head == "source-recipes" and method == "POST" and parts[1:] == ["learn"]:  # New source: the address pattern
                url = str(body.get("url") or "").strip()
                host = recipe_host(url) if url else ""
                old = conn.execute("SELECT name FROM source_recipes WHERE host = ?", (host,)).fetchone() if host else None
                return {"host": host, "lookup": learn_lookup(url, [body.get("name") or ""]) if url else None,
                        "existing": old["name"] if old else None}
            if head == "source-recipes" and method == "GET" and parts[1:] == ["export"]:
                return export_recipes(conn), "application/json; charset=utf-8", f"source-recipes-{date.today()}.json"
            if head == "source-recipes" and method == "POST" and len(parts) == 1:
                return save_recipe(conn, body.get("host"), body.get("name"), body.get("mapping"), body.get("names") or [],
                                   url=body.get("url"), paste_only=body.get("paste_only"))
            if head == "source-recipes" and method == "POST" and parts[1:] == ["import"]:
                return import_recipes(conn, body.get("text") or "")
            if head == "source-recipes" and method == "PUT" and len(parts) == 2:
                if "lookup" in body:
                    return set_recipe_lookup(conn, int(parts[1]), body.get("lookup"))
                if "paste_only" in body:
                    return set_recipe_paste_only(conn, int(parts[1]), bool(body.get("paste_only")))
                return rename_recipe(conn, int(parts[1]), body.get("name"))
            if head == "source-recipes" and method == "POST" and len(parts) == 3 and parts[2] == "forget":
                return forget_recipe_heading(conn, int(parts[1]), body.get("heading"))
            if head == "source-recipes" and method == "POST" and len(parts) == 3 and parts[2] == "undo":
                return undo_recipe(conn, int(parts[1]))
            if head == "source-recipes" and method == "DELETE" and len(parts) == 2:
                conn.execute("DELETE FROM source_recipes WHERE id = ?", (int(parts[1]),))
                conn.commit()
                return {"ok": True}
            if head == "seed" and method == "GET":
                return STORE.seeds.status(conn)
            if head == "seed" and len(parts) == 2 and parts[1] == "restore" and method == "POST":
                return STORE.seeds.restore(conn, body.get("seed_id"))
            if head == "compounds-file" and method == "GET":
                return library_text(conn), "application/json; charset=utf-8", f"compounds-{date.today()}.json"
            if head == "compounds-file" and method == "POST":
                return import_compounds(conn, body.get("text") or "", bool(body.get("overwrite")))
            if head == "export" and method == "GET" and len(parts) == 2:
                table = parts[1].removesuffix(".csv")
                if table not in TABLES:
                    raise HttpError(404, "Unknown table")
                return export_csv(conn, table), "text/csv; charset=utf-8", f"{table}-{date.today()}.csv"
            if head in ARCHIVABLE and method == "POST":
                if len(parts) == 3 and parts[2] == "archive":
                    archive_row(conn, head, int(parts[1]), bool(body.get("archived", True)))
                    return {"ok": True}
                if len(parts) == 3 and parts[2] == "purge":
                    return {"purged": purge_rows(conn, head, int(parts[1]))}
                if len(parts) == 2 and parts[1] == "purge-archived":
                    return {"purged": purge_rows(conn, head)}
                if head == "inventory" and len(parts) == 2 and parts[1] == "archive-depleted":
                    return {"archived": archive_depleted(conn)}
            if head == "orders" and len(parts) == 3 and parts[2] == "to-inventory" and method == "POST":
                return {"inventory_id": order_to_inventory(conn, int(parts[1]))}
            if head == "inventory" and len(parts) == 3 and parts[2] == "open-vial" and method == "POST":
                open_vial(conn, int(parts[1]))
                return {"ok": True}
            if head == "compounds" and len(parts) == 3 and parts[2] == "detail" and method == "GET":
                return compound_detail(conn, int(parts[1]))
            if head == "compounds" and len(parts) == 3 and parts[2] == "merge" and method == "POST":
                into = coerce("int", body.get("into"))
                if not into:
                    raise ValueError("Choose the compound to merge into")
                merge_compounds(conn, int(parts[1]), into)
                return {"ok": True, "id": into}
            if head == "compounds" and len(parts) == 1 and method == "GET":
                return compounds_overview(conn)
            if head == "compounds" and len(parts) == 3 and parts[2] == "attachments":
                if method == "GET":
                    return list_attachments(conn, int(parts[1]))
                if method == "POST":
                    return {"id": add_attachment(conn, int(parts[1]), body)}
            if head == "compounds" and len(parts) == 4 and parts[2] == "attachments" and method == "DELETE":
                return unlink_attachment(conn, int(parts[3]), int(parts[1]))
            if head == "attachments" and len(parts) == 1 and method == "GET":
                return attachment_library(conn, coerce("int", query.get("for")))
            if head == "attachments" and len(parts) == 2 and method == "DELETE":
                delete_attachment(conn, int(parts[1]))
                return {"ok": True}
            if head == "attachments" and len(parts) == 2 and method == "PUT":
                rename_attachment(conn, int(parts[1]), body.get("title"))
                return {"ok": True}
            if head in TABLES:
                return self._crud(conn, method, head, parts[1] if len(parts) > 1 else None, query, body)
        raise HttpError(404, "Unknown endpoint")

    def _crud(self, conn, method, table, row_id, query, body):
        cols = TABLES[table]
        if method == "GET":
            if row_id:
                r = conn.execute(f"SELECT * FROM {table} WHERE id = ?", (int(row_id),)).fetchone()
                if not r:
                    raise LookupError("not found")
                r = dict(r)
                if table == "future_buys":
                    r["items"] = buy_items_by_buy(conn).get(r["id"], [])
                return r
            rows = [dict(r) for r in conn.execute(f"SELECT * FROM {table} ORDER BY {ORDER_BY[table]}")]
            if table == "future_buys":
                items = buy_items_by_buy(conn)
                for r in rows:
                    r["items"] = items.get(r["id"], [])
            if table == "inventory":  # the order number each row came from, for the list and the duplicate check
                numbers = dict(conn.execute("SELECT id, order_number FROM orders"))
                for r in rows:
                    r["order_number"] = numbers.get(r["order_id"])
            name_col = {"inventory": "item", "orders": "product"}.get(table)
            if name_col:  # the compound each row names (by name or alias), so the list can link to it
                index = compound_index(conn)
                for r in rows:
                    r["compound_id"] = match_compound(index, r[name_col])
            return rows
        if method == "DELETE" and row_id:
            linked = {r[0] for r in conn.execute("SELECT attachment_id FROM attachment_links WHERE compound_id = ?",
                                                 (int(row_id),))} if table == "compounds" else set()
            conn.execute(f"DELETE FROM {table} WHERE id = ?", (int(row_id),))
            if table == "inventory":
                sync_order_flags(conn)  # its order is no longer inventoried
            # its links went with it (ON DELETE CASCADE); attachments no other compound uses are deleted too
            files = delete_orphan_attachments(conn, linked) if linked else []
            conn.commit()
            remove_files(files)
            return {"ok": True}
        if method in ("POST", "PUT"):
            values = {c: coerce(t, body[c]) for c, t in cols.items() if c in body}
            buy_items = clean_buy_items(body["items"]) if table == "future_buys" and "items" in body else None
            if table == "orders":
                if "dose_text" in values:
                    values["dose_amount"], values["dose_unit"] = parse_dose(values["dose_text"])
                values.pop("coa_recorded", None)  # indicators, set by sync_order_flags
                values.pop("inventoried", None)
                compact_tests(values)
                check_order_number(conn, values, int(row_id) if row_id else None)
            if table == "inventory" and values.get("order_id"):
                check_inventory_order(conn, values["order_id"], int(row_id) if row_id else None)
            if table == "inventory" and values.get("on_hand_amount") is None and (method == "POST" or "on_hand_amount" in values):
                # Dose on hand left blank: work it out from on hand × pills per strip × strength
                values["on_hand_amount"] = dose_on_hand(values.get("on_hand_count"), values.get("per_unit"),
                                                        values.get("strength"))
            if table == "sources":
                check_source(values)
            if table == "experiences":
                check_experience(conn, values)
            if table == "doses":
                check_dose(conn, values, int(row_id) if row_id else None)
            if table == "journal_notes":
                check_journal_note(values)
                if method == "POST" and not values.get("noted_at"):
                    values["noted_at"] = datetime.now().isoformat(timespec="minutes")
                if method == "POST" and not (values.get("text") or values.get("rating")):
                    raise ValueError("Write something, or give it a rating")
            if table == "future_buys":
                if method == "POST":
                    values.setdefault("item", None)
                check_future_buy(values, buy_items)
            if table == "compounds":
                values = tidy_routes(prepare_compound(conn, values, int(row_id) if row_id else None))
            required = {"protocols": "compound", "doses": "compound", "recons": "compound", "compounds": "name", "sources": "name",
                        "metrics": "kind", "inventory": "item", "experiences": "compound_id",
                        "future_buys": "item"}.get(table)
            if method == "POST" and required and not values.get(required):
                raise ValueError(f"'{required}' is required")
            if table == "metrics" and method == "POST" and not values.get("source"):
                values["source"] = "manual"
            if table == "recons" and method == "POST" and not values.get("made_on"):
                values["made_on"] = date.today().isoformat()
            if table == "doses" and method == "POST" and not values.get("taken_at"):
                values["taken_at"] = datetime.now().isoformat(timespec="minutes")
            if not values and buy_items is None:
                raise ValueError("No recognised fields in request")
            if method == "POST" and not row_id:
                keys = list(values)
                cur = conn.execute(f"INSERT INTO {table} ({', '.join(keys)}) VALUES ({', '.join('?' * len(keys))})",
                                   [values[k] for k in keys])
                new_id = cur.lastrowid
                if buy_items is not None:
                    save_buy_items(conn, new_id, buy_items)
                created = ensure_compounds(conn, [values.get("product")]) if table == "orders" else []
                if table in ("orders", "inventory"):
                    sync_order_flags(conn)
                conn.commit()
                return {"id": new_id, "new_compounds": created}
            if method == "PUT" and row_id:
                if table == "sources" and "name" in values:
                    if not values["name"]:
                        raise ValueError("'name' is required")
                    old = conn.execute("SELECT name FROM sources WHERE id = ?", (int(row_id),)).fetchone()
                    if old:
                        rename_source(conn, old["name"], values["name"])
                if values:
                    sets = ", ".join(f"{k} = ?" for k in values)
                    cur = conn.execute(f"UPDATE {table} SET {sets} WHERE id = ?", [*values.values(), int(row_id)])
                    if not cur.rowcount:
                        raise LookupError("not found")
                elif not conn.execute(f"SELECT 1 FROM {table} WHERE id = ?", (int(row_id),)).fetchone():
                    raise LookupError("not found")
                if buy_items is not None:
                    save_buy_items(conn, int(row_id), buy_items)
                created = ensure_compounds(conn, [values.get("product")]) if table == "orders" else []
                if table in ("orders", "inventory"):
                    sync_order_flags(conn)
                conn.commit()
                return {"ok": True, "new_compounds": created}
        raise HttpError(405, "Method not allowed")


# --------------------------------------------------------------------------- Withings

# Body metrics from Withings' public API (OAuth 2). Withings does not accept localhost as a callback, so the person

# registers any HTTPS address as the app's callback, approves access in the browser, and pastes the address they land

# on (it carries ?code=...&state=...) into Settings. The code is good for 30 seconds; the tokens that come back are

# renewed automatically (access 3 hours, refresh about a year). Credentials and tokens are kept in the config file on

# this computer, not in the database; what was synced up to is kept in the database (settings). Readings go into

# `metrics` with source 'withings' and an ext_id, so a later sync updates a reading instead of adding it twice.

WITHINGS_AUTH_URL = "https://account.withings.com/oauth2_user/authorize2"

WITHINGS_API = "https://wbsapi.withings.net"

WITHINGS_SCOPES = "user.info,user.metrics,user.activity"

KG_TO_LB = 2.20462262185

M_TO_MI = 1 / 1609.344

# getmeas meastype -> (kind, unit, factor)

WITHINGS_MEAS = {

    1: ("weight", "lb", KG_TO_LB), 5: ("lean_mass", "lb", KG_TO_LB), 6: ("body_fat", "%", 1),

    8: ("fat_mass", "lb", KG_TO_LB), 76: ("muscle_mass", "lb", KG_TO_LB), 77: ("hydration", "lb", KG_TO_LB),

    88: ("bone_mass", "lb", KG_TO_LB),

    9: ("bp_diastolic", "mmHg", 1), 10: ("bp_systolic", "mmHg", 1), 11: ("pulse", "bpm", 1), 54: ("spo2", "%", 1),

    91: ("pwv", "m/s", 1), 123: ("vo2max", "ml/min/kg", 1), 140: ("vascular_age", "years", 1),

}

# sleep summary field -> (kind, unit, factor)

WITHINGS_SLEEP = {

    "total_sleep_time": ("sleep_hours", "h", 1 / 3600), "deepsleepduration": ("sleep_deep", "h", 1 / 3600),

    "lightsleepduration": ("sleep_light", "h", 1 / 3600), "remsleepduration": ("sleep_rem", "h", 1 / 3600),

    "sleep_score": ("sleep_score", "score", 1), "hr_average": ("sleep_hr", "bpm", 1), "wakeupcount": ("sleep_wakeups", "times", 1),

}

# daily activity field -> (kind, unit, factor)

WITHINGS_ACTIVITY = {

    "steps": ("steps", "steps", 1), "distance": ("distance", "mi", M_TO_MI), "active": ("active_minutes", "min", 1 / 60),

    "calories": ("active_calories", "kcal", 1),

}

WITHINGS_FIRST_DAYS = 365   # sleep and activity history fetched on the first sync

WITHINGS_OVERLAP_DAYS = 3   # later syncs re-read the last few days (today's steps keep changing)

WITHINGS_LOCK = threading.Lock()





def withings_cfg():

    return load_config().get("withings") or {}





def withings_save(**changes):

    cfg = load_config()

    w = cfg.get("withings") or {}

    w.update(changes)

    cfg["withings"] = {k: v for k, v in w.items() if v not in (None, "")}

    save_config(cfg)





def withings_post(path, params, token=None):

    """POST form data to the Withings API; returns `body`. Withings answers HTTP 200 with its own status code."""

    data = urlencode(params).encode()

    headers = {"Content-Type": "application/x-www-form-urlencoded", "User-Agent": f"PeptideTracker/{APP_VERSION}"}

    if token:

        headers["Authorization"] = f"Bearer {token}"

    req = urllib.request.Request(WITHINGS_API + path, data=data, headers=headers, method="POST")

    try:

        with urllib.request.urlopen(req, timeout=30) as resp:

            out = json.loads(resp.read().decode("utf-8"))

    except (urllib.error.URLError, OSError, ValueError) as exc:

        raise ValueError(f"Could not reach Withings: {exc}") from exc

    status = out.get("status")

    if status == 0:

        return out.get("body") or {}

    raise WithingsError(status, out.get("error") or "")





class WithingsError(ValueError):

    MESSAGES = {

        100: "No data", 304: "The approval code is wrong or has expired (it lasts 30 seconds). Connect again.",

        293: "The callback URL doesn't match the one registered for your Withings app.",

        342: "Withings rejected the Client ID or secret.", 343: "Withings sign-in has expired.",

        601: "Withings is limiting requests. Try again in a few minutes.",

    }



    def __init__(self, status, detail=""):

        self.status = status

        super().__init__(f"Withings: {self.MESSAGES.get(status, f'error {status}')}{f' ({detail})' if detail and status not in self.MESSAGES else ''}")





def withings_status(conn=None):

    w = withings_cfg()

    out = {"configured": bool(w.get("client_id") and w.get("client_secret") and w.get("callback_url")),

           "connected": bool(w.get("refresh_token")), "client_id": w.get("client_id", ""),

           "callback_url": w.get("callback_url", ""), "has_secret": bool(w.get("client_secret")),

           "last_sync": w.get("last_sync"), "last_error": w.get("last_error")}

    if conn is not None:

        out["readings"] = conn.execute("SELECT COUNT(*) FROM metrics WHERE source = 'withings'").fetchone()[0]

    return out





def withings_auth_url():

    w = withings_cfg()

    if not (w.get("client_id") and w.get("callback_url")):

        raise ValueError("Enter your Withings app's Client ID, secret and callback URL first.")

    state = secrets.token_urlsafe(12)

    withings_save(pending_state=state, pending_at=int(time.time()))

    return f"{WITHINGS_AUTH_URL}?" + urlencode({"response_type": "code", "client_id": w["client_id"], "scope": WITHINGS_SCOPES,

                                                "redirect_uri": w["callback_url"], "state": state})





def withings_connect(pasted):

    """Finish connecting from the pasted callback address (or the bare code)."""

    w = withings_cfg()

    text = (pasted or "").strip()

    if not text:

        raise ValueError("Paste the address from the Withings tab.")

    q = parse_qs(urlparse(text).query) if "code=" in text else {}

    code = (q.get("code") or [text if re.fullmatch(r"[A-Za-z0-9._~-]{10,}", text) else ""])[0]

    if q.get("error"):

        raise ValueError(f"Withings: {q['error'][0]} (access was not granted)")

    if not code:

        raise ValueError("No code found. Paste the whole address from the page Withings sent you to.")

    state = (q.get("state") or [""])[0]

    if state and not hmac.compare_digest(state, w.get("pending_state", "")):

        raise ValueError("That address is from an older Connect. Click Connect again.")

    body = withings_post("/v2/oauth2", {"action": "requesttoken", "grant_type": "authorization_code", "client_id": w["client_id"],

                                        "client_secret": w["client_secret"], "code": code, "redirect_uri": w["callback_url"]})

    withings_store_tokens(body)

    withings_save(pending_state=None, pending_at=None, last_error=None)





def withings_store_tokens(body):

    if not body.get("access_token") or not body.get("refresh_token"):

        raise ValueError("Withings did not return tokens.")

    withings_save(access_token=body["access_token"], refresh_token=body["refresh_token"],

                  expires_at=int(time.time()) + int(body.get("expires_in") or 10800) - 120, userid=str(body.get("userid") or ""))





def withings_token(force=False):

    w = withings_cfg()

    if not w.get("refresh_token"):

        raise ValueError("Withings isn't connected.")

    if not force and w.get("access_token") and int(w.get("expires_at") or 0) > time.time():

        return w["access_token"]

    body = withings_post("/v2/oauth2", {"action": "requesttoken", "grant_type": "refresh_token", "client_id": w["client_id"],

                                        "client_secret": w["client_secret"], "refresh_token": w["refresh_token"]})

    withings_store_tokens(body)  # the refresh token rotates: always keep the new one

    return body["access_token"]





def withings_call(path, params):

    """An API call with the current token, renewing it once if Withings says it is no longer valid."""

    try:

        return withings_post(path, params, withings_token())

    except WithingsError as exc:

        if exc.status != 343:

            raise

        return withings_post(path, params, withings_token(force=True))





def withings_paged(path, params, key):

    rows, offset = [], None

    for _ in range(200):  # Withings pages with more=1 and offset

        body = withings_call(path, {**params, **({"offset": offset} if offset else {})})

        rows += body.get(key) or []

        if not body.get("more"):

            return rows, body

        offset = body.get("offset")

    return rows, body





def _local_day(ts):

    return datetime.fromtimestamp(int(ts)).date().isoformat()





def _local_time(ts):

    return datetime.fromtimestamp(int(ts)).isoformat(timespec="minutes")





def withings_upsert(conn, rows):

    """rows: (ext_id, recorded_on, recorded_at, kind, value, unit). Returns how many were new."""

    before = conn.total_changes

    new = 0

    for ext_id, day, at, kind, value, unit in rows:

        cur = conn.execute("INSERT INTO metrics(recorded_on, recorded_at, kind, value, unit, source, ext_id) VALUES (?,?,?,?,?, 'withings', ?) "

                           "ON CONFLICT(ext_id) DO NOTHING", (day, at, kind, value, unit, ext_id))

        if cur.rowcount:

            new += 1

        else:

            conn.execute("UPDATE metrics SET recorded_on = ?, recorded_at = ?, kind = ?, value = ?, unit = ? WHERE ext_id = ?",

                         (day, at, kind, value, unit, ext_id))

    return new, conn.total_changes - before





def withings_measure_rows(groups):

    out = []

    for g in groups:

        if g.get("category", 1) != 1:  # 2 = goals, not measurements

            continue

        for m in g.get("measures") or []:

            spec = WITHINGS_MEAS.get(m.get("type"))

            if not spec or m.get("value") is None:

                continue

            kind, unit, factor = spec

            value = round(m["value"] * (10 ** m.get("unit", 0)) * factor, 2)

            out.append((f"withings:m:{g.get('grpid')}:{m['type']}", _local_day(g["date"]), _local_time(g["date"]), kind, value, unit))

    return out





def withings_series_rows(items, fields, prefix):

    """Sleep summaries and daily activity: one reading per field per day (or per sleep, keyed by its start)."""

    out = []

    for it in items:

        data = it.get("data") if isinstance(it.get("data"), dict) else it

        day = it.get("date") or (_local_day(it["enddate"]) if it.get("enddate") else None)

        if not day:

            continue

        key = it.get("startdate") or day

        at = _local_time(it["startdate"]) if it.get("startdate") else None

        for field, (kind, unit, factor) in fields.items():

            v = data.get(field)

            if v is None or v == "":

                continue

            try:

                value = round(float(v) * factor, 2)

            except (TypeError, ValueError):

                continue

            out.append((f"withings:{prefix}:{key}:{field}", day, at, kind, value, unit))

    return out





def withings_sync(conn, reset=False):

    """Fetch new measurements, sleep and activity. Returns counts. Serialised: one sync at a time."""

    if not WITHINGS_LOCK.acquire(blocking=False):

        raise ValueError("A Withings sync is already running.")

    try:

        today = date.today()

        last_meas = 0 if reset else int(get_setting(conn, "withings_meas_update", 0) or 0)

        params = {"action": "getmeas", "category": 1, "meastypes": ",".join(str(t) for t in WITHINGS_MEAS)}

        if last_meas:

            params["lastupdate"] = last_meas

        groups, body = withings_paged("/measure", params, "measuregrps")

        new_m, _ = withings_upsert(conn, withings_measure_rows(groups))

        if body.get("updatetime"):

            set_setting(conn, "withings_meas_update", int(body["updatetime"]))



        def since(key):

            last = None if reset else get_setting(conn, key)

            start = (date.fromisoformat(last) - timedelta(days=WITHINGS_OVERLAP_DAYS)) if last else today - timedelta(days=WITHINGS_FIRST_DAYS)

            return start.isoformat()



        rng = lambda key: {"startdateymd": since(key), "enddateymd": today.isoformat()}

        try:

            sleep, _ = withings_paged("/v2/sleep", {"action": "getsummary", **rng("withings_sleep_day"),

                                                     "data_fields": ",".join(WITHINGS_SLEEP)}, "series")

        except WithingsError as exc:

            if exc.status in (100,):

                sleep = []

            else:  # a field name it doesn't know: ask for its default set instead

                sleep, _ = withings_paged("/v2/sleep", {"action": "getsummary", **rng("withings_sleep_day")}, "series")

        new_s, _ = withings_upsert(conn, withings_series_rows(sleep, WITHINGS_SLEEP, "s"))

        try:

            acts, _ = withings_paged("/v2/measure", {"action": "getactivity", **rng("withings_activity_day"),

                                                      "data_fields": ",".join(WITHINGS_ACTIVITY)}, "activities")

        except WithingsError as exc:

            if exc.status in (100,):

                acts = []

            else:

                acts, _ = withings_paged("/v2/measure", {"action": "getactivity", **rng("withings_activity_day")}, "activities")

        new_a, _ = withings_upsert(conn, withings_series_rows(acts, WITHINGS_ACTIVITY, "a"))

        set_setting(conn, "withings_sleep_day", today.isoformat())

        set_setting(conn, "withings_activity_day", today.isoformat())

        conn.commit()

        result = {"measurements": new_m, "sleep": new_s, "activity": new_a,

                  "groups": len(groups), "nights": len(sleep), "days": len(acts)}

        withings_save(last_sync=datetime.now().isoformat(timespec="minutes"), last_error=None)

        return result

    except ValueError as exc:

        withings_save(last_error=str(exc))

        raise

    finally:

        WITHINGS_LOCK.release()





def withings_background():

    """While the app runs: sync shortly after start, then every 6 hours (Withings asks for no more than every 10 minutes)."""

    def loop():

        time.sleep(20)

        while True:

            if withings_cfg().get("refresh_token") and STORE.path and not DEMO:

                try:

                    with STORE.connect() as conn:

                        withings_sync(conn)

                except Exception as exc:  # recorded for Settings; the app keeps running

                    withings_save(last_error=str(exc)[:300])

            time.sleep(6 * 3600)

    threading.Thread(target=loop, daemon=True, name="withings-sync").start()





def installed_version():
    """APP_VERSION as written in app.py on disk now. It differs from the running APP_VERSION after an update (a git
    pull) until the app is restarted; meanwhile the browser already loads the new pages, which the old server
    doesn't fully understand, so the app says to restart."""
    try:
        m = re.search(r'^APP_VERSION = "([^"]+)"', Path(__file__).read_text(encoding="utf-8"), re.M)
        return m.group(1) if m else APP_VERSION
    except OSError:
        return APP_VERSION


# --------------------------------------------------------------------------- LAN access
# With --lan the server also listens on this computer's network address. The computer itself (127.0.0.1) needs no
# key; any other device must present the access key once (a link with ?key=...), which sets a cookie. The key lives
# in the config file and "New key" in Settings replaces it, locking out every device that had the old one.
LAN_COOKIE = "pt_key"


def lan_key(new=False):
    cfg = load_config()
    if new or not cfg.get("lan_key"):
        cfg["lan_key"] = secrets.token_urlsafe(18)
        save_config(cfg)
    return cfg["lan_key"]


_LAN_CACHE = {"at": 0.0, "addrs": []}


def lan_addresses():
    """This computer's IPv4 addresses on the local network (no traffic is sent to find them). Cached for a minute:
    the host check asks on every request, and the address can change (DHCP, another network)."""
    if time.monotonic() - _LAN_CACHE["at"] < 60:
        return _LAN_CACHE["addrs"]
    found = []
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("192.0.2.1", 9))  # a documentation address: connect() on UDP only picks the outgoing interface
            found.append(s.getsockname()[0])
    except OSError:
        pass
    try:
        found += socket.gethostbyname_ex(socket.gethostname())[2]
    except OSError:
        pass
    keep = []
    for a in dict.fromkeys(found):
        try:
            ip = ipaddress.ip_address(a)
        except ValueError:
            continue
        if ip.version == 4 and not ip.is_loopback and not ip.is_link_local and ip.is_private:
            keep.append(a)
    _LAN_CACHE.update(at=time.monotonic(), addrs=keep)
    return keep


# --------------------------------------------------------------------------- entry point

LOCKED_PAGE = """<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Peptide Tracker: access key needed</title>
<style>body{margin:0;font:15px/1.5 system-ui,sans-serif;background:#f4f6f8;color:#17212b;display:grid;place-items:center;min-height:100vh}
main{max-width:420px;margin:16px;background:#fff;border:1px solid #e1e6ea;border-radius:14px;padding:24px}
h1{font:600 20px Georgia,serif;margin:0 0 8px}p{margin:0 0 10px;color:#5f6b76}
@media(prefers-color-scheme:dark){body{background:#0e1418;color:#e6edf2}main{background:#151d23;border-color:#26323b}p{color:#93a1ad}}</style></head>
<body><main><h1>Access key needed</h1><p>This device has not been given access to Peptide Tracker yet.</p>
<p>On the computer running it, open <b>Settings &rsaquo; LAN access</b> and open that link on this device. It is remembered
after the first time.</p></main></body></html>"""


class Server(ThreadingHTTPServer):
    lan = False
    verbose = False  # main() sets these from the command line
    # On Windows SO_REUSEADDR lets a second process bind a port that is already in use, so two copies of the
    # app (say a demo next to your own session) would share one port. Ask for the port exclusively instead.
    allow_reuse_address = os.name != "nt"

    def server_bind(self):
        if os.name == "nt" and hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def main():
    ap = argparse.ArgumentParser(description="Local peptide inventory / order / dosing dashboard.")
    ap.add_argument("--db", help="SQLite database path (created if missing). Remembered for next time.")
    ap.add_argument("--port", type=int, help="Port to listen on (default 8765, or 8766 with --demo).")
    ap.add_argument("--demo", action="store_true",
                    help="Demo mode: random sample orders, inventory and doses in a temporary database; your "
                         "database is not opened.")
    ap.add_argument("--no-browser", action="store_true", help="Do not open a browser window.")
    ap.add_argument("--import", dest="imports", action="append", default=[], metavar="KIND=CSV",
                    help="Import a spreadsheet export before starting, e.g. orders=Order.csv, inventory=Inventory.csv or sources=Sources.csv")
    ap.add_argument("--verbose", action="store_true", help="Log every HTTP request.")
    ap.add_argument("--seed", help="Starter compounds file to use instead of library/seed.json (for reviewing a new "
                                   "batch, usually with --demo).")
    ap.add_argument("--lan", action="store_true",
                    help="Also serve on this computer's network address, so a phone or another computer on your "
                         "network can open it. Other devices need the access key link shown at start and in Settings.")
    args = ap.parse_args()
    if args.seed:
        STORE.seeds = Seeds(os.path.abspath(args.seed))

    db_path = None if args.demo else args.db or load_config().get("db_path")
    if args.demo:
        if args.db or args.imports:
            sys.exit("--demo can't be combined with --db or --import")
        start_demo()
    if db_path:
        try:
            STORE.open(os.path.abspath(db_path), create=True)
        except ValueError as exc:
            print(f"Could not open database {db_path}: {exc}", file=sys.stderr)
            if args.db:
                sys.exit(2)

    for spec in args.imports:
        kind, _, path = spec.partition("=")
        if not STORE.path:
            sys.exit("--import needs a database: pass --db PATH")
        with STORE.connect() as conn:
            text = Path(path).read_text(encoding="utf-8-sig")
            print(f"{kind}: {import_csv(conn, kind.strip().lower(), text)}")

    server = None
    args.port = args.port or (8766 if args.demo else 8765)
    for port in range(args.port, args.port + 20):
        try:
            server = Server(("0.0.0.0" if args.lan else "127.0.0.1", port), Handler)
            break
        except OSError:
            continue
    if not server:
        sys.exit(f"No free port between {args.port} and {args.port + 19}")
    server.verbose = args.verbose
    server.lan = args.lan
    url = f"http://127.0.0.1:{server.server_address[1]}/"
    print(f"Peptide Tracker {APP_VERSION} running at {url}")
    if args.lan:
        addrs = lan_addresses()
        print("LAN access is ON. On another device on your network, open:")
        for a in addrs or ["(no network address found)"]:
            print(f"  http://{a}:{server.server_address[1]}/?key={lan_key()}")
        print("  Keep that link private: it gives full access. Settings > LAN access can issue a new key.")
    if DEMO:
        print("DEMO MODE: sample data in a temporary database (deleted on exit). Your database is not opened.")
    else:
        print(f"Database: {STORE.path or '(not set: choose one in the browser)'}")
    print("Press Ctrl+C to stop.")
    if not DEMO:
        withings_background()
    if not args.no_browser:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()
