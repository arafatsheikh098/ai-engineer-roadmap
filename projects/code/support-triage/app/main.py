"""The HTTP service.

Lessons: ../python/fastapi.html, ../prod/monitoring.html
Run:  uvicorn app.main:app --reload
  POST /triage   {"text": "..."}  -> category, urgency, reply draft, flags
  GET  /health                    -> for Docker and load balancers
  GET  /metrics                   -> requests, cache hit rate, latency p50/p95, tokens, cost
"""
from __future__ import annotations

import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request

from .cache import TTLCache
from .config import get_settings, make_triager
from .observability import setup_logging
from .schemas import TicketIn, TriageOut
from .service import TriageService


def build_service() -> TriageService:
    s = get_settings()
    return TriageService(make_triager(s), cache=TTLCache(s.cache_max_items, s.cache_ttl_seconds))


def create_app(service: TriageService | None = None) -> FastAPI:
    setup_logging()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.service = service or build_service()
        yield

    app = FastAPI(title="Support triage", version="1.0", lifespan=lifespan)

    @app.post("/triage", response_model=TriageOut)
    def triage(ticket: TicketIn, request: Request) -> TriageOut:
        # Reuse the caller's request id if it sent one, so logs can be joined across services.
        request_id = request.headers.get("x-request-id") or uuid.uuid4().hex[:12]
        return app.state.service.handle(ticket.text, request_id=request_id)

    @app.get("/health")
    def health() -> dict:
        svc: TriageService = app.state.service
        return {"status": "ok", "backend": svc.triager.name, "cache_items": len(svc.cache)}

    @app.get("/metrics")
    def metrics() -> dict:
        return app.state.service.metrics.snapshot()

    return app


app = create_app()
