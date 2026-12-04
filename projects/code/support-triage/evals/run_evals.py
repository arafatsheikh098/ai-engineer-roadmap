"""Run the labelled eval set and report accuracy, cost and latency.

Lessons: ../evals/why-evals.html, ../ml/metrics.html
Run:  python -m evals.run_evals                     (rules baseline, no key needed)
      python -m evals.run_evals --backend claude    (needs ANTHROPIC_API_KEY)
Exit code 1 when category accuracy is below --threshold, so CI can block a bad change.
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from collections import Counter
from pathlib import Path

from app.cache import TTLCache
from app.config import Settings, get_settings, make_triager
from app.service import TriageService

DATA = Path(__file__).parent / "tickets.jsonl"


def load_cases(path: Path = DATA) -> list[dict]:
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def run(service: TriageService, cases: list[dict]) -> dict:
    rows, started = [], time.perf_counter()
    for case in cases:
        out = service.handle(case["text"], request_id=f"eval-{case['id']}")
        rows.append({"id": case["id"], "want": (case["category"], case["urgency"]),
                     "got": (out.category, out.urgency), "flags": out.flags})
    n = len(rows)
    cat_ok = sum(r["want"][0] == r["got"][0] for r in rows)
    urg_ok = sum(r["want"][1] == r["got"][1] for r in rows)
    both_ok = sum(r["want"] == r["got"] for r in rows)
    per_cat = {}
    for cat, total in Counter(r["want"][0] for r in rows).items():     # recall per category
        per_cat[cat] = round(sum(r["want"][0] == cat == r["got"][0] for r in rows) / total, 2)
    snap = service.metrics.snapshot()
    return {
        "cases": n,
        "category_accuracy": round(cat_ok / n, 3),
        "urgency_accuracy": round(urg_ok / n, 3),
        "both_correct": round(both_ok / n, 3),
        "category_recall": dict(sorted(per_cat.items())),
        "cost_usd": snap["cost_usd_total"],
        "latency_ms_p50": snap["latency_ms_p50"],
        "seconds": round(time.perf_counter() - started, 2),
        "failures": [r for r in rows if r["want"] != r["got"]],
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--backend", choices=["rules", "claude"], default="rules")
    parser.add_argument("--threshold", type=float, default=0.75, help="minimum category accuracy")
    args = parser.parse_args(argv)

    s = get_settings()
    settings = Settings(args.backend, s.claude_model, 0, 1, s.has_api_key)
    service = TriageService(make_triager(settings), cache=TTLCache(max_items=0))   # no cache: measure every call
    report = run(service, load_cases())

    print(f"backend={service.triager.name}  cases={report['cases']}")
    print(f"category accuracy {report['category_accuracy']:.0%}   urgency accuracy {report['urgency_accuracy']:.0%}"
          f"   both right {report['both_correct']:.0%}")
    print("recall by category:", report["category_recall"])
    print(f"cost ${report['cost_usd']:.4f}   p50 latency {report['latency_ms_p50']} ms   total {report['seconds']} s")
    for f in report["failures"]:
        print(f"  ✗ #{f['id']}: wanted {f['want']}, got {f['got']}")
    passed = report["category_accuracy"] >= args.threshold
    print("PASS" if passed else f"FAIL: category accuracy below {args.threshold:.0%}")
    return 0 if passed else 1


if __name__ == "__main__":
    sys.exit(main())
