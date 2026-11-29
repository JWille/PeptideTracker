"""The HTTP API, served for real on a free local port against a throwaway database."""
import json
import unittest

from tests.support import ApiTestCase, app


class Api(ApiTestCase):
    def test_state_and_starters(self):
        status, st = self.call("GET", "state")
        self.assertEqual((status, st["app_version"]), (200, app.APP_VERSION))
        self.assertNotIn("library_file", st)
        status, seed = self.call("GET", "seed")
        self.assertEqual(status, 200)
        self.assertGreaterEqual(seed["count"], 20)

    def test_writes_need_the_app_headers(self):
        status, body = self.call("POST", "experiences", {"compound_id": 1}, headers=False)
        self.assertGreaterEqual(status, 400)

    def test_experience_lifecycle(self):
        _, compounds = self.call("GET", "compounds")
        sema = next(c for c in compounds if c["name"] == "Semaglutide")
        self.assertEqual(sema["seed_id"], "semaglutide")
        status, r = self.call("POST", "experiences", {"compound_id": sema["id"], "source_type": "podcast",
                                                      "dose_amount": 0.25, "dose_unit": "mg", "frequency": "weekly"})
        self.assertEqual(status, 200)
        _, detail = self.call("GET", f"compounds/{sema['id']}/detail")
        self.assertEqual(len(detail["experiences"]), 1)
        status, p = self.call("POST", f"experiences/{r['id']}/protocol", {})
        self.assertEqual(status, 200)
        self.assertTrue(p["protocol_id"])
        status, _ = self.call("DELETE", f"experiences/{r['id']}")
        self.assertEqual(status, 200)
        status, err = self.call("POST", "experiences", {"source_type": "forum"})
        self.assertEqual(status, 400)
        self.assertIn("compound_id", err["error"])

    def test_compounds_file_and_csv_exports(self):
        status, data = self.call("GET", "compounds-file")  # served as a JSON download
        self.assertEqual(status, 200)
        self.assertGreaterEqual(len(data["compounds"]), 20)
        status, r = self.call("POST", "compounds-file", {"text": json.dumps(data)})
        self.assertEqual((status, r["added"]), (200, []))
        status, csv = self.call("GET", "export/experiences.csv")
        self.assertEqual(status, 200)
        self.assertTrue(csv.startswith("id,compound_id"))

    def test_experience_import_from_text(self):
        status, r = self.call("POST", "experience-import", {"text": "Ran 5 mg every 3 days subq for 4 weeks"})
        self.assertEqual(status, 200)
        self.assertEqual((r["dose_amount"], r["frequency"], r["route"]), (5.0, "every 3 days", "subq"))


if __name__ == "__main__":
    unittest.main()
