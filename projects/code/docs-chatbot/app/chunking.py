"""Step 2 of ingest: cut each document into overlapping chunks.

Lesson: ../rag/chunking.html
We pack whole paragraphs into a chunk until it is about `size` characters,
then start a new chunk that repeats the last `overlap` characters, so a fact
that sits on a boundary still appears whole in at least one chunk.
"""
from __future__ import annotations

import re
from dataclasses import dataclass

from .loaders import Document


@dataclass
class Chunk:
    id: str        # stable id, e.g. "02-fees-and-scholarships.md#3"
    source: str    # file (and page) the chunk came from
    heading: str   # nearest Markdown heading above the chunk, for nicer citations
    text: str


def _tail(text: str, n: int) -> str:
    """Last ~n characters of text, starting at a word boundary."""
    if n <= 0 or len(text) <= n:
        return text if n > 0 else ""
    cut = text[-n:]
    space = cut.find(" ")
    return cut[space + 1:] if space != -1 else cut


def _split_long(paragraph: str, size: int) -> list[str]:
    """A paragraph longer than `size` is split on word boundaries."""
    words, parts, current = paragraph.split(), [], ""
    for word in words:
        if current and len(current) + 1 + len(word) > size:
            parts.append(current)
            current = word
        else:
            current = f"{current} {word}".strip()
    if current:
        parts.append(current)
    return parts


def split_text(text: str, size: int = 600, overlap: int = 100) -> list[tuple[str, str]]:
    """Return a list of (heading, chunk_text) pairs."""
    if overlap >= size:
        raise ValueError("overlap must be smaller than size")
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", text) if p.strip()]
    chunks: list[tuple[str, str]] = []
    heading = ""          # nearest heading seen so far
    current = ""          # text of the chunk being built
    has_body = False      # does `current` hold more than headings / overlap?

    def flush() -> None:
        nonlocal current, has_body
        if has_body:
            chunks.append((heading, current.strip()))
            current = _tail(current, overlap)
            has_body = False

    for para in paragraphs:
        if para.startswith("#"):                    # a Markdown heading starts a new section
            flush()
            if has_body is False and current.startswith("#"):
                current = f"{current}\n\n{para}"    # heading right after heading: keep both
            else:
                current = para                      # no overlap carried across sections
            heading = para.lstrip("#").strip()
            continue
        for piece in _split_long(para, size) if len(para) > size else [para]:
            if has_body and len(current) + 2 + len(piece) > size:
                flush()
            current = f"{current}\n\n{piece}" if current else piece
            has_body = True
    flush()
    return chunks


def chunk_documents(docs: list[Document], size: int = 600, overlap: int = 100) -> list[Chunk]:
    out: list[Chunk] = []
    for doc in docs:
        for i, (heading, text) in enumerate(split_text(doc.text, size, overlap)):
            out.append(Chunk(id=f"{doc.source}#{i}", source=doc.source, heading=heading, text=text))
    return out
