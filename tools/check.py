#!/usr/bin/env python3
"""Smoke-test pages of the AI Engineer Roadmap in headless Chromium.

Usage:
  python3 tools/check.py <module>            # every .html in <module>/
  python3 tools/check.py <module> --shots    # also save light+dark screenshots
  python3 tools/check.py index.html          # a single page

For each page it reports:
  - JS errors (console.error and uncaught exceptions)
  - sideways scrolling on a 390px-wide phone
  - quiz blocks whose data-answer points at a missing option
  - lesson pages missing a required section
Screenshots go to tools/shots/<module>/<page>-<theme>.png (git-ignored).
Exit code 1 if any page has a problem.
"""
import pathlib
import sys

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
REQUIRED = [".tldr", ".goals", ".callout.analogy", "figure.viz", "ol.steps", ".example",
            "details.code", ".quiz", ".takeaways"]


def pages_for(arg):
    p = (ROOT / arg).resolve()
    if p.is_file():
        return [p]
    return sorted(p.glob("*.html"))


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    shots = "--shots" in sys.argv
    if not args:
        print(__doc__)
        sys.exit(2)
    files = [f for a in args for f in pages_for(a)]
    bad = 0
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch()
        except Exception:
            browser = pw.chromium.launch(channel="chrome")   # fall back to installed Google Chrome
        for f in files:
            problems = []
            for theme in (["light", "dark"] if shots else ["light"]):
                for width in ([1280, 390] if theme == "light" else [1280]):
                    ctx = browser.new_context(viewport={"width": width, "height": 900})
                    ctx.add_init_script(f"localStorage.setItem('aieng:theme', JSON.stringify('{theme}'));"
                                        "localStorage.setItem('aieng:mode', JSON.stringify('deep'));")
                    page = ctx.new_page()
                    errs = []
                    page.on("console", lambda m: m.type == "error" and errs.append(m.text))
                    page.on("pageerror", lambda e: errs.append(str(e)))
                    page.goto(f.as_uri())
                    page.wait_for_timeout(900)
                    for e in errs:
                        problems.append(f"[{theme} {width}px] JS error: {e}")
                    if width == 390:
                        sw = page.evaluate("document.documentElement.scrollWidth")
                        if sw > 392:
                            problems.append(f"[390px] page scrolls sideways (scrollWidth={sw})")
                    if width == 1280 and theme == "light":
                        bad_q = page.evaluate("""() => [...document.querySelectorAll('.q')]
                            .filter(q => !q.querySelectorAll('button.opt')[+q.dataset.answer])
                            .map(q => (q.querySelector('p')||{}).textContent)""")
                        for q in bad_q:
                            problems.append(f"quiz answer index out of range: {q!r}")
                        if page.evaluate("document.body.dataset.page") == "lesson":
                            for sel in REQUIRED:
                                if not page.query_selector(sel):
                                    problems.append(f"missing section: {sel}")
                    if shots and width == 1280:
                        out = ROOT / "tools" / "shots" / f.parent.name
                        out.mkdir(parents=True, exist_ok=True)
                        page.screenshot(path=str(out / f"{f.stem}-{theme}.png"), full_page=True)
                    ctx.close()
            rel = f.relative_to(ROOT) if f.is_relative_to(ROOT) else f
            if problems:
                bad += 1
                print(f"✗ {rel}")
                for p in problems:
                    print("    " + p)
            else:
                print(f"✓ {rel}")
        browser.close()
    print(f"\n{len(files) - bad}/{len(files)} pages clean")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
