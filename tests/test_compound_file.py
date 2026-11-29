"""Compounds file export / import, and the one-time take-in of the pre-1.51 library file."""
import json
import unittest

from tests.support import AppTestCase, app


class ExportImport(AppTestCase):
    def test_round_trip_into_an_empty_database(self):
        src = self.store("src.sqlite")
        with src.connect() as c:
            self.add_compound(c, "My Blend", notes="private note", typical_dose="1 mg")
            text = app.library_text(c)
            total = c.execute("SELECT count(*) FROM compounds").fetchone()[0]
        dst = self.store("dst.sqlite", seed=False)
        with dst.connect() as c:
            r = app.import_compounds(c, text)
            self.assertEqual(len(r["added"]), total)
            self.assertEqual(self.row(c, "My Blend")["notes"], "private note")
            again = app.import_compounds(c, text)
            self.assertEqual((again["added"], again["updated"], again["unchanged"]), ([], [], total))

    def test_fill_only_keeps_values_and_overwrite_replaces_them(self):
        s = self.store()
        with s.connect() as c:
            text = app.library_text(c)
            c.execute("UPDATE compounds SET summary = NULL, typical_dose = 'mine' WHERE name = 'Metformin'")
            c.commit()
            app.import_compounds(c, text)
            row = self.row(c, "Metformin")
            self.assertTrue(row["summary"])
            self.assertEqual(row["typical_dose"], "mine")
            app.import_compounds(c, text, overwrite=True)
            self.assertNotEqual(self.row(c, "Metformin")["typical_dose"], "mine")

    def test_bad_files_are_refused(self):
        s = self.store()
        with s.connect() as c:
            with self.assertRaises(ValueError):
                app.import_compounds(c, "not json")
            with self.assertRaises(ValueError):
                app.import_compounds(c, json.dumps({"format": 1}))
            with self.assertRaises(ValueError):
                app.import_compounds(c, json.dumps({"format": 99, "compounds": []}))


class LegacyLibrary(AppTestCase):
    def test_old_library_file_is_taken_in_once(self):
        legacy = self.tmp / "compounds.json"
        legacy.write_text(json.dumps({"format": 1, "compounds": [{"id": 7, "name": "Old Peptide", "notes": "kept"}]}),
                          encoding="utf-8")
        app.LEGACY_LIBRARY_FILE = legacy
        s = self.store()
        with s.connect() as c:
            self.assertEqual(self.row(c, "Old Peptide")["notes"], "kept")
            c.execute("UPDATE compounds SET notes = 'edited' WHERE name = 'Old Peptide'")
            c.commit()
        s.open(str(self.tmp / "test.sqlite"), create=False, remember=False)
        with s.connect() as c:
            self.assertEqual(self.row(c, "Old Peptide")["notes"], "edited", "not re-imported on the next open")


if __name__ == "__main__":
    unittest.main()
