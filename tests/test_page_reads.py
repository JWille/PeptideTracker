"""Recent reads: page reads kept with their result, listed this compound first, re-opened offline, capped."""
from tests.support import ApiTestCase, app


def result(url="https://example.com/p/bpc-157", title="BPC-157", n=2):
    return {"url": url, "title": title, "site": "Example", "sections": [{"heading": f"H{i}", "text": "x" * 50, "kind": "other"}
                                                                     for i in range(n)],
            "facts": [], "warnings": [], "half_life_candidates": [], "recipe": {"name": "Example recipe", "matched": []}}


class PageReads(ApiTestCase):
    def compound_id(self, name):
        _, compounds = self.call("GET", "compounds")
        return next(c["id"] for c in compounds if c["name"] == name)

    def test_keep_list_open_and_delete(self):
        sema = self.compound_id("Semaglutide")
        status, saved = self.call("POST", "page-reads", {"result": result(), "compound_id": sema, "compound": "Semaglutide",
                                                         "kind": "page", "again": {"endpoint": "page-import",
                                                                                   "body": {"url": "https://example.com/p/bpc-157"}}})
        self.assertEqual(status, 200)
        # the same page for the same compound replaces the earlier read
        _, again = self.call("POST", "page-reads", {"result": result(n=3), "compound_id": sema, "compound": "Semaglutide"})
        self.assertEqual(again["id"], saved["id"])
        # pasted text (no address) for a compound that isn't saved yet
        self.call("POST", "page-reads", {"result": result(url=None, title="Pasted"), "compound": "New Peptide X", "kind": "pasted"})
        _, mine = self.call("GET", f"page-reads?compound_id={sema}&name=Semaglutide")
        self.assertEqual([(r["title"], r["mine"], r["sections"]) for r in mine],
                         [("Pasted", False, 2), ("BPC-157", True, 3)])
        self.assertEqual(mine[1]["recipe"], "Example recipe")
        _, by_name = self.call("GET", "page-reads?name=new%20peptide%20x")
        self.assertTrue(next(r for r in by_name if r["title"] == "Pasted")["mine"])
        _, copy = self.call("GET", f"page-reads/{saved['id']}")
        self.assertEqual((len(copy["sections"]), copy["read_id"]), (3, saved["id"]))
        self.assertTrue(copy["saved_copy"])
        self.assertEqual(self.call("DELETE", f"page-reads/{saved['id']}")[0], 200)
        self.assertEqual(self.call("GET", f"page-reads/{saved['id']}")[0], 404)

    def test_a_name_finds_the_compound_and_deleting_it_keeps_the_read(self):
        _, c = self.call("POST", "compounds", {"name": "Readtide", "aliases": "RDT-1"})
        self.call("POST", "page-reads", {"result": result(), "compound": "rdt-1"})  # an alias in the form
        _, rows = self.call("GET", f"page-reads?compound_id={c['id']}")
        self.assertTrue(rows[0]["mine"])
        self.assertEqual(rows[0]["compound_id"], c["id"])
        self.call("DELETE", f"compounds/{c['id']}")
        _, rows = self.call("GET", "page-reads")
        self.assertEqual((len(rows), rows[0]["compound_id"]), (1, None))

    def test_refuses_empty_and_keeps_the_latest(self):
        self.assertEqual(self.call("POST", "page-reads", {"result": {"title": "no sections"}})[0], 400)
        kept = app.PAGE_READS_KEPT
        app.PAGE_READS_KEPT = 3
        try:
            for i in range(5):
                self.call("POST", "page-reads", {"result": result(url=f"https://example.com/{i}", title=f"P{i}"), "compound": "X"})
            _, rows = self.call("GET", "page-reads")
            self.assertEqual({r["title"] for r in rows}, {"P2", "P3", "P4"})
        finally:
            app.PAGE_READS_KEPT = kept

    def test_reads_from_the_retired_site_buttons_read_their_address_again(self):
        self.call("POST", "page-reads", {"result": result(url="https://sitebutton.example.com/peptides/bpc-157"), "compound": "BPC-157",
                                         "kind": "site", "again": {"endpoint": "peptibase", "body": {"slug": ""}}})
        _, rows = self.call("GET", "page-reads")
        self.assertEqual(rows[0]["again"], {"endpoint": "page-import", "body": {"url": "https://sitebutton.example.com/peptides/bpc-157"}})

    def test_example_file_and_learning_the_address(self):
        status, text = self.call("GET", "source-recipes/example")
        self.assertEqual(status, 200)
        import json
        data = json.loads(text) if isinstance(text, str) else text
        self.assertEqual(set(data["help"]["fields"]), app.RECIPE_FIELDS)
        status, r = self.call("POST", "source-recipes/import", {"text": json.dumps(data)})
        self.assertEqual((status, r["added"]), (200, ["Example site"]))
        _, recipes = self.call("GET", "source-recipes")
        rec = next(x for x in recipes if x["host"] == "example.com")
        self.assertIn({"heading": "how does {compound} work", "field": "mechanism_of_action"}, rec["mapping"])
        self.assertEqual(rec["lookup"], "https://example.com/peptides/{slug}")
        _, learned = self.call("POST", "source-recipes/learn", {"url": "https://www.example.com/peptides/bpc-157/", "name": "BPC-157"})
        self.assertEqual(learned, {"host": "example.com", "lookup": "https://www.example.com/peptides/{slug}/", "existing": "Example site"})
        _, learned = self.call("POST", "source-recipes/learn", {"url": "https://other.example.org/about", "name": "BPC-157"})
        self.assertEqual((learned["lookup"], learned["existing"]), (None, None))