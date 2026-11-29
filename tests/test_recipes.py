"""Source recipes: remembering which page section goes to which field, per site, and offering it again."""
import json
import unittest

from tests.support import AppTestCase, app


def page(name, storage_heading=None, extra=""):
    """Pasted page text about one compound, the way a vendor or reference site lays it out."""
    return (f"{name} Overview\n{name} is a research compound described here at enough length to count as a real section of text.\n\n"
            f"{storage_heading or name + ' Storage'}\nKeep vials refrigerated at 2 to 8 degrees C, away from light, and use within 28 days.\n\n"
            f"How to Reconstitute\nAdd bacteriostatic water slowly down the side of the vial and swirl gently until it dissolves.\n\n{extra}")


class Patterns(unittest.TestCase):
    def test_heading_pattern_replaces_the_compound_name(self):
        cases = {("BPC-157 Storage & Handling", ("BPC 157",)): "{compound} storage handling",
                 ("TB-500: How to Store", ("TB-500", "Thymosin Beta-4")): "{compound} how to store",
                 ("Thymosin Beta-4 Dosage", ("TB-500", "Thymosin Beta-4")): "{compound} dosage",
                 ("Storage", ()): "storage",
                 ("BPC-157 BPC-157 Storage", ("BPC 157",)): "{compound} storage"}
        for (heading, names), want in cases.items():
            with self.subTest(heading=heading):
                self.assertEqual(app.heading_pattern(heading, names), want)

    def test_matching_is_exact_or_close_and_one_to_one(self):
        mapping = [{"heading": "{compound} storage", "field": "storage"},
                   {"heading": "how to reconstitute", "field": "reconstitution"},
                   {"heading": "{compound} overview", "field": "summary"}]
        sections = [{"heading": "Tirzepatide Overview"}, {"heading": "Tirzepatide Storage"}, {"heading": "How to reconstitute it"},
                    {"heading": "Tirzepatide Storage"}]
        got = app.match_recipe(mapping, sections, ["Tirzepatide"])
        self.assertEqual([(m["section"], m["field"]) for m in got], [(0, "summary"), (1, "storage"), (2, "reconstitution")])

    def test_unrelated_headings_do_not_match(self):
        got = app.match_recipe([{"heading": "{compound} storage", "field": "storage"}], [{"heading": "Customer reviews"}], ["X"])
        self.assertEqual(got, [])


class Recipes(AppTestCase):
    def setUp(self):
        super().setUp()
        self._store = app.STORE
        app.STORE = self.store()

    def tearDown(self):
        app.STORE = self._store
        super().tearDown()

    def read(self, text, source, names):
        return app.with_recipe(app.page_import(text=text, source=source), names)

    def test_remembered_choices_are_offered_on_another_compounds_page(self):
        first = self.read(page("Semaglutide"), "https://www.shop.example.com/semaglutide", ["Semaglutide"])
        self.assertEqual(first["recipe_host"], "shop.example.com")
        self.assertNotIn("recipe", first)
        heads = [s["heading"] for s in first["sections"]]
        with app.STORE.connect() as c:
            rec = app.save_recipe(c, first["recipe_host"], "Example Shop",
                                  [{"heading": heads[1], "field": "storage"}, {"heading": heads[2], "field": "reconstitution"},
                                   {"heading": heads[0], "field": "not_a_field"}], ["Semaglutide", "Ozempic"])
        self.assertEqual(rec["mapping"], [{"heading": "{compound} storage", "field": "storage"},
                                          {"heading": "how to reconstitute", "field": "reconstitution"}])
        second = self.read(page("Tirzepatide"), "https://shop.example.com/tirzepatide", ["Tirzepatide", "Mounjaro"])
        r = second["recipe"]
        self.assertEqual((r["name"], r["expected"]), ("Example Shop", 2))
        self.assertEqual({(second["sections"][m["section"]]["heading"], m["field"]) for m in r["matched"]},
                         {("Tirzepatide Storage", "storage"), ("How to Reconstitute", "reconstitution")})
        with app.STORE.connect() as c:
            self.assertEqual(c.execute("SELECT uses FROM source_recipes").fetchone()[0], 1)

    def test_a_changed_site_finds_fewer_sections(self):
        with app.STORE.connect() as c:
            app.save_recipe(c, "shop.example.com", "Shop", [{"heading": "Semaglutide Storage", "field": "storage"},
                                                             {"heading": "How to Reconstitute", "field": "reconstitution"}], ["Semaglutide"])
        changed = page("Retatrutide", storage_heading="Keeping it cold").replace("How to Reconstitute", "Mixing guide")
        r = self.read(changed, "https://shop.example.com/reta", ["Retatrutide"])["recipe"]
        self.assertLess(len(r["matched"]), r["expected"])

    def test_two_headings_for_one_field_count_once(self):
        with app.STORE.connect() as c:  # a site that words its storage heading either way
            app.save_recipe(c, "shop.example.com", "Shop", [{"heading": "Semaglutide Storage", "field": "storage"},
                                                             {"heading": "Keeping it cold", "field": "storage"},
                                                             {"heading": "How to Reconstitute", "field": "reconstitution"}], ["Semaglutide"])
        r = self.read(page("Retatrutide"), "https://shop.example.com/reta", ["Retatrutide"])["recipe"]
        self.assertEqual((len(r["matched"]), r["expected"]), (2, 2))

    def test_merge_rename_export_import(self):
        with app.STORE.connect() as c:
            app.save_recipe(c, "shop.example.com", "Shop", [{"heading": "Storage", "field": "storage"}])
            rec = app.save_recipe(c, "https://shop.example.com/x", None, [{"heading": "Storage", "field": "notes"},
                                                                          {"heading": "Dosing", "field": "protocol_overview"}])
            self.assertEqual(rec["name"], "Shop", "an update keeps the name")
            self.assertEqual({m["heading"]: m["field"] for m in rec["mapping"]}, {"storage": "notes", "dosing": "protocol_overview"})
            self.assertEqual(app.rename_recipe(c, rec["id"], "My Shop")["name"], "My Shop")
            with self.assertRaises(ValueError):
                app.save_recipe(c, "shop.example.com", "x", [{"heading": "a", "field": "bogus"}])
            text = app.export_recipes(c)
        other = self.store("other.sqlite")
        with other.connect() as c:
            r = app.import_recipes(c, text)
            self.assertEqual((r["added"], r["updated"]), (["My Shop"], []))
            self.assertEqual(len(app.list_recipes(c)[0]["mapping"]), 2)
            self.assertEqual(app.import_recipes(c, text)["updated"], ["My Shop"])
            for bad in ("nope", json.dumps({"recipes": []}), json.dumps({"kind": "other", "recipes": []})):
                with self.assertRaises(ValueError):
                    app.import_recipes(c, bad)

    def test_pasted_text_without_an_address_gets_no_recipe(self):
        r = self.read(page("Semaglutide"), "", ["Semaglutide"])
        self.assertNotIn("recipe_host", r)


if __name__ == "__main__":
    unittest.main()
