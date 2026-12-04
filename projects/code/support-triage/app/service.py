"""One ticket, start to finish: redact -> check cache -> classify -> check output -> log.

This file holds the business logic, with no web code, so it is easy to test and to reuse
from the eval runner.
"""
from __future__ import annotations

import logging
import time
import uuid

from .cache import TTLCache, cache_key
from .guardrails import check_output, input_flags, redact_pii
from .observability import Metrics
from .schemas import TriageOut, TriageResult
from .triage import PROMPT_VERSION, Triager, TriageCall

log = logging.getLogger("triage")

SAFE_FALLBACK = TriageResult(
    category="other", urgency="medium", summary="Automatic triage failed; needs a person.",
    reply_draft="Thanks for contacting Haat Online. A member of our team will get back to you soon.",
    needs_human=True)


class TriageService:
    def __init__(self, triager: Triager, cache: TTLCache | None = None, metrics: Metrics | None = None):
        self.triager = triager
        self.cache = cache if cache is not None else TTLCache()
        self.metrics = metrics or Metrics()

    def handle(self, text: str, request_id: str | None = None) -> TriageOut:
        request_id = request_id or uuid.uuid4().hex[:12]
        started = time.perf_counter()

        # 1. Input guardrails: personal data never reaches the model, the cache or the logs.
        clean, pii = redact_pii(text)
        flags = [f"pii_redacted:{kind}" for kind in pii] + input_flags(clean)

        # 2. Cache: the same (redacted) ticket, prompt and model -> the same answer, for free.
        key = cache_key(PROMPT_VERSION, self.triager.name, clean)
        cached = self.cache.get(key)
        call = TriageCall(result=cached, model=self.triager.name) if cached else None
        error = False

        # 3. Classify, then 4. output guardrails. Only checked results are cached.
        if call is None:
            try:
                call = self.triager.triage(clean)
                result, out_flags = check_output(call.result, flags)
                call.result = result
                flags += out_flags
                self.cache.set(key, result)
            except Exception as exc:           # the service stays up even when the model fails
                log.warning("triage failed", extra={"fields": {"request_id": request_id, "error": str(exc)}})
                call = TriageCall(result=SAFE_FALLBACK, model=self.triager.name)
                flags.append("triage_failed")
                error = True

        latency_ms = round((time.perf_counter() - started) * 1000, 1)
        r = call.result
        self.metrics.record(latency_ms=latency_ms, cached=cached is not None, category=r.category, flags=flags,
                            input_tokens=call.input_tokens, output_tokens=call.output_tokens,
                            cost_usd=call.cost_usd, error=error)
        # 5. One structured log line per request. No ticket text, no personal data.
        log.info("triaged", extra={"fields": {
            "request_id": request_id, "category": r.category, "urgency": r.urgency,
            "needs_human": r.needs_human, "cached": cached is not None, "latency_ms": latency_ms,
            "model": call.model, "input_tokens": call.input_tokens, "output_tokens": call.output_tokens,
            "cost_usd": round(call.cost_usd, 6), "flags": flags}})
        return TriageOut(request_id=request_id, cached=cached is not None, latency_ms=latency_ms,
                         model=call.model, flags=flags, **r.model_dump())
