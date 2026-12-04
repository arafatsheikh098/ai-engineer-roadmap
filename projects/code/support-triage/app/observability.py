"""Structured logs and live metrics.

Lesson: ../prod/monitoring.html
Each request writes ONE JSON log line with latency, tokens, cost and the decision.
Personal data is never logged: only the kinds of PII found ("phone"), never the values.
"""
from __future__ import annotations

import json
import logging
import threading
import time
from collections import Counter, deque


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        line = {"ts": round(record.created, 3), "level": record.levelname, "msg": record.getMessage()}
        line.update(getattr(record, "fields", {}))
        return json.dumps(line, ensure_ascii=False)


def setup_logging(level: int = logging.INFO) -> logging.Logger:
    handler = logging.StreamHandler()
    handler.setFormatter(JsonFormatter())
    logger = logging.getLogger("triage")
    logger.handlers[:] = [handler]
    logger.setLevel(level)
    logger.propagate = False
    return logger


def _percentile(values: list[float], p: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    index = min(len(ordered) - 1, max(0, round(p / 100 * (len(ordered) - 1))))
    return round(ordered[index], 1)


class Metrics:
    """Counters since the service started, plus the last 500 latencies for percentiles."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.started = time.time()
        self.requests = self.cache_hits = self.errors = 0
        self.input_tokens = self.output_tokens = 0
        self.cost_usd = 0.0
        self.latencies: deque[float] = deque(maxlen=500)
        self.categories: Counter[str] = Counter()
        self.flags: Counter[str] = Counter()

    def record(self, *, latency_ms: float, cached: bool, category: str, flags: list[str],
               input_tokens: int = 0, output_tokens: int = 0, cost_usd: float = 0.0, error: bool = False) -> None:
        with self._lock:
            self.requests += 1
            self.cache_hits += cached
            self.errors += error
            self.input_tokens += input_tokens
            self.output_tokens += output_tokens
            self.cost_usd += cost_usd
            self.latencies.append(latency_ms)
            self.categories[category] += 1
            self.flags.update(flags)

    def snapshot(self) -> dict:
        with self._lock:
            lat = list(self.latencies)
            return {
                "uptime_s": round(time.time() - self.started),
                "requests": self.requests,
                "cache_hit_rate": round(self.cache_hits / self.requests, 3) if self.requests else 0.0,
                "errors": self.errors,
                "latency_ms_p50": _percentile(lat, 50),
                "latency_ms_p95": _percentile(lat, 95),
                "tokens": {"input": self.input_tokens, "output": self.output_tokens},
                "cost_usd_total": round(self.cost_usd, 6),
                "categories": dict(self.categories),
                "flags": dict(self.flags),
            }
