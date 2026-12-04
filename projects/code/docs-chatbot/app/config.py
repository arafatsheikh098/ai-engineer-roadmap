"""Settings, read once from environment variables (see .env.example)."""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def _load_dotenv(path: Path) -> None:
    """Tiny .env reader so we don't need an extra package. Real env vars win."""
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


@dataclass(frozen=True)
class Settings:
    docs_dir: Path
    index_dir: Path
    embedding_backend: str      # "sentence-transformers" or "hashing"
    embedding_model: str
    chunk_size: int             # characters per chunk (roughly 100-150 tokens)
    chunk_overlap: int          # characters repeated between neighbouring chunks
    top_k: int                  # how many chunks to hand the LLM
    min_score: float            # below this best score we say "I don't know"
    claude_model: str
    has_api_key: bool


def get_settings() -> Settings:
    _load_dotenv(ROOT / ".env")
    env = os.environ.get
    return Settings(
        docs_dir=ROOT / env("DOCS_DIR", "data/handbook"),
        index_dir=ROOT / env("INDEX_DIR", "index"),
        embedding_backend=env("EMBEDDING_BACKEND", "sentence-transformers"),
        embedding_model=env("EMBEDDING_MODEL", "sentence-transformers/all-MiniLM-L6-v2"),
        chunk_size=int(env("CHUNK_SIZE", "600")),
        chunk_overlap=int(env("CHUNK_OVERLAP", "100")),
        top_k=int(env("TOP_K", "4")),
        min_score=float(env("MIN_SCORE", "0.30")),
        claude_model=env("CLAUDE_MODEL", "claude-opus-5-5"),
        has_api_key=bool(env("ANTHROPIC_API_KEY")),
    )
