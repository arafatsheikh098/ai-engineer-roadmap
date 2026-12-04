import pytest
from pydantic import ValidationError

from app.schemas import TriageResult
from app.service import TriageService
from app.triage import ClaudeTriager, RuleTriager, TriageError, cost_usd

from .fakes import GOOD, FakeAnthropic


def test_claude_triager_sends_a_json_schema_and_counts_cost():
    fake = FakeAnthropic(GOOD)
    call = ClaudeTriager("claude-haiku-5-5", client=fake).triage("charged twice on bKash")
    req = fake.calls[0]
    assert req["output_config"]["format"]["type"] == "json_schema"
    assert call.result.category == "payment"
    assert call.cost_usd == pytest.approx(cost_usd("claude-haiku-5-5", 1000, 200))
    assert call.cost_usd == pytest.approx((1000 * 0.10 + 200 * 0.50) / 1e6)


def test_bad_model_output_is_rejected():
    with pytest.raises(TriageError):
        ClaudeTriager(client=FakeAnthropic({**GOOD, "category": "weather"})).triage("x")
    with pytest.raises(TriageError):
        ClaudeTriager(client=FakeAnthropic(GOOD, stop_reason="refusal")).triage("x")
    with pytest.raises(ValidationError):
        TriageResult(**{**GOOD, "surprise": 1})        # extra fields are forbidden


def test_pii_never_reaches_the_model_and_second_call_is_cached():
    fake = FakeAnthropic(GOOD)
    svc = TriageService(ClaudeTriager("claude-haiku-5-5", client=fake))
    text = "bKash charged twice! My number is 01712345678"
    first, second = svc.handle(text), svc.handle(text)
    sent = fake.calls[0]["messages"][0]["content"]
    assert "01712345678" not in sent and "[PHONE]" in sent
    assert "pii_redacted:phone" in first.flags
    assert (first.cached, second.cached) == (False, True)
    assert len(fake.calls) == 1                         # the second answer was free
    snap = svc.metrics.snapshot()
    assert snap["requests"] == 2 and snap["cache_hit_rate"] == 0.5


def test_model_failure_returns_a_safe_fallback():
    class Broken:
        name = "broken"
        def triage(self, text):
            raise RuntimeError("timeout")
    out = TriageService(Broken()).handle("my parcel is late")
    assert out.needs_human and "triage_failed" in out.flags


def test_rules_baseline_works_offline():
    call = RuleTriager().triage("Someone hacked my account and changed the password")
    assert (call.result.category, call.result.urgency) == ("account", "high")
