"""Shared test fixtures. Everything here runs offline: no API key, no model download."""
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.embedder import HashingEmbedder  # noqa: E402
from app.ingest import build_index  # noqa: E402
from app.llm import ExtractiveGenerator  # noqa: E402
from app.rag import RagPipeline  # noqa: E402


class FakeClaude:
    """Pretends to be an LLM: always cites source [1] and repeats its first line."""
    name = "fake"

    def __init__(self, reply=None):
        self.reply = reply
        self.calls = []

    def generate(self, question, sources):
        self.calls.append((question, sources))
        return self.reply if self.reply is not None else f"{sources[0].text.splitlines()[-1]} [1]"


@pytest.fixture(scope="session")
def store():
    return build_index(ROOT / "data" / "handbook", HashingEmbedder(), size=600, overlap=100)


@pytest.fixture
def pipeline(store):
    return RagPipeline(store, HashingEmbedder(), ExtractiveGenerator(), top_k=4, min_score=0.2)
