"""Shared test setup: every test runs against throwaway databases and folders, never your real data or config.

Run all tests from the repo root:  python -m unittest
"""
import json
import shutil
import sys
import tempfile
import threading
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import app  # noqa: E402

REAL_SEED = ROOT / "library" / "seed.json"


class AppTestCase(unittest.TestCase):
    """Gives each test a temp folder, with the app's config, attachments, images and old-library paths pointed into it."""

    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="pt-test-"))
        self._saved = {k: getattr(app, k) for k in ("CONFIG_DIR", "CONFIG_FILE", "ATTACH_DIR", "IMAGE_DIR",
                                                     "LEGACY_LIBRARY_FILE")}
        app.CONFIG_DIR = self.tmp / "config"
        app.CONFIG_FILE = app.CONFIG_DIR / "config.json"
        app.ATTACH_DIR = self.tmp / "attachments"
        app.IMAGE_DIR = self.tmp / "images"
        app.LEGACY_LIBRARY_FILE = self.tmp / "no-legacy-library.json"
        self.seed_path = self.tmp / "seed.json"
        shutil.copy(REAL_SEED, self.seed_path)

    def tearDown(self):
        for k, v in self._saved.items():
            setattr(app, k, v)
        shutil.rmtree(self.tmp, ignore_errors=True)

    # -- helpers ---------------------------------------------------------------
    def store(self, name="test.sqlite", seed=True):
        """A Store with its own database (created) and the temp copy of the starter file (or none)."""
        s = app.Store()
        s.seeds = app.Seeds(self.seed_path if seed else self.tmp / "no-seed.json")
        s.open(str(self.tmp / name), create=True, remember=False)
        return s

    def edit_seed(self, fn):
        """Change the temp starter file; fn gets the parsed JSON to modify."""
        data = json.loads(self.seed_path.read_text(encoding="utf-8"))
        fn(data)
        time.sleep(0.02)  # make sure the file time moves on
        self.seed_path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

    @staticmethod
    def seed_entry(data, seed_id):
        return next(c for c in data["compounds"] if c["seed_id"] == seed_id)

    @staticmethod
    def row(conn, name):
        return conn.execute("SELECT * FROM compounds WHERE name = ? COLLATE NOCASE", (name,)).fetchone()

    @staticmethod
    def add_compound(conn, name, **cols):
        cols = {"name": name, **cols}
        cid = conn.execute(f"INSERT INTO compounds ({', '.join(cols)}) VALUES ({', '.join('?' * len(cols))})",
                           list(cols.values())).lastrowid
        conn.commit()
        return cid


class ApiTestCase(AppTestCase):
    """AppTestCase plus the HTTP API served for real on a free local port; call() makes a request."""
    def setUp(self):
        super().setUp()
        self._store = app.STORE
        app.STORE = self.store()
        self.server = app.Server(("127.0.0.1", 0), app.Handler)
        self.base = f"http://127.0.0.1:{self.server.server_address[1]}/api/"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        app.STORE = self._store
        super().tearDown()

    def call(self, method, path, body=None, headers=True):
        h = {"Content-Type": "application/json", "X-App": "1"} if headers else {}
        req = urllib.request.Request(self.base + path, method=method, headers=h,
                                     data=json.dumps(body).encode() if body is not None else None)
        try:
            with urllib.request.urlopen(req, timeout=10) as r:
                raw = r.read()
                return r.status, (json.loads(raw) if "json" in r.headers.get("Content-Type", "") else raw.decode("utf-8-sig"))
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read() or b"{}")
