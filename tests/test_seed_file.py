"""The shipped starter file (library/seed.json): every entry must load cleanly, so a bad edit is caught before commit."""
import json
import re
import unittest

from tests.support import REAL_SEED, app


class SeedFileContent(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.records, _ = app.read_seed(REAL_SEED)
        cls.raw = json.loads(REAL_SEED.read_text(encoding="utf-8"))

    def test_loads_with_unique_ids_and_names(self):
        ids = [r["seed_id"] for r in self.records]
        names = [r["name"].casefold() for r in self.records]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertEqual(len(names), len(set(names)))
        self.assertGreaterEqual(len(self.records), 20)

    def test_no_field_is_dropped_when_loaded(self):
        for r in self.records:
            with self.subTest(seed=r["seed_id"]):
                kept = set(app.seed_values(r))
                unknown = set(r) - {"seed_id"} - kept
                self.assertEqual(unknown, set(), "fields the app would ignore (misspelt or invalid values)")

    def test_dosage_chart_rows_survive(self):
        for r in self.records:
            with self.subTest(seed=r["seed_id"]):
                stored = json.loads(app.seed_values(r).get("dosage_chart") or "[]")
                self.assertEqual(len(stored), len(r.get("dosage_chart", [])))
                for row in r.get("dosage_chart", []):
                    self.assertIn(row.get("unit"), app.CHART_UNITS, f"unit {row.get('unit')!r}")
                    if row.get("evidence"):
                        self.assertIn(row["evidence"], app.EVIDENCE_CODES)

    def test_every_entry_has_evidence_summary_and_sources(self):
        for r in self.records:
            with self.subTest(seed=r["seed_id"]):
                self.assertIn(r.get("evidence_level"), app.EVIDENCE_CODES)
                self.assertTrue(r.get("summary"))
                self.assertTrue(r.get("reference_links"))
                self.assertTrue(re.search(r"https?://", r["reference_links"]), "at least one link to a source")

    def test_no_personal_fields(self):
        for r in self.records:
            with self.subTest(seed=r["seed_id"]):
                self.assertNotIn("notes", r, "notes are personal; starter entries leave them to the user")
                self.assertNotIn("needs_review", r)
                self.assertNotIn("id", r)


if __name__ == "__main__":
    unittest.main()
