"""Step 4: a tiny persistent vector store (NumPy + JSON).

Lesson: ../rag/vector-databases.html
For a few thousand chunks, brute force (one matrix multiply) is fast enough.
Swap this class for Chroma, Qdrant or pgvector when you have millions.
Files written to the index folder:
  vectors.npy  float32 matrix, one row per chunk
  chunks.json  the chunk text and metadata, in the same order
  meta.json    which embedder built the index (vectors from different models don't mix)
"""
from __future__ import annotations

import json
from dataclasses import asdict
from pathlib import Path

import numpy as np

from .chunking import Chunk


class VectorStore:
    def __init__(self, embedder_name: str):
        self.embedder_name = embedder_name
        self.chunks: list[Chunk] = []
        self.vectors = np.zeros((0, 0), dtype=np.float32)

    def __len__(self) -> int:
        return len(self.chunks)

    def add(self, chunks: list[Chunk], vectors: np.ndarray) -> None:
        if len(chunks) != len(vectors):
            raise ValueError("need exactly one vector per chunk")
        vectors = np.asarray(vectors, dtype=np.float32)
        self.vectors = vectors if len(self.chunks) == 0 else np.vstack([self.vectors, vectors])
        self.chunks.extend(chunks)

    def search(self, query_vector: np.ndarray, k: int = 4) -> list[tuple[Chunk, float]]:
        """Return the k most similar chunks with their cosine similarity, best first."""
        if not self.chunks:
            return []
        scores = self.vectors @ np.asarray(query_vector, dtype=np.float32)   # cosine, since rows are unit length
        k = min(k, len(self.chunks))
        best = np.argsort(-scores)[:k]
        return [(self.chunks[i], float(scores[i])) for i in best]

    def save(self, folder: Path) -> None:
        folder.mkdir(parents=True, exist_ok=True)
        np.save(folder / "vectors.npy", self.vectors)
        (folder / "chunks.json").write_text(
            json.dumps([asdict(c) for c in self.chunks], ensure_ascii=False, indent=1), encoding="utf-8")
        (folder / "meta.json").write_text(
            json.dumps({"embedder": self.embedder_name, "count": len(self.chunks)}), encoding="utf-8")

    @classmethod
    def load(cls, folder: Path) -> "VectorStore":
        meta = json.loads((folder / "meta.json").read_text(encoding="utf-8"))
        store = cls(meta["embedder"])
        store.chunks = [Chunk(**c) for c in json.loads((folder / "chunks.json").read_text(encoding="utf-8"))]
        store.vectors = np.load(folder / "vectors.npy")
        return store

    @staticmethod
    def exists(folder: Path) -> bool:
        return (folder / "meta.json").exists()
