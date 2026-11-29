"""Recipe buttons: learning the lookup address, finding a compound with it, candidates on a miss, forget / undo.
A local fixture site plays the vendor, so no real site is contacted."""
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

from tests.support import AppTestCase, app


def product(name):
    return (f"<html><head><title>{name} | Shop</title></head><body><h1>{name}</h1>"
            f"<h2>{name} Storage</h2><p>Keep refrigerated at 2 to 8 degrees C and away from light for the best stability over time.</p>"
            f"<h2>How to Reconstitute</h2><p>Add bacteriostatic water slowly down the side of the vial, then swirl gently.</p>"
            "</body></html>").encode()


class Shop(BaseHTTPRequestHandler):
    def do_GET(self):
        u = urlparse(self.path)
        base = f"http://{self.headers['Host']}"
        if u.path == "/peptides/semaglutide/":
            body, status, ctype = product("Semaglutide"), 200, "text/html"
        elif u.path == "/peptides/tirzepatide-10mg/":
            body, status, ctype = product("Tirzepatide 10mg"), 200, "text/html"
        elif u.path == "/sitemap.xml":
            body = (f"<?xml version='1.0'?><urlset><url><loc>{base}/peptides/semaglutide/</loc></url>"
                    f"<url><loc>{base}/peptides/tirzepatide-10mg/</loc></url><url><loc>{base}/about/</loc></url></urlset>").encode()
            status, ctype = 200, "application/xml"
        elif u.path == "/search":
            q = parse_qs(u.query).get("q", [""])[0].lower()
            hits = [p for p in ("semaglutide", "tirzepatide-10mg") if q.split()[0] in p] if q else []
            body = ("<html><body><a href='/cart'>Cart</a>" + "".join(f"<a href='/peptides/{h}/'>{h.replace('-', ' ').title()}</a>" for h in hits)
                    + "</body></html>").encode()
            status, ctype = 200, "text/html"
        else:
            body, status, ctype = b"<html><body>Not found</body></html>", 404, "text/html"
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *a):
        pass


class Lookups(unittest.TestCase):
    def test_learn_and_fill(self):
        L = app.learn_lookup
        self.assertEqual(L("https://site.com/peptides/bpc-157/", ["BPC 157"]), "https://site.com/peptides/{slug}/")
        self.assertEqual(L("https://www.site.com/product/BPC157-10mg?ref=x", ["BPC-157"]), "https://www.site.com/product/{slugx}-10mg?ref=x")
        self.assertEqual(L("https://site.com/search?q=bpc+157&type=p", ["BPC 157"]), "https://site.com/search?q={query}&type=p")
        self.assertEqual(L("https://site.com/p/thymosin_beta_4", ["TB-500", "Thymosin Beta-4"]), "https://site.com/p/{slug_}")
        self.assertIsNone(L("https://site.com/p/12345", ["BPC 157"]))
        self.assertEqual(app.fill_lookup("https://site.com/peptides/{slug}/", "Thymosin Beta-4"), "https://site.com/peptides/thymosin-beta-4/")
        self.assertEqual(app.fill_lookup("https://site.com/s?q={query}", "TB 500"), "https://site.com/s?q=TB%20500")

    def test_check_lookup(self):
        self.assertEqual(app.check_lookup("https://site.com/p/{slug}", "site.com"), "https://site.com/p/{slug}")
        for bad in ("site.com/p/{slug}", "https://site.com/p/fixed", "https://other.com/p/{slug}"):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                app.check_lookup(bad, "site.com")


class FindAndManage(AppTestCase):
    @classmethod
    def setUpClass(cls):
        cls.site = ThreadingHTTPServer(("127.0.0.1", 0), Shop)
        cls.base = f"http://127.0.0.1:{cls.site.server_address[1]}"
        threading.Thread(target=cls.site.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.site.shutdown()
        cls.site.server_close()

    def setUp(self):
        super().setUp()
        self._guard, self._store = app.check_public_url, app.STORE
        app.check_public_url = lambda url: None  # the fixture shop is on 127.0.0.1
        app.STORE = self.store()

    def tearDown(self):
        app.check_public_url, app.STORE = self._guard, self._store
        super().tearDown()

    def remember_semaglutide(self):
        url = f"{self.base}/peptides/semaglutide/"
        page = app.with_recipe(app.page_import(url=url), ["Semaglutide"])
        storage = next(s["heading"] for s in page["sections"] if "Storage" in s["heading"])
        with app.STORE.connect() as c:
            return app.save_recipe(c, page["recipe_host"], "Shop", [{"heading": storage, "field": "storage"}], ["Semaglutide"], url=url)

    def test_remember_learns_the_address_and_the_button_finds_another_compound(self):
        rec = self.remember_semaglutide()
        self.assertEqual(rec["lookup"], f"{self.base}/peptides/{{slug}}/")
        # same address pattern, other compound: found directly
        with app.STORE.connect() as c:
            c.execute("UPDATE source_recipes SET lookup = ? WHERE id = ?", (f"{self.base}/peptides/{{slug}}/", rec["id"]))
            c.commit()
        res = app.find_with_recipe(rec["id"], ["Semaglutide"])
        self.assertIn("page", res)
        self.assertEqual(res["page"]["recipe"]["matched"][0]["field"], "storage")

    def test_a_miss_offers_candidates_from_the_sitemap(self):
        rec = self.remember_semaglutide()
        res = app.find_with_recipe(rec["id"], ["Tirzepatide", "Mounjaro"])  # its page is /tirzepatide-10mg/, not /tirzepatide/
        self.assertNotIn("page", res)
        self.assertEqual(res["tried"], [f"{self.base}/peptides/tirzepatide/", f"{self.base}/peptides/mounjaro/"])
        self.assertEqual([c["url"] for c in res["candidates"]], [f"{self.base}/peptides/tirzepatide-10mg/"])

    def test_a_search_lookup_offers_result_links(self):
        with app.STORE.connect() as c:
            rec = app.save_recipe(c, "127.0.0.1", "Shop search", [{"heading": "Storage", "field": "storage"}],
                                  lookup=f"{self.base}/search?q={{query}}")
        res = app.find_with_recipe(rec["id"], ["Tirzepatide"])
        self.assertEqual([c["url"] for c in res["candidates"]], [f"{self.base}/peptides/tirzepatide-10mg/"])
        self.assertEqual(res["candidates"][0]["title"], "Tirzepatide 10Mg")

    def test_forget_undo_rename_and_edit_address(self):
        rec = self.remember_semaglutide()
        with app.STORE.connect() as c:
            rec = app.save_recipe(c, "127.0.0.1", None, [{"heading": "How to Reconstitute", "field": "reconstitution"}])
            self.assertEqual(len(rec["mapping"]), 2)
            self.assertTrue(rec["has_previous"])
            rec = app.forget_recipe_heading(c, rec["id"], "how to reconstitute")
            self.assertEqual([m["heading"] for m in rec["mapping"]], ["{compound} storage"])
            rec = app.undo_recipe(c, rec["id"])
            self.assertEqual(len(rec["mapping"]), 2, "undo brings the forgotten heading back")
            rec = app.undo_recipe(c, rec["id"])
            self.assertEqual(len(rec["mapping"]), 1, "undoing again swaps back")
            rec = app.rename_recipe(c, rec["id"], "Vendor X")
            self.assertEqual(app.undo_recipe(c, rec["id"])["name"], "Shop")
            rec = app.set_recipe_lookup(c, rec["id"], f"{self.base}/products/{{slugx}}")
            self.assertEqual(rec["lookup"], f"{self.base}/products/{{slugx}}")
            with self.assertRaises(ValueError):
                app.set_recipe_lookup(c, rec["id"], "https://elsewhere.com/{slug}")
            with self.assertRaises(LookupError):
                app.forget_recipe_heading(c, rec["id"], "no such heading")
            text = app.export_recipes(c)
        self.assertIn("/products/{slugx}", text)


class PasteOnly(AppTestCase):
    def setUp(self):
        super().setUp()
        self._guard, self._store = app.check_public_url, app.STORE
        app.STORE = self.store()

    def tearDown(self):
        app.check_public_url, app.STORE = self._guard, self._store
        super().tearDown()

    def test_paste_only_never_fetches_and_guides_the_paste(self):
        with app.STORE.connect() as c:
            rec = app.save_recipe(c, "pasteonly.example.com", "Paste site", [{"heading": "Overview", "field": "summary"}],
                                  ["BPC 157"], url="https://pasteonly.example.com/compounds/bpc-157", paste_only=True)
        self.assertEqual((rec["lookup"], rec["paste_only"]), ("https://pasteonly.example.com/compounds/{slug}", 1))

        def no_fetch(url):
            raise AssertionError(f"paste-only recipe fetched {url}")
        app.check_public_url = no_fetch
        res = app.find_with_recipe(rec["id"], ["TB-500", "Thymosin Beta-4"])
        self.assertEqual(res["paste"], "https://pasteonly.example.com/compounds/tb-500")
        self.assertNotIn("page", res)

    def test_paste_only_toggles_undoes_and_travels_in_exports(self):
        with app.STORE.connect() as c:
            rec = app.save_recipe(c, "pasteonly.example.com", "Paste site", [{"heading": "Overview", "field": "summary"}])
            self.assertEqual(rec["paste_only"], 0)
            rec = app.set_recipe_paste_only(c, rec["id"], True)
            self.assertEqual(rec["paste_only"], 1)
            self.assertEqual(app.undo_recipe(c, rec["id"])["paste_only"], 0)
            app.set_recipe_paste_only(c, rec["id"], True)
            rec = app.save_recipe(c, "pasteonly.example.com", None, [{"heading": "Benefits", "field": "benefits"}])
            self.assertEqual(rec["paste_only"], 1, "remembering more keeps the setting")
            text = app.export_recipes(c)
        other = self.store("other.sqlite")
        with other.connect() as c:
            app.import_recipes(c, text)
            self.assertEqual(app.list_recipes(c)[0]["paste_only"], 1)


if __name__ == "__main__":
    unittest.main()
