"""Step 3: turn text into vectors (embeddings).

Lesson: ../rag/embeddings.html
Two backends share one tiny interface, `embed(texts) -> np.ndarray`:
  * SentenceTransformerEmbedder: a real embedding model that runs on your laptop.
  * HashingEmbedder: a bag-of-words stand-in with no downloads. It only matches
    shared words, not meaning, but it makes tests fast and offline.
Every vector is L2-normalised, so a dot product equals cosine similarity.
"""
from __future__ import annotations

import hashlib
import re
from typing import Protocol

import numpy as np


class Embedder(Protocol):
    name: str

    def embed(self, texts: list[str]) -> np.ndarray:
        """Return an array of shape (len(texts), dim), one unit-length row per text."""
        ...


def _normalise(vectors: np.ndarray) -> np.ndarray:
    norms = np.linalg.norm(vectors, axis=1, keepdims=True)
    return vectors / np.where(norms == 0, 1, norms)


class SentenceTransformerEmbedder:
    def __init__(self, model_name: str = "sentence-transformers/all-MiniLM-L6-v2"):
        from sentence_transformers import SentenceTransformer  # heavy import, so done lazily

        self.name = model_name
        self._model = SentenceTransformer(model_name)

    def embed(self, texts: list[str]) -> np.ndarray:
        vectors = self._model.encode(texts, normalize_embeddings=True, convert_to_numpy=True)
        return np.asarray(vectors, dtype=np.float32)


STOPWORDS = set("a an the is are was were be to of in on at for and or by with from it this that i you we can do does how what when where who".split())


class HashingEmbedder:
    """Hash each word into one of `dim` buckets and count. Offline and deterministic."""

    def __init__(self, dim: int = 512):
        self.name = f"hashing-{dim}"
        self.dim = dim

    def _bucket(self, word: str) -> int:
        # hashlib, not hash(): Python's hash() changes every run
        return int(hashlib.md5(word.encode("utf-8")).hexdigest(), 16) % self.dim

    def embed(self, texts: list[str]) -> np.ndarray:
        out = np.zeros((len(texts), self.dim), dtype=np.float32)
        for row, text in enumerate(texts):
            for word in re.findall(r"[a-z0-9]+", text.lower()):
                if word not in STOPWORDS:
                    out[row, self._bucket(word.rstrip("s") or word)] += 1.0
        return _normalise(out)


def make_embedder(backend: str, model_name: str) -> Embedder:
    if backend == "hashing":
        return HashingEmbedder()
    if backend == "sentence-transformers":
        return SentenceTransformerEmbedder(model_name)
    raise ValueError(f"Unknown EMBEDDING_BACKEND: {backend!r}")
