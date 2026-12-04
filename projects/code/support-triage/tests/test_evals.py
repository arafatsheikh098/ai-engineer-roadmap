from app.cache import TTLCache
from app.service import TriageService
from app.triage import RuleTriager
from evals.run_evals import load_cases, run


def test_eval_set_is_big_and_valid():
    cases = load_cases()
    assert len(cases) >= 20
    assert {c["category"] for c in cases} >= {"delivery", "payment", "refund", "account", "product", "other"}


def test_runner_reports_accuracy():
    report = run(TriageService(RuleTriager(), cache=TTLCache(max_items=0)), load_cases())
    assert 0 <= report["category_accuracy"] <= 1
    assert report["category_accuracy"] >= 0.75         # the baseline the LLM must beat
