"""Future buys: validation, list order, source renames and the CSV export, through the HTTP API."""
from tests.support import ApiTestCase, app


class FutureBuys(ApiTestCase):
    def test_check_future_buy_tidies_values(self):
        v = {"status": "Maybe", "link": "example.com/deal"}
        app.check_future_buy(v)
        self.assertEqual((v["status"], v["link"]), ("open", "https://example.com/deal"))
        v = {"status": "BOUGHT"}
        app.check_future_buy(v)
        self.assertEqual(v["status"], "bought")
        with self.assertRaises(ValueError):
            app.check_future_buy({"link": "ftp://example.com/x"})
        with self.assertRaises(ValueError):
            app.check_future_buy({"item": None})

    def test_lifecycle_and_order(self):
        status, err = self.call("POST", "future_buys", {"notes": "no name"})
        self.assertEqual(status, 400)
        self.assertIn("name", err["error"])
        _, late = self.call("POST", "future_buys", {"item": "Late deal", "expires_on": "2099-02-01"})
        _, soon = self.call("POST", "future_buys", {"item": "Soon deal", "expires_on": "2099-01-01",
                                                    "items": [{"item": "Kit", "price": 55.5}],
                                                    "images": [{"kind": "url", "url": "https://example.com/ad.png"}]})
        _, undated = self.call("POST", "future_buys", {"item": "Someday"})
        _, done = self.call("POST", "future_buys", {"item": "Done deal", "expires_on": "2098-01-01", "status": "bought"})
        _, rows = self.call("GET", "future_buys")
        # open first, soonest end first, undated after dated; closed ones last
        self.assertEqual([r["item"] for r in rows], ["Soon deal", "Late deal", "Someday", "Done deal"])
        first = rows[0]
        self.assertEqual((first["status"], first["items"][0]["price"]), ("open", 55.5))
        self.assertIn("ad.png", first["images"])
        status, err = self.call("PUT", f"future_buys/{soon['id']}", {"item": ""})
        self.assertEqual(status, 400)
        status, _ = self.call("PUT", f"future_buys/{soon['id']}", {"status": "passed"})
        self.assertEqual(status, 200)
        _, row = self.call("GET", f"future_buys/{soon['id']}")
        self.assertEqual(row["status"], "passed")
        for r in (late, soon, undated, done):
            self.assertEqual(self.call("DELETE", f"future_buys/{r['id']}")[0], 200)

    def test_source_rename_and_csv(self):
        _, src = self.call("POST", "sources", {"name": "Deal Shop"})
        _, buy = self.call("POST", "future_buys", {"item": "Kit", "source": "Deal Shop", "expires_on": "12/31/2099"})
        self.call("PUT", f"sources/{src['id']}", {"name": "Deal Shop 2"})
        _, row = self.call("GET", f"future_buys/{buy['id']}")
        self.assertEqual((row["source"], row["expires_on"]), ("Deal Shop 2", "2099-12-31"))
        status, text = self.call("GET", "export/future_buys.csv")
        self.assertEqual(status, 200)
        self.assertTrue(text.startswith("id,item,source,link,expires_on"))
        self.assertIn(",items", text.splitlines()[0])
        self.assertIn("Deal Shop 2", text)

    def test_items_in_a_deal(self):
        status, buy = self.call("POST", "future_buys", {"item": "", "expires_on": "2099-03-01", "items": [
            {"item": "Semaglutide", "dose_text": "5 mg", "pack_size": "10", "quantity": "2", "price": "80"},
            {"item": "KPV", "dose_text": "10mg", "price": 30, "mark": "SKIP"},
            {"item": "  ", "price": 5},  # no name: dropped
            {"item": "GHK-Cu", "mark": "whatever"}]})
        self.assertEqual(status, 200)
        _, row = self.call("GET", f"future_buys/{buy['id']}")
        self.assertEqual(row["item"], "Semaglutide, KPV +1")  # named after its items
        items = row["items"]
        self.assertEqual([i["item"] for i in items], ["Semaglutide", "KPV", "GHK-Cu"])
        self.assertEqual((items[0]["dose_amount"], items[0]["dose_unit"], items[0]["quantity"], items[0]["price"]),
                         (5.0, "mg", 2.0, 80.0))
        self.assertTrue(items[0]["compound_id"])  # linked to the starter compound
        self.assertEqual([i["mark"] for i in items], ["interested", "skip", "interested"])
        # editing only the items keeps the rest; an empty name with items is named again
        self.call("PUT", f"future_buys/{buy['id']}", {"items": [{"item": "BPC-157", "price": 40}]})
        _, row = self.call("GET", f"future_buys/{buy['id']}")
        self.assertEqual(([i["item"] for i in row["items"]], row["expires_on"]), (["BPC-157"], "2099-03-01"))
        _, text = self.call("GET", "export/future_buys.csv")
        self.assertIn("BPC-157 @ 40", text)
        self.call("DELETE", f"future_buys/{buy['id']}")
        with app.STORE.connect() as c:
            self.assertEqual(c.execute("SELECT COUNT(*) FROM future_buy_items").fetchone()[0], 0)

    def test_schema_31_price_becomes_the_first_line(self):
        with app.STORE.connect() as c:
            c.execute("INSERT INTO future_buys (item, price) VALUES ('GHK-Cu KPV sale', 99)")
            app.move_buy_prices(c)
            app.move_buy_prices(c)  # running it again adds nothing
            rows = c.execute("SELECT item, price, mark FROM future_buy_items").fetchall()
            self.assertEqual([tuple(r) for r in rows], [("GHK-Cu KPV sale", 99.0, "interested")])
            self.assertIsNone(c.execute("SELECT price FROM future_buys").fetchone()[0])

    def test_unit_prices(self):
        self.assertEqual(app.unit_prices(60, "10", 10, "mg"), {"per_unit": 6.0, "per_amount": 0.6, "amount_unit": "mg"})
        self.assertEqual(app.unit_prices(30, None, 500, "mcg")["per_amount"], 60.0)  # 500 mcg = 0.5 mg
        self.assertEqual(app.unit_prices(100, "10x10", 5, "mg")["per_unit"], 1.0)  # 100 pills
        self.assertEqual(app.unit_prices(150, "kit of 10", 5, "mg")["per_unit"], 15.0)
        self.assertEqual(app.unit_prices(200, "", 100, "iu")["amount_unit"], "iu")
        self.assertIsNone(app.unit_prices(50, "", None, None)["per_amount"])
        self.assertIsNone(app.unit_prices(None, "10", 10, "mg")["per_unit"])

    def test_price_history_and_check(self):
        self.call("POST", "orders", {"order_date": "2026-01-10", "product": "Semaglutide", "dose_text": "5mg",
                                     "pack_size": "10", "quantity": 2, "price": 200, "source": "Shop A"})
        self.call("POST", "orders", {"order_date": "2026-03-01", "product": "semaglutide 5mg", "dose_text": "5mg",
                                     "price": 12, "source": "Shop B"})
        self.call("POST", "orders", {"order_date": "2026-04-01", "product": "Semaglutide", "dose_text": "5mg"})  # no price
        self.call("POST", "future_buys", {"item": "Sale", "source": "Shop C", "items": [
            {"item": "Semaglutide", "dose_text": "5mg", "pack_size": "10", "price": 80, "mark": "skip"}]})
        _, compounds = self.call("GET", "compounds")
        sema = next(c for c in compounds if c["name"] == "Semaglutide")
        _, d = self.call("GET", f"compounds/{sema['id']}/detail")
        prices = d["prices"]
        self.assertEqual([p["kind"] for p in prices[:2]], ["paid", "paid"])
        self.assertEqual(len(prices), 3)
        first = prices[0]  # total price 200 for 2 boxes of 10 vials of 5 mg
        self.assertEqual((first["per_pack"], first["per_unit"], first["per_amount"]), (100.0, 10.0, 2.0))
        quote = next(p for p in prices if p["kind"] == "quoted")
        self.assertEqual((quote["per_unit"], quote["source"], quote["mark"], quote["label"]), (8.0, "Shop C", "skip", "Sale"))
        _, r = self.call("GET", "price-check?item=Semaglutide%205mg&dose=5mg&pack=10&price=90")
        self.assertEqual((r["compound"], r["basis"], r["paid_count"]), ("Semaglutide", "per_amount", 2))
        self.assertEqual(r["last_paid"]["source"], "Shop B")
        self.assertEqual(r["lowest_paid"]["per_amount"], 2.0)
        self.assertEqual(r["quote"]["per_amount"], 1.8)
        _, r = self.call("GET", "price-check?item=Nothing%20like%20it")
        self.assertIsNone(r["compound_id"])
        # with "price is per unit", an order price is for one box
        self.call("PUT", "settings", {"price_is_per_unit": True})
        _, d = self.call("GET", f"compounds/{sema['id']}/detail")
        self.assertEqual(d["prices"][0]["per_unit"], 20.0)
    def test_reminders_window_and_once_a_day(self):
        from datetime import date, timedelta
        today = date.today()
        day = lambda n: (today + timedelta(days=n)).isoformat()
        ids = {}
        for name, n, status in (("Today", 0, "open"), ("Week", 7, "open"), ("Later", 8, "open"), ("Gone", -1, "open"),
                                ("Done", 2, "bought")):
            _, r = self.call("POST", "future_buys", {"item": name, "expires_on": day(n), "status": status, "items": [
                {"item": "GHK-Cu"}, {"item": "KPV", "mark": "skip"}]})
            ids[name] = r["id"]
        _, due = self.call("GET", "buy-reminders")
        self.assertEqual([(d["item"], d["days_left"]) for d in due], [("Today", 0), ("Week", 7)])
        self.assertEqual(due[0]["items"], ["GHK-Cu"])  # skipped items aren't reminded
        self.assertFalse(due[0]["notified_today"])
        _, s = self.call("GET", "summary")
        self.assertEqual([d["item"] for d in s["attention"]["ending_soon"]], ["Today", "Week"])
        self.call("POST", "buy-reminders", {"ids": [ids["Today"], "x"]})
        _, due = self.call("GET", "buy-reminders")
        self.assertEqual([d["notified_today"] for d in due], [True, False])
        with app.STORE.connect() as c:  # the next day it is due again
            self.assertFalse(app.buy_reminders(c, today + timedelta(days=1))[0]["notified_today"])
    def test_orders_from_a_deal(self):
        _, buy = self.call("POST", "future_buys", {"item": "Big sale", "source": "Shop Z", "link": "https://example.com/z",
                                                   "items": [{"item": "Semaglutide", "dose_text": "5mg", "pack_size": "10",
                                                              "quantity": 2, "price": 80},
                                                             {"item": "KPV", "price": 30},
                                                             {"item": "TB-500", "mark": "skip"}]})
        _, row = self.call("GET", f"future_buys/{buy['id']}")
        sema, kpv, _tb = row["items"]
        status, err = self.call("POST", f"future_buys/{buy['id']}/orders", {"item_ids": []})
        self.assertEqual(status, 400)
        _, r = self.call("POST", f"future_buys/{buy['id']}/orders", {"item_ids": [sema["id"]], "order_date": "2026-11-20"})
        self.assertEqual((len(r["orders"]), r["status"]), (1, "open"))  # KPV is still wanted
        _, order = self.call("GET", f"orders/{r['orders'][0]['id']}")
        self.assertEqual((order["product"], order["dose_text"], order["pack_size"], order["quantity"], order["price"],
                          order["source"], order["order_link"], order["order_date"], order["received"]),
                         ("Semaglutide", "5mg", "10", 2.0, 160.0, "Shop Z", "https://example.com/z", "2026-11-20", 0))
        self.assertTrue(order["order_number"])
        _, r = self.call("POST", f"future_buys/{buy['id']}/orders", {"item_ids": [kpv["id"]]})
        self.assertEqual(r["status"], "bought")  # nothing left marked interested
        _, row = self.call("GET", f"future_buys/{buy['id']}")
        self.assertEqual([i["mark"] for i in row["items"]], ["bought", "bought", "skip"])
        _, d = self.call("GET", f"compounds/{sema['compound_id']}/detail")
        self.assertEqual([p["kind"] for p in d["prices"]].count("paid"), 1)  # the order now counts as paid