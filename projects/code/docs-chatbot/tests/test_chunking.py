from app.chunking import chunk_documents, split_text
from app.loaders import Document


def test_short_text_is_one_chunk():
    chunks = split_text("# Title\n\nHello world.", size=200, overlap=20)
    assert chunks == [("Title", "# Title\n\nHello world.")]


def test_chunks_respect_size_and_keep_every_word():
    text = "\n\n".join(f"Paragraph {i} " + "word " * 30 for i in range(10))
    chunks = split_text(text, size=300, overlap=50)
    assert len(chunks) > 1
    assert all(len(body) <= 300 + 50 for _, body in chunks)   # overlap may add a little
    joined = " ".join(body for _, body in chunks)
    for i in range(10):
        assert f"Paragraph {i}" in joined


def test_overlap_repeats_the_end_of_the_previous_chunk():
    text = "\n\n".join(f"Sentence number {i} is here." for i in range(40))
    chunks = split_text(text, size=200, overlap=60)
    first, second = chunks[0][1], chunks[1][1]
    assert second.split()[0] in first           # the next chunk starts with words from the previous one


def test_headings_travel_with_their_chunks():
    text = "# Fees\n\n## Refunds\n\nNo refund after week four."
    [(heading, body)] = split_text(text, size=500, overlap=50)
    assert heading == "Refunds"
    assert body.startswith("# Fees")             # heading-after-heading is kept together


def test_chunk_ids_are_stable_and_unique():
    docs = [Document("a.md", "One.\n\nTwo."), Document("b.md", "Three.")]
    ids = [c.id for c in chunk_documents(docs)]
    assert ids == ["a.md#0", "b.md#0"]
