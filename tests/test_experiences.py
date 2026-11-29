"""Anecdotal experiences: validation, reading a page, Use as protocol, and what happens on merge or delete."""
import unittest

from tests.support import AppTestCase, app


class Validation(AppTestCase):
    def test_check_experience_tidies_values(self):
        s = self.store()
        with s.connect() as c:
            v = {"compound_id": self.row(c, "Semaglutide")["id"], "source_type": "tiktok", "rating": 9,
                 "source_url": "reddit.com/r/x"}
            app.check_experience(c, v)
            self.assertEqual((v["source_type"], v["rating"], v["source_url"]), ("other", 5, "https://reddit.com/r/x"))
            with self.assertRaises(ValueError):
                app.check_experience(c, {"compound_id": 999999})


class ReadingText(unittest.TestCase):
    def test_guess_protocol(self):
        cases = {
            "I ran 500mcg subq twice daily for 8 weeks": {"dose_amount": 500.0, "dose_unit": "mcg", "frequency": "twice daily",
                                                          "duration": "8 weeks", "route": "subq"},
            "Dosed 2.5 mg once a week injected intramuscularly": {"dose_amount": 2.5, "frequency": "weekly", "route": "im"},
            "Ran 5 mg every 3 days": {"frequency": "every 3 days"},
            "2mg e3d": {"frequency": "every 3 days"},
            "250mcg daily, later every 2 days": {"frequency": "daily"},
        }
        for text, want in cases.items():
            with self.subTest(text=text):
                got = app.guess_protocol(text)
                for k, v in want.items():
                    self.assertEqual(got.get(k), v, k)

    def test_page_text_gives_title_excerpt_and_author(self):
        r = app.experience_from_page(text="<html><head><title>My TB-500 log</title><meta name='author' content='bob'>"
                                          "</head><body><p>Took 2 mg twice weekly for 6 weeks.</p></body></html>")
        self.assertEqual(r["notes"], "My TB-500 log\n\nTook 2 mg twice weekly for 6 weeks.")
        self.assertEqual(r["source_name"], "bob")
        self.assertEqual((r["dose_amount"], r["frequency"], r["duration"]), (2.0, "twice weekly", "6 weeks"))

    def test_empty_input_is_refused(self):
        with self.assertRaises(ValueError):
            app.experience_from_page(text="  ")


class UseAsProtocol(AppTestCase):
    def test_schedule_mapping(self):
        s = self.store()
        cases = {"every 3 days": ("every_n_days", 3, None, 1), "every other day": ("every_n_days", 2, None, 1),
                 "twice weekly": ("weekly_days", 1, "0,3", 1), "weekly": ("every_n_days", 7, None, 1),
                 "daily": ("daily", 1, None, 1), "2x daily": ("daily", 1, None, 2), None: ("daily", 1, None, 1)}
        with s.connect() as c:
            cid = self.row(c, "Semaglutide")["id"]
            for freq, want in cases.items():
                with self.subTest(freq=freq):
                    eid = c.execute("INSERT INTO experiences(compound_id, frequency, dose_amount, dose_unit, source_name) "
                                    "VALUES (?, ?, 0.5, 'mg', 'u/someone')", (cid, freq)).lastrowid
                    pid = app.experience_to_protocol(c, eid)
                    p = c.execute("SELECT * FROM protocols WHERE id = ?", (pid,)).fetchone()
                    self.assertEqual((p["frequency"], p["interval_days"], p["days_of_week"], p["times_per_day"]), want)
                    self.assertEqual((p["compound"], p["dose_amount"], p["active"]), ("Semaglutide", 0.5, 1))
                    self.assertIn("Anecdotal protocol, from u/someone", p["notes"])
                    self.assertEqual(c.execute("SELECT protocol_id FROM experiences WHERE id = ?", (eid,)).fetchone()[0], pid)


class MergeAndDelete(AppTestCase):
    def test_merge_moves_experiences_and_delete_removes_them(self):
        s = self.store()
        with s.connect() as c:
            keep = self.row(c, "Semaglutide")["id"]
            dup = self.add_compound(c, "Sema dup")
            eid = c.execute("INSERT INTO experiences(compound_id) VALUES (?)", (dup,)).lastrowid
            c.commit()
            app.merge_compounds(c, dup, keep)
            self.assertEqual(c.execute("SELECT compound_id FROM experiences WHERE id = ?", (eid,)).fetchone()[0], keep)
            self.assertEqual(len(app.compound_detail(c, keep)["experiences"]), 1)
            c.execute("DELETE FROM compounds WHERE id = ?", (keep,))
            c.commit()
            self.assertEqual(c.execute("SELECT count(*) FROM experiences").fetchone()[0], 0)

    def test_csv_export_has_the_columns(self):
        s = self.store()
        with s.connect() as c:
            head = app.export_csv(c, "experiences").lstrip("﻿").splitlines()[0]
        for col in ("compound_id", "source_type", "dose_amount", "rating", "protocol_id"):
            self.assertIn(col, head)


if __name__ == "__main__":
    unittest.main()
