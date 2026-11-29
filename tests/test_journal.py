"""Journal: doses with a route and how they went, notes, the route a dose gets, and old doses' routes."""
from tests.support import ApiTestCase, app


class Journal(ApiTestCase):
    def test_a_new_dose_gets_its_route_from_its_protocol_then_its_compound(self):
        _, proto = self.call("POST", "protocols", {"compound": "Semaglutide", "dose_amount": 0.25, "route": "im"})
        _, a = self.call("POST", "doses", {"compound": "Semaglutide", "amount": 0.25, "protocol_id": proto["id"]})
        _, b = self.call("POST", "doses", {"compound": "Semaglutide", "amount": 0.25})  # the starter's own route
        _, c = self.call("POST", "doses", {"compound": "Nobody knows", "site": "Thigh L"})  # a site alone means SubQ
        _, d = self.call("POST", "doses", {"compound": "Semaglutide", "route": "oral", "feel": 9})
        _, e = self.call("POST", "doses", {"compound": "Nobody knows"})
        rows = {r["id"]: r for r in self.call("GET", "doses")[1]}
        _, compounds = self.call("GET", "compounds")
        sema_route = next(x["route"] for x in compounds if x["name"] == "Semaglutide")
        self.assertEqual([rows[x["id"]]["route"] for x in (a, b, c, d, e)], ["im", sema_route, "subq", "oral", None])
        self.assertEqual(rows[d["id"]]["feel"], 5)  # 1-5
        # editing keeps the route you set
        self.call("PUT", f"doses/{d['id']}", {"route": "sublingual", "site": "Fasted", "effects": "calm", "side_effects": "none"})
        _, row = self.call("GET", f"doses/{d['id']}")
        self.assertEqual((row["route"], row["site"], row["effects"]), ("sublingual", "Fasted", "calm"))

    def test_notes(self):
        status, err = self.call("POST", "journal_notes", {"kind": "mood"})
        self.assertEqual(status, 400)
        _, n = self.call("POST", "journal_notes", {"kind": "whatever", "rating": 0, "text": "Slept badly", "compound": "BPC-157"})
        _, row = self.call("GET", f"journal_notes/{n['id']}")
        self.assertEqual((row["kind"], row["rating"], row["compound"]), ("note", 1, "BPC-157"))
        self.assertTrue(row["noted_at"])
        self.call("POST", "doses", {"compound": "BPC-157", "amount": 250, "unit": "mcg", "route": "subq", "site": "Abdomen lower L"})
        _, s = self.call("GET", "summary")
        self.assertEqual(s["recent_notes"][0]["text"], "Slept badly")
        self.assertEqual(s["recent_doses"][0]["site"], "Abdomen lower L")
        self.assertNotIn("site_counts", s)
        _, text = self.call("GET", "export/journal_notes.csv")
        self.assertIn("Slept badly", text)

    def test_old_doses_get_a_route(self):
        with app.STORE.connect() as c:
            pid = c.execute("INSERT INTO protocols (compound, route) VALUES ('Tirzepatide', 'im')").lastrowid
            rows = [("Tirzepatide", None, pid), ("Semaglutide", None, None), ("Unknownide", "Glute R", None), ("Unknownide", None, None)]
            ids = [c.execute("INSERT INTO doses (taken_at, compound, site, protocol_id) VALUES ('2026-01-01T08:00', ?, ?, ?)", r).lastrowid
                   for r in rows]
            sema = c.execute("SELECT route FROM compounds WHERE name = 'Semaglutide'").fetchone()[0]
            app.fill_dose_routes(c)
            got = [c.execute("SELECT route FROM doses WHERE id = ?", (i,)).fetchone()[0] for i in ids]
        self.assertEqual(got, ["im", sema, "subq", None])
