"""The web service: FastAPI + a one-page front end.

Lesson: ../python/fastapi.html
Run:  uvicorn app.main:app --reload     then open http://127.0.0.1:8000
"""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from .config import get_settings
from .embedder import make_embedder
from .ingest import build_index
from .llm import ClaudeGenerator, ExtractiveGenerator
from .rag import AskResult, RagPipeline
from .store import VectorStore

log = logging.getLogger("docs-chatbot")
STATIC = Path(__file__).parent / "static"


class AskIn(BaseModel):
    question: str = Field(min_length=3, max_length=500)


class CitationOut(BaseModel):
    n: int
    source: str
    heading: str
    score: float
    snippet: str


class AskOut(BaseModel):
    answer: str
    grounded: bool
    best_score: float
    citations: list[CitationOut]


def build_pipeline() -> RagPipeline:
    s = get_settings()
    embedder = make_embedder(s.embedding_backend, s.embedding_model)
    if VectorStore.exists(s.index_dir):
        store = VectorStore.load(s.index_dir)
    else:  # first run: build the index automatically
        store = build_index(s.docs_dir, embedder, s.chunk_size, s.chunk_overlap)
        store.save(s.index_dir)
    generator = ClaudeGenerator(s.claude_model) if s.has_api_key else ExtractiveGenerator()
    log.info("pipeline ready: %d chunks, generator=%s", len(store), generator.name)
    return RagPipeline(store, embedder, generator, top_k=s.top_k, min_score=s.min_score)


def create_app(pipeline: RagPipeline | None = None) -> FastAPI:
    """Pass a ready pipeline in tests; otherwise one is built when the server starts."""

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.pipeline = pipeline or build_pipeline()
        yield

    app = FastAPI(title="Chat with your documents", lifespan=lifespan)

    @app.get("/")
    def home() -> FileResponse:
        return FileResponse(STATIC / "index.html")

    @app.get("/health")
    def health() -> dict:
        p: RagPipeline = app.state.pipeline
        return {"status": "ok", "chunks": len(p.store), "generator": p.generator.name}

    @app.post("/ask", response_model=AskOut)
    def ask(body: AskIn) -> AskResult:
        # A plain `def` endpoint runs in a thread pool, so a slow LLM call doesn't block other requests.
        try:
            return app.state.pipeline.ask(body.question)
        except Exception as exc:  # log the details, show the user something calm
            log.exception("ask failed")
            raise HTTPException(status_code=502, detail="The answer service failed. Try again.") from exc

    return app


logging.basicConfig(level=logging.INFO)
app = create_app()
