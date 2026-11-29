"""Starter compounds: taking them in, linking to the user's own, and three-way updates that never overwrite edits."""
import time
import unittest

from tests.support import AppTestCase, app


class NewDatabase(AppTestCase):
    def test_new_database_gets_every_starter(self):
        s = self.store()
        records, _ = app.read_seed(self.seed_path)
        with s.connect() as c:
            names = {r[0] for r in c.execute("SELECT name FROM compounds")}
            self.assertEqual(names, {r["name"] for r in records})
            self.assertEqual(c.execute("SELECT count(*) FROM seed_state WHERE compound_id IS NOT NULL").fetchone()[0],
                             len(records))
            self.assertEqual(self.row(c, "Semaglutide")["evidence_level"], "label")

    def test_without_a_starter_file_a_new_database_is_empty(self):
        s = self.store(seed=False)
        with s.connect() as c:
            self.assertEqual(c.execute("SELECT count(*) FROM compounds").fetchone()[0], 0)

    def test_unchanged_file_is_not_applied_again(self):
        s = self.store()
        with s.connect() as c:
            first = app.get_setting(c, "seed_report")["at"]
            c.execute("DELETE FROM settings WHERE key = 'seed_report'")
            c.commit()
        s.open(str(self.tmp / "test.sqlite"), create=False, remember=False)
        with s.connect() as c:
            self.assertIsNone(app.get_setting(c, "seed_report"), "nothing re-applied, so no new report")
        self.assertTrue(first)


class Linking(AppTestCase):
    def test_existing_compound_is_linked_by_alias_and_only_empty_fields_filled(self):
        s = self.store(seed=False)
        with s.connect() as c:
            cid = self.add_compound(c, "HGH", typical_dose="my dose", notes="mine")
        s.seeds = app.Seeds(self.seed_path)
        s.open(str(self.tmp / "test.sqlite"), create=False, remember=False)
        with s.connect() as c:
            row = c.execute("SELECT * FROM compounds WHERE id = ?", (cid,)).fetchone()
            self.assertEqual(row["name"], "HGH", "the user's name is kept")
            self.assertEqual(row["typical_dose"], "my dose")
            self.assertEqual(row["notes"], "mine")
            self.assertTrue(row["summary"], "empty field filled from the starter")
            self.assertEqual(c.execute("SELECT compound_id FROM seed_state WHERE seed_id = 'somatropin'").fetchone()[0], cid)
            self.assertIsNone(self.row(c, "Somatropin"), "no duplicate added")


class Updates(AppTestCase):
    def test_unedited_fields_update_and_edited_fields_are_kept(self):
        s = self.store()
        with s.connect() as c:
            c.execute("UPDATE compounds SET storage = 'my fridge' WHERE name = 'Tirzepatide'")
            c.commit()
        self.edit_seed(lambda d: self.seed_entry(d, "tirzepatide").update(storage="NEW", summary="NEW SUMMARY"))
        with s.connect() as c:
            row = self.row(c, "Tirzepatide")
            self.assertEqual(row["summary"], "NEW SUMMARY")
            self.assertEqual(row["storage"], "my fridge")
            report = app.get_setting(c, "seed_report")
            self.assertIn({"name": "Tirzepatide", "fields": ["summary"]}, report["updated"])
            self.assertIn({"name": "Tirzepatide", "fields": ["storage"]}, report["kept"])

    def test_field_removed_from_starter_is_cleared_if_never_edited(self):
        s = self.store()
        self.edit_seed(lambda d: self.seed_entry(d, "tirzepatide").pop("pharmacokinetics"))
        with s.connect() as c:
            self.assertIsNone(self.row(c, "Tirzepatide")["pharmacokinetics"])

    def test_rename_follows_starter_unless_user_renamed(self):
        s = self.store()
        with s.connect() as c:
            c.execute("UPDATE compounds SET name = 'My Tadalafil' WHERE name = 'Tadalafil'")
            c.commit()
        self.edit_seed(lambda d: (self.seed_entry(d, "semaglutide").update(name="Semaglutide (GLP-1)"),
                                  self.seed_entry(d, "tadalafil").update(name="Tadalafil X")))
        with s.connect() as c:
            self.assertIsNotNone(self.row(c, "Semaglutide (GLP-1)"))
            self.assertIsNotNone(self.row(c, "My Tadalafil"))
            self.assertIsNone(self.row(c, "Tadalafil X"))

    def test_broken_starter_file_changes_nothing(self):
        s = self.store()
        time.sleep(0.02)
        self.seed_path.write_text("{broken", encoding="utf-8")
        with s.connect() as c:
            n = c.execute("SELECT count(*) FROM compounds").fetchone()[0]
        self.assertIn("not loaded", s.seeds.error)
        self.assertGreaterEqual(n, 20)


class DeleteRestoreMerge(AppTestCase):
    def test_deleted_starter_stays_deleted_until_restored(self):
        s = self.store()
        with s.connect() as c:
            c.execute("DELETE FROM compounds WHERE name = 'Metformin'")
            c.commit()
        self.edit_seed(lambda d: self.seed_entry(d, "metformin").update(storage="changed"))
        with s.connect() as c:
            self.assertIsNone(self.row(c, "Metformin"))
            self.assertEqual([h["seed_id"] for h in s.seeds.status(c)["hidden"]], ["metformin"])
            status = s.seeds.restore(c, "metformin")
            self.assertEqual(status["hidden"], [])
            self.assertEqual(self.row(c, "Metformin")["storage"], "changed")

    def test_merge_moves_the_starter_link_to_the_kept_compound(self):
        s = self.store()
        with s.connect() as c:
            dst = self.add_compound(c, "Cialis generic")
            app.merge_compounds(c, self.row(c, "Tadalafil")["id"], dst)
            self.assertEqual(c.execute("SELECT compound_id FROM seed_state WHERE seed_id = 'tadalafil'").fetchone()[0], dst)


if __name__ == "__main__":
    unittest.main()
