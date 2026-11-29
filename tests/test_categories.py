"""Compound categories: research category codes, including bioregulators."""
import unittest

from tests.support import AppTestCase, app


class ResearchCategories(unittest.TestCase):
    def test_bioregulator_is_a_known_code(self):
        self.assertIn("bioregulator", app.CATEGORY_CODES)
        self.assertEqual(app.coerce_categories("bioregulator, Healing, bogus"), "bioregulator,healing")
        self.assertEqual(app.coerce_categories(["bioregulator"]), "bioregulator")

    def test_a_sites_bioregulators_category_maps(self):
        self.assertEqual(app.category_codes("Bioregulators"), ["bioregulator"])


class SavedOnCompounds(AppTestCase):
    def test_bioregulator_type_and_category_are_stored(self):
        s = self.store()
        with s.connect() as c:
            cid = self.add_compound(c, "Vilon")
            values = {"category": app.coerce(app.TABLES["compounds"]["category"], "Bioregulator"),
                      "categories": app.coerce(app.TABLES["compounds"]["categories"], "bioregulator")}
            c.execute("UPDATE compounds SET category = ?, categories = ? WHERE id = ?", (values["category"], values["categories"], cid))
            c.commit()
            row = c.execute("SELECT category, categories FROM compounds WHERE id = ?", (cid,)).fetchone()
            self.assertEqual(tuple(row), ("Bioregulator", "bioregulator"))


if __name__ == "__main__":
    unittest.main()
