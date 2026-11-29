"""Saved copies of test / COA links. A local fixture server plays the lab sites, so no real site is contacted."""
import base64
import json
import socket
import threading
import time
import unittest
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from tests.support import AppTestCase, app

PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n"
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==")
PAGE = ("<html><head><title>Certificate 123</title></head><body><h1>Certificate of analysis</h1>"
        + "<p>Purity 99.1% by HPLC. Identity confirmed by mass spectrometry. " * 8 + "</p></body></html>").encode()
SPA = b'<html><head><title>Verify</title></head><body><div id="root"></div><script src="/app.js"></script></body></html>'


class LabSite(BaseHTTPRequestHandler):
    routes = {"/report.pdf": (200, "application/pdf", PDF), "/page": (200, "text/html", PAGE),
              "/spa": (200, "text/html", SPA), "/img": (200, "image/png", PNG),
              "/blocked": (403, "text/html", b"Forbidden"), "/gone": (404, "text/html", b"Not found")}

    def do_GET(self):
        status, ctype, body = self.routes.get(self.path, (404, "text/plain", b"?"))
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class TestCopies(AppTestCase):
    @classmethod
    def setUpClass(cls):
        cls.site = ThreadingHTTPServer(("127.0.0.1", 0), LabSite)
        cls.base = f"http://127.0.0.1:{cls.site.server_address[1]}"
        threading.Thread(target=cls.site.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.site.shutdown()
        cls.site.server_close()

    def setUp(self):
        super().setUp()
        self._guard = app.check_public_url
        app.check_public_url = lambda url: None  # the fixture site is on 127.0.0.1, which the real guard refuses
        self.s = self.store()

    def tearDown(self):
        app.check_public_url = self._guard
        super().tearDown()

    def copy_file(self, row):
        return app.TEST_COPY_DIR() / row["stored_name"]

    def test_pdf_image_and_page_are_saved(self):
        with self.s.connect() as c:
            for path, ctype in (("/report.pdf", "application/pdf"), ("/img", "image/png"), ("/page", "text/html; charset=utf-8")):
                with self.subTest(path=path):
                    row = app.save_test_copy(c, self.base + path)
                    self.assertEqual((row["method"], row["content_type"]), ("saved", ctype))
                    self.assertTrue(self.copy_file(row).is_file())
                    self.assertIsNone(row["last_error"])
            self.assertEqual(app.test_copy_row(c, self.base + "/page")["title"], "Certificate 123")

    def test_failures_are_recorded_in_plain_words(self):
        dead = f"http://127.0.0.1:{free_port()}/x"
        cases = {self.base + "/blocked": "blocks automatic downloads", self.base + "/spa": "built in the browser",
                 self.base + "/gone": "doesn't exist any more", dead: "isn't responding"}
        with self.s.connect() as c:
            for url, words in cases.items():
                with self.subTest(url=url):
                    with self.assertRaises(ValueError) as cm:
                        app.save_test_copy(c, url)
                    self.assertIn(words, str(cm.exception))
                    row = app.test_copy_row(c, url)
                    self.assertIsNone(row["stored_name"])
                    self.assertIn(words, row["last_error"])

    def test_upload_replace_and_remove(self):
        url = self.base + "/blocked"
        with self.s.connect() as c:
            with self.assertRaises(ValueError):
                app.save_test_copy(c, url)
            row = app.upload_test_copy(c, url, "janoshik.png", base64.b64encode(PNG).decode())
            self.assertEqual((row["method"], row["content_type"], row["title"]), ("uploaded", "image/png", "janoshik.png"))
            self.assertIsNone(row["last_error"], "a copy clears the old failure")
            first = self.copy_file(row)
            row2 = app.upload_test_copy(c, url, "coa.pdf", base64.b64encode(PDF).decode())
            self.assertFalse(first.exists(), "replacing removes the old file")
            self.assertEqual(row2["content_type"], "application/pdf")
            with self.assertRaises(ValueError):
                app.upload_test_copy(c, url, "notes.txt", base64.b64encode(b"hello").decode())
            app.remove_test_copy(c, row2["id"])
            self.assertFalse(self.copy_file(row2).exists())
            self.assertIsNone(app.test_copy_row(c, url))

    def test_overview_and_backup_missing(self):
        good, blocked = self.base + "/report.pdf", self.base + "/blocked"
        dead1, dead2 = (f"http://127.0.0.1:{free_port()}/a", None)
        dead2 = dead1.rsplit("/", 1)[0] + "/b"  # same offline host: asked only once per run
        with self.s.connect() as c:
            c.execute("INSERT INTO orders(order_date, product, test1, test2) VALUES ('2026-01-01', 'Semaglutide 10mg', ?, ?)",
                      (f"COA {good}, retest {blocked}.", dead1))
            c.execute("INSERT INTO inventory(item, test1) VALUES ('Semaglutide 10mg', ?)", (f"{good} {dead2}",))
            c.commit()
            ov = app.test_copies_overview(c)
            self.assertEqual((ov["total"], ov["saved"]), (4, 0))
            self.assertEqual({u["table"] for u in next(i for i in ov["items"] if i["url"] == good)["used_by"]}, {"orders", "inventory"})
            t0 = time.time()
            r = app.backup_missing_tests(c)
            self.assertEqual(r["saved"], [good])
            self.assertEqual(len(r["failed"]), 3)
            ov = app.test_copies_overview(c)
            self.assertEqual((ov["saved"], ov["missing"]), (1, 3))
            self.assertTrue(all(i["last_error"] for i in ov["items"] if not i["copy"]))
            self.assertLess(time.time() - t0, 30)

    def test_links_match_the_app_rules(self):
        self.assertEqual(app.test_links("see https://a.test/x), and www.b.test/y. https://c.test/zhttps://d.test/w"),
                         ["https://a.test/x", "https://www.b.test/y", "https://c.test/z", "https://d.test/w"])

    def test_saving_an_order_downloads_nothing_and_copies_are_served_sandboxed(self):
        saved_store = app.STORE
        app.STORE = self.s
        server = app.Server(("127.0.0.1", 0), app.Handler)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            api = f"http://127.0.0.1:{server.server_address[1]}"
            url = self.base + "/report.pdf"
            req = urllib.request.Request(f"{api}/api/orders", method="POST",
                                         headers={"Content-Type": "application/json", "X-App": "1"},
                                         data=json.dumps({"order_date": "2026-02-01", "product": "Tirzepatide 10mg",
                                                          "test1": url}).encode())
            urllib.request.urlopen(req, timeout=10).read()
            time.sleep(0.5)
            with self.s.connect() as c:
                self.assertIsNone(app.test_copy_row(c, url), "keeping a copy is optional: nothing happens until asked")
                page = app.save_test_copy(c, self.base + "/page")
            with urllib.request.urlopen(f"{api}/test-copies/{page['stored_name']}") as r:
                self.assertIn("sandbox", r.headers["Content-Security-Policy"])
                self.assertEqual(r.headers["X-Content-Type-Options"], "nosniff")
        finally:
            server.shutdown()
            server.server_close()
            app.STORE = saved_store


if __name__ == "__main__":
    unittest.main()
