import numpy as np

from app.chunking import Chunk
from app.embedder import HashingEmbedder
from app.store import VectorStore


def test_hashing_embedder_is_unit_length_and_deterministic():
    e = HashingEmbedder()
    a, b = e.embed(["library late fine", "library late fine"])
    assert np.isclose(np.linalg.norm(a), 1.0)
    assert np.allclose(a, b)


def test_search_ranks_the_matching_chunk_first(tmp_path):
    e = HashingEmbedder()
    chunks = [Chunk("x#0", "x.md", "", "hostel rent per month"),
              Chunk("y#0", "y.md", "", "library late fine per book")]
    store = VectorStore(e.name)
    store.add(chunks, e.embed([c.text for c in chunks]))
    top, score = store.search(e.embed(["what is the library fine"])[0], k=1)[0]
    assert top.id == "y#0" and score > 0.3

    store.save(tmp_path)                                   # survives a save + load
    again = VectorStore.load(tmp_path)
    assert len(again) == 2 and again.embedder_name == e.name
    assert np.allclose(again.vectors, store.vectors)
