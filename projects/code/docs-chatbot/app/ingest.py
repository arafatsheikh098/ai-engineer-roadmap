"""Build the index: load -> chunk -> embed -> save.

Run:  python -m app.ingest                 (uses DOCS_DIR from .env, default data/handbook)
      python -m app.ingest path/to/folder
"""
from __future__ import annotations

import sys
import time
from pathlib import Path

from .chunking import chunk_documents
from .config import Settings, get_settings
from .embedder import Embedder, make_embedder
from .loaders import load_documents
from .store import VectorStore


def build_index(folder: Path, embedder: Embedder, size: int, overlap: int) -> VectorStore:
    docs = load_documents(folder)
    if not docs:
        raise SystemExit(f"No .md, .txt or .pdf files found in {folder}")
    chunks = chunk_documents(docs, size=size, overlap=overlap)
    vectors = embedder.embed([f"{c.heading}\n{c.text}" for c in chunks])
    store = VectorStore(embedder.name)
    store.add(chunks, vectors)
    print(f"Loaded {len(docs)} documents -> {len(chunks)} chunks -> vectors of size {vectors.shape[1]}")
    return store


def main(argv: list[str] | None = None, settings: Settings | None = None) -> None:
    argv = sys.argv[1:] if argv is None else argv
    s = settings or get_settings()
    folder = Path(argv[0]) if argv else s.docs_dir
    start = time.perf_counter()
    store = build_index(folder, make_embedder(s.embedding_backend, s.embedding_model), s.chunk_size, s.chunk_overlap)
    store.save(s.index_dir)
    print(f"Saved index to {s.index_dir} in {time.perf_counter() - start:.1f}s")


if __name__ == "__main__":
    main()
