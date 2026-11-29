"""tools/privacy_check.py flags secrets and personal details, and lets allowed text through."""
import importlib.util
import re
import unittest

from tests.support import ROOT

spec = importlib.util.spec_from_file_location("privacy_check", ROOT / "tools" / "privacy_check.py")
pc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pc)


class PrivacyCheck(unittest.TestCase):
    def setUp(self):
        self.rules = [(n, re.compile(rx)) for n, rx in pc.CONTENT_RULES] + [("private term", re.compile("secretword", re.I))]
        self.allow = [re.compile(r"^192\.168\.1\.20$")]

    def flagged(self, line):
        return {name for name, _ in pc.scan_line(line, self.rules, self.allow)}

    def test_flags_secrets_and_personal_details(self):
        cases = {
            'key = "sk-ant-api03-ABCDEFGHIJKLMNOPQRSTUVWXYZ012345"': "Anthropic API key",  # privacy:allow (fake test value)
            "token ghp_abcdefghijklmnopqrstuvwxyz0123456789": "GitHub token",  # privacy:allow (fake test value)
            "AKIAABCDEFGHIJKLMNOP": "AWS access key",  # privacy:allow (fake test value)
            "-----BEGIN RSA PRIVATE KEY-----": "private key",  # privacy:allow (fake test value)
            "mail someone@gmail.com": "email address",  # privacy:allow (fake test value)
            r"C:\Users\alice\Desktop": "Windows profile path",  # privacy:allow (fake test value)
            "host 10.1.2.3": "private network address",  # privacy:allow (fake test value)
            "my SecretWord here": "private term",  # privacy:allow (fake test value)
        }
        for line, rule in cases.items():
            with self.subTest(line=line):
                self.assertIn(rule, self.flagged(line))

    def test_lets_safe_text_through(self):
        for line in ["someone@users.noreply.github.com", r"C:\Users\you\Documents", "server 192.168.1.20",
                     "anything secretword privacy:allow", "dose 250 mcg daily"]:
            with self.subTest(line=line):
                self.assertEqual(self.flagged(line), set())

    def test_blocked_paths(self):
        for path in [".secrets/notes.md", "data/peptides.sqlite", "exports/orders.csv", "attachments/a.pdf", ".env"]:
            with self.subTest(path=path):
                self.assertTrue(pc.check_path(path))
        self.assertFalse(pc.check_path("library/seed.json"))


if __name__ == "__main__":
    unittest.main()
