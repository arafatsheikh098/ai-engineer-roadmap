"""The query pipeline: question -> embed -> retrieve top-k -> gate -> generate -> cite.

Lesson: ../rag/retrieval.html
"""
from __future__ import annotations

from dataclasses import dataclass, field

from .embedder import Embedder
from .llm import IDK, Generator, cited_numbers
from .store import VectorStore


@dataclass
class Citation:
    n: int            # the number used in the answer, e.g. 2 for "[2]"
    source: str
    heading: str
    score: float
    snippet: str


@dataclass
class AskResult:
    answer: str
    grounded: bool                    # False when we said "I don't know"
    best_score: float
    citations: list[Citation] = field(default_factory=list)


class RagPipeline:
    def __init__(self, store: VectorStore, embedder: Embedder, generator: Generator,
                 top_k: int = 4, min_score: float = 0.30):
        if store.embedder_name != embedder.name:
            raise ValueError(f"Index was built with {store.embedder_name!r} but the app uses "
                             f"{embedder.name!r}. Re-run ingest.")
        self.store, self.embedder, self.generator = store, embedder, generator
        self.top_k, self.min_score = top_k, min_score

    def retrieve(self, question: str):
        query_vector = self.embedder.embed([question])[0]
        return self.store.search(query_vector, self.top_k)

    def ask(self, question: str) -> AskResult:
        hits = self.retrieve(question)
        best = hits[0][1] if hits else 0.0

        # Gate 1: weak retrieval means the answer probably isn't in the documents.
        # Saying so is cheaper and safer than letting the model guess.
        if best < self.min_score:
            return AskResult(answer=IDK, grounded=False, best_score=best)

        chunks = [chunk for chunk, _ in hits]
        answer = self.generator.generate(question, chunks)

        # Gate 2: the model itself may decide the sources don't answer the question.
        if answer.strip() == IDK:
            return AskResult(answer=IDK, grounded=False, best_score=best)

        # Keep only the sources the answer actually cites (ignore out-of-range numbers).
        numbers = [n for n in cited_numbers(answer) if 1 <= n <= len(hits)]
        citations = [Citation(n=n, source=hits[n - 1][0].source, heading=hits[n - 1][0].heading,
                              score=round(hits[n - 1][1], 3), snippet=hits[n - 1][0].text[:240])
                     for n in numbers]
        return AskResult(answer=answer, grounded=bool(citations), best_score=best, citations=citations)
