# Chat with your documents (Project 1)

A small retrieval-augmented generation (RAG) app. Drop `.md`, `.txt` or `.pdf` files in a folder, and ask questions about them in your browser. Every answer cites its sources, and when the documents don't contain the answer, the bot says **"I don't know based on the handbook."** instead of guessing.

The example documents are a short, made-up handbook for "Padma Valley University" in `data/handbook/`.

Guided lesson: `projects/docs-chatbot.html` in the AI Engineer Roadmap.

## How it works

```
INGEST (once)    files ──► load ──► chunk ──► embed ──► save to index/
QUERY (per ask)  question ──► embed ──► top-k search ──► score gate ──► Claude + sources ──► answer [1] [2]
                                                         └─ too weak ──► "I don't know"
```

| File | Job | Lesson |
|------|-----|--------|
| `app/loaders.py` | Read .md, .txt and .pdf (one document per PDF page) | RAG: Why RAG? |
| `app/chunking.py` | Paragraph-aware chunks with overlap | RAG: Chunking |
| `app/embedder.py` | sentence-transformers, or an offline hashing embedder | RAG: Embeddings |
| `app/store.py` | NumPy + JSON vector store with cosine search | RAG: Vector Databases |
| `app/rag.py` | Retrieve, gate weak matches, keep only cited sources | RAG: Retrieval & Grounded Answers |
| `app/llm.py` | Grounded prompt and the Claude call | LLMs: Prompting, Model APIs |
| `app/main.py` | FastAPI: `GET /`, `GET /health`, `POST /ask` | Python: APIs with FastAPI |
| `app/static/index.html` | The one-page front end | |

## Setup

You need Python 3.11 or newer.

```bash
cd docs-chatbot
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env               # then put your key in .env (optional)
```

No API key? The app still runs. It answers by quoting the best matching passage, with its citation.
No time to download the embedding model? Set `EMBEDDING_BACKEND=hashing` and `MIN_SCORE=0.15` in `.env`. That backend only matches shared words, so it's weaker, but it needs nothing extra.

## Run

```bash
python -m app.ingest               # load -> chunk -> embed -> save index/
uvicorn app.main:app --reload      # open http://127.0.0.1:8000
```

Or call the API directly:

```bash
curl -s localhost:8000/ask -H 'Content-Type: application/json' \
     -d '{"question": "Can I get a refund if I drop a course in week 3?"}'
```

Re-run `python -m app.ingest` whenever you change the documents, `CHUNK_SIZE`, `CHUNK_OVERLAP` or the embedder. The app refuses to start with an index built by a different embedder, because vectors from different models can't be compared.

## Test

```bash
pytest -q
```

The tests use the hashing embedder and a fake LLM, so they need no network and no API key.

## Docker

```bash
docker build -t docs-chatbot .
docker run --rm -p 8000:8000 --env-file .env docs-chatbot
```

The image builds the index at build time, so the first request is fast.

## Use your own documents

1. Put your files in a folder, for example `data/mydocs/`.
2. Set `DOCS_DIR=data/mydocs` in `.env`.
3. Edit the first line of `SYSTEM_PROMPT` in `app/llm.py` so it names your documents.
4. Re-run ingest. Scanned PDFs have no text layer, so they need OCR first.

## Limits (be honest about these in your portfolio)

- Brute-force search is fine for thousands of chunks. For millions, use a vector database such as Chroma, Qdrant or pgvector.
- `all-MiniLM-L6-v2` is an English model. For Bangla documents, try a multilingual embedding model and test it on real questions.
- The score threshold (`MIN_SCORE`) is a guess until you measure it. Write 20 questions with known answers (and 5 the handbook can't answer) and tune it.
- There's no login, rate limit or chat history. Add those before putting it on the internet.

## Ideas to extend it

- Hybrid search: add keyword (BM25) scores to the vector scores.
- A reranker on the top 20 before keeping the top 4.
- Stream the answer token by token.
- An eval script that checks answers and citations against a labelled question set (see Project 3).
