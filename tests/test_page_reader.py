"""The generic page reader (Import from page and source recipes): dose lines, key facts, schedule tables, category
links and half-life suggestions, from small offline pages."""
import unittest

from tests.support import app


def read(body):
    return app.page_import(text=f"<html><body>{body}</body></html>", source="https://example.com/p/foo")


def fact(r, key):
    return next((f for f in r["facts"] if f["key"] == key), None)


class DoseLines(unittest.TestCase):
    def test_a_dose_line_becomes_rows_and_facts(self):
        r = read("<h1>Foo</h1><p><a href='/category/healing'>Healing</a> <a href='/category/muscle-growth'>Muscle</a></p>"
                 "<h2>Dosage</h2><p>200-800 mcg subcutaneous daily or 500-1000 mcg oral daily</p>"
                 "<p>Dosages shown are for research reference only.</p>"
                 "<h2>Other</h2><p><a href='/category/sleep'>Sleep</a> is not a tag of this page.</p>")
        self.assertEqual(r["chart_mode"], "append")
        self.assertEqual([(c["dose"], c["unit"], c["route"], c["frequency"]) for c in r["chart"]],
                         [(200.0, "mcg", "subq", "daily"), (500.0, "mcg", "oral", "daily")])
        self.assertIn("example.com: 200-800 mcg subcutaneous daily", r["chart"][0]["notes"])
        self.assertEqual(fact(r, "typical_dose")["value"], "200-800 mcg")
        self.assertEqual(fact(r, "typical_frequency")["value"], "daily")
        self.assertEqual(fact(r, "routes")["routes"], ["subq", "oral"])
        self.assertEqual(fact(r, "categories")["codes"], ["healing", "bodybuilding"])  # only the tags under the title

    def test_lines_need_a_frequency_or_route_and_skip_syringe_math(self):
        r = read("<h1>Foo</h1><h2>Dosing</h2><p>Available as 5 mg and 10 mg vials.</p>"
                 "<p>1 unit (U-100) = 33 mcg daily</p><p>Common Dose</p><p>1-2.4 mg weekly (after titration)</p>")
        self.assertEqual([(c["weeks"], c["dose"], c["frequency"]) for c in r["chart"]], [("Common Dose", 1.0, "weekly")])


class KeyFacts(unittest.TestCase):
    def test_labels_on_their_own_line(self):
        r = read("<h1>Foo</h1><h2>Key Facts</h2><p>Category</p><p>Weight Loss</p><p>Administration</p>"
                 "<p>Subcutaneous injection</p><p>Common Dose</p><p>1-2.4 mg weekly</p><p>Frequency</p><p>Once weekly</p>")
        self.assertEqual(fact(r, "categories")["codes"], ["weight-loss"])
        self.assertEqual(fact(r, "routes")["routes"], ["subq"])
        self.assertEqual(fact(r, "typical_dose")["value"], "1-2.4 mg weekly")
        self.assertEqual(fact(r, "typical_frequency")["value"], "Once weekly")

    def test_route_and_frequency_on_one_line(self):
        r = read("<h1>Foo</h1><h2>Protocol</h2><p>Route: Subcutaneous | Frequency: Once daily</p>"
                 "<p>Daily Range</p><p>200–600 mcg once daily</p>")
        self.assertEqual(fact(r, "routes")["routes"], ["subq"])
        self.assertEqual(fact(r, "typical_frequency")["value"], "Once daily")
        self.assertEqual(fact(r, "typical_dose")["value"], "200–600 mcg once daily")

    def test_a_frequency_without_a_schedule_word_is_dropped(self):
        r = read("<h1>Foo</h1><p>Frequency: depends on the goal</p>")
        self.assertIsNone(fact(r, "typical_frequency"))


class ScheduleTables(unittest.TestCase):
    def test_dose_and_schedule_columns_without_weeks(self):
        r = read("<h1>Foo</h1><p>Route: Subcutaneous injection</p><table>"
                 "<tr><th>Dose</th><th>Syringe units</th><th>Schedule</th></tr>"
                 "<tr><td>250 mcg</td><td>5 units</td><td>Daily SubQ<span class='block'>Maintenance</span></td></tr>"
                 "<tr><td>300 mcg</td><td>6 units</td><td>AM + PM SubQ<span class='block'>Standard</span></td></tr></table>"
                 "<table><tr><th>Units</th><th>Dose</th></tr><tr><td>10 units</td><td>250 mcg</td></tr>"
                 "<tr><td>20 units</td><td>500 mcg</td></tr><tr><td>30 units</td><td>750 mcg</td></tr></table>")
        self.assertIsNone(r["chart_mode"])  # a table on the page: a chart, as before
        self.assertEqual([(c["dose"], c["frequency"], c.get("route")) for c in r["chart"]],
                         [(250.0, "Daily", "subq"), (300.0, "AM + PM", "subq")])
        self.assertIn("Daily SubQ Maintenance", r["chart"][0]["notes"])  # the cell's parts keep a space
        self.assertEqual(fact(r, "typical_dose")["value"], "250–300 mcg")  # no dose stated: the chart's range


class HalfLife(unittest.TestCase):
    def test_only_the_value_after_the_words(self):
        r = read("<h1>Foo</h1><h2>Pharmacology</h2><p>Hold each step 4 weeks: it takes 2 half-lives (~12-16 days) to "
                 "reach steady levels. Its half-life is about 7 days. Studied in T2D trials over 2D imaging.</p>")
        self.assertEqual([c["hours"] for c in r["half_life_candidates"]], [168.0])

    def test_a_label_with_the_value_on_the_next_line(self):
        r = read("<h1>Foo</h1><h2>Quickstart</h2><p>Half-life</p><p>~1.5–2.5 hours</p>")
        self.assertEqual([c["hours"] for c in r["half_life_candidates"]], [2.0])

    def test_category_words(self):
        self.assertEqual(app.category_codes("Weight Loss, Healing & Recovery / weight-loss"), ["weight-loss", "healing"])
        self.assertEqual(app.category_codes("Bioregulators"), ["bioregulator"])
        self.assertEqual(app.category_codes("Misc"), [])
