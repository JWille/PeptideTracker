#!/usr/bin/env python3
"""Privacy check: stop private information from reaching the repository.

  python tools/privacy_check.py            # staged changes (what the pre-commit hook runs)
  python tools/privacy_check.py --all      # every tracked file as it is in the index
  python tools/privacy_check.py --history  # every line ever added, in all commits
  python tools/privacy_check.py --range origin/main..HEAD   # lines added in those commits (pre-push)

Checks:
  * paths that must never be committed (.secrets/, databases, CSV exports, attachments, keys, .env files)
  * secret-shaped text (API keys, tokens, private keys, credential assignments)
  * personal details (email addresses, Windows profile paths, private network addresses)
  * your own terms, one regular expression per line, in .secrets/private-patterns.txt (case-insensitive).
    That list lives in .secrets/ because the list itself is private.

A false positive can be allowed by adding a regular expression to tools/privacy-allow.txt (matched against the
flagged text), or by putting "privacy:allow" on the same line. Exit code 1 when anything is found.
Uses only the Python standard library.
"""
import argparse
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PRIVATE_PATTERNS = os.path.join(ROOT, ".secrets", "private-patterns.txt")
ALLOW_FILE = os.path.join(ROOT, "tools", "privacy-allow.txt")

BLOCKED_PATHS = [
    (r"(^|/)\.secrets/", "private folder"),
    (r"\.(sqlite|sqlite-wal|sqlite-shm|db)$", "database file"),
    (r"\.csv$", "CSV export (may hold your data)"),
    (r"(^|/)attachments/", "uploaded attachment"),
    (r"(^|/)\.env(\.|$)", "environment file"),
    (r"\.(pem|key|pfx|p12)$", "key or certificate file"),
    (r"(^|/)(id_rsa|id_ed25519)(\.pub)?$", "SSH key"),
]

CONTENT_RULES = [
    ("private key", r"-----BEGIN [A-Z ]*PRIVATE KEY-----"),
    ("Anthropic API key", r"\bsk-ant-[A-Za-z0-9_\-]{20,}"),
    ("OpenAI-style API key", r"\bsk-(?:proj-)?[A-Za-z0-9_\-]{32,}"),
    ("GitHub token", r"\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})"),
    ("AWS access key", r"\bAKIA[0-9A-Z]{16}\b"),
    ("Google API key", r"\bAIza[0-9A-Za-z_\-]{35}\b"),
    ("Slack token", r"\bxox[abprs]-[A-Za-z0-9\-]{10,}"),
    ("credential assignment",
     r"(?i)\b(?:api[_-]?key|secret|token|passw(?:or)?d|auth)[\w-]*\s*[:=]\s*['\"][A-Za-z0-9_\-/+=.]{16,}['\"]"),
    ("bearer token", r"(?i)\bBearer\s+[A-Za-z0-9_\-.=]{24,}"),
    ("email address", r"\b[A-Za-z0-9._%+\-]+@[A-Za-z0-9\-]+(?:\.[A-Za-z0-9\-]+)*\.[A-Za-z]{2,}\b"),
    ("Windows profile path", r"(?i)\b[A-Z]:\\{1,2}Users\\{1,2}(?!you\b|Public\b|Default\b|<|%|\{)[^\\\s\"'<>]+"),
    ("private network address",
     r"\b(?:10\.\d{1,3}|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b"),
]

# Addresses that are fine to publish.
SAFE_EMAIL = re.compile(r"(?i)(@users\.noreply\.github\.com|@example\.(com|org|net)|^noreply@anthropic\.com)$")


def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, check=True).stdout


def load_lines(path):
    if not os.path.exists(path):
        return []
    with open(path, encoding="utf-8") as f:
        return [ln.strip() for ln in f if ln.strip() and not ln.lstrip().startswith("#")]


def build_rules():
    rules = [(name, re.compile(rx)) for name, rx in CONTENT_RULES]
    for rx in load_lines(PRIVATE_PATTERNS):
        try:
            rules.append(("private term", re.compile(rx, re.IGNORECASE)))
        except re.error as e:
            print(f"privacy-check: bad pattern in .secrets/private-patterns.txt: {rx!r} ({e})", file=sys.stderr)
    allow = [re.compile(rx, re.IGNORECASE) for rx in load_lines(ALLOW_FILE)]
    return rules, allow


def redact(text):
    return text if len(text) <= 8 else text[:4] + "…" + text[-2:]


def scan_line(line, rules, allow):
    if "privacy:allow" in line:
        return []
    hits = []
    for name, rx in rules:
        for m in rx.finditer(line):
            s = m.group(0)
            if name == "email address" and SAFE_EMAIL.search(s):
                continue
            if any(a.search(s) for a in allow):
                continue
            hits.append((name, s))
    return hits


def check_path(path):
    return [why for rx, why in BLOCKED_PATHS if re.search(rx, path.replace("\\", "/"), re.IGNORECASE)]


def scan_blob(path, data, rules, allow, report):
    if b"\0" in data[:8000]:
        return
    for n, line in enumerate(data.decode("utf-8", "replace").splitlines(), 1):
        for name, s in scan_line(line, rules, allow):
            report(f"{path}:{n}: {name}: {redact(s)}")


def scan_index(paths, rules, allow, report):
    for p in paths:
        for why in check_path(p):
            report(f"{p}: {why} must not be committed")
        try:
            data = git("show", f":{p}")
        except subprocess.CalledProcessError:
            continue
        scan_blob(p, data, rules, allow, report)


def scan_log(rev_args, rules, allow, report):
    out = git("log", "-p", "--no-color", "--format=commit %H", "--unified=0", *rev_args).decode("utf-8", "replace")
    commit = path = ""
    for line in out.splitlines():
        if line.startswith("commit "):
            commit = line[7:15]
        elif line.startswith("+++ "):
            path = line[6:] if line.startswith("+++ b/") else line[4:]
            for why in check_path(path):
                report(f"{commit} {path}: {why} was committed")
        elif line.startswith("+") and not line.startswith("+++"):
            for name, s in scan_line(line[1:], rules, allow):
                report(f"{commit} {path}: {name}: {redact(s)}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    g = ap.add_mutually_exclusive_group()
    g.add_argument("--all", action="store_true", help="scan every tracked file")
    g.add_argument("--history", action="store_true", help="scan every line ever added in any commit")
    g.add_argument("--range", help="scan lines added in a revision range, e.g. origin/main..HEAD")
    args = ap.parse_args()

    rules, allow = build_rules()
    found = []
    report = found.append
    if args.history:
        scan_log(["--all"], rules, allow, report)
    elif args.range:
        scan_log([args.range], rules, allow, report)
    elif args.all:
        scan_index(git("ls-files", "-z").decode().split("\0")[:-1], rules, allow, report)
    else:
        staged = git("diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z").decode().split("\0")[:-1]
        scan_index(staged, rules, allow, report)

    if not os.path.exists(PRIVATE_PATTERNS):
        print("privacy-check: note: .secrets/private-patterns.txt not found, so only generic checks ran.",
              file=sys.stderr)
    if found:
        print("privacy-check: possible private information:", file=sys.stderr)
        for f in dict.fromkeys(found):
            print("  " + f, file=sys.stderr)
        print("Fix it, or allow a false positive in tools/privacy-allow.txt or with 'privacy:allow' on the line.",
              file=sys.stderr)
        return 1
    print("privacy-check: clean")
    return 0


if __name__ == "__main__":
    sys.exit(main())
