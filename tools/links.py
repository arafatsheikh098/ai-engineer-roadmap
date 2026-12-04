#!/usr/bin/env python3
"""Check every local href/src in the site's HTML points at a file that exists.

Usage: python3 tools/links.py      (exit code 1 if any link is broken)
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
ATTR = re.compile(r'''(?:href|src)\s*=\s*["']([^"'#?]+)''')
bad = 0
for page in sorted(ROOT.rglob("*.html")):
    if "tools" in page.parts or "code" in page.relative_to(ROOT).parts[:2]:
        continue
    for target in ATTR.findall(page.read_text(encoding="utf-8")):
        if re.match(r"^(https?:|mailto:|data:|javascript:)", target) or "${" in target:
            continue
        if not (page.parent / target).resolve().exists():
            bad += 1
            print(f"✗ {page.relative_to(ROOT)} → {target}")
print(f"{bad} broken link(s)")
sys.exit(1 if bad else 0)
