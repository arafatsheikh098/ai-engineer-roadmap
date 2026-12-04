"""Step 1 of ingest: turn files on disk into plain text documents.

Lesson: ../rag/why-rag.html (RAG starts with your own documents)
"""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

SUPPORTED = {".md", ".txt", ".pdf"}


@dataclass
class Document:
    source: str   # what we show in a citation, e.g. "02-fees-and-scholarships.md" or "rules.pdf p.3"
    text: str


def load_pdf(path: Path) -> list[Document]:
    """One Document per PDF page, so citations can point at a page number."""
    from pypdf import PdfReader  # imported here so .md-only users don't need pypdf

    reader = PdfReader(str(path))
    docs = []
    for number, page in enumerate(reader.pages, start=1):
        text = (page.extract_text() or "").strip()
        if text:  # scanned PDFs have no text layer; they would need OCR first
            docs.append(Document(source=f"{path.name} p.{number}", text=text))
    return docs


def load_documents(folder: Path) -> list[Document]:
    """Read every .md, .txt and .pdf file in a folder (and its sub-folders)."""
    docs: list[Document] = []
    for path in sorted(folder.rglob("*")):
        suffix = path.suffix.lower()
        if not path.is_file() or suffix not in SUPPORTED:
            continue
        if suffix == ".pdf":
            docs.extend(load_pdf(path))
        else:
            text = path.read_text(encoding="utf-8").strip()
            if text:
                docs.append(Document(source=path.name, text=text))
    return docs
