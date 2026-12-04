# Support triage: a production AI service (Project 3)

A FastAPI service for a made-up online shop, Haat Online. It reads a customer support ticket and returns:

- a **category** (delivery, payment, refund, account, product, other) and an **urgency** (low, medium, high),
- a one-line **summary** and a polite **reply draft**,
- **needs_human**: whether a person must act,
- **flags**: what the guardrails did, for example `pii_redacted:phone` or `possible_prompt_injection`.

The point of this project isn't the classifier. It's everything around it that makes an AI feature safe to ship.

Guided lesson: `projects/support-triage.html` in the AI Engineer Roadmap.

## What's inside

| Practice | File | Lesson |
|----------|------|--------|
| Structured JSON output, validated by Pydantic | `app/schemas.py`, `app/triage.py` | LLMs: Model APIs; Python: Classes |
| Input guardrails: PII redaction, injection flags | `app/guardrails.py` | Evals: Guardrails, Prompt Injection |
| Output guardrails: no leaked PII, no risky promises, urgent → human | `app/guardrails.py` | Evals: Guardrails |
| A keyword baseline the LLM must beat | `RuleTriager` in `app/triage.py` | ML: Metrics |
| Eval set (26 labelled tickets) and runner | `evals/` | Evals: Test Every Prompt |
| Cache keyed on prompt version + model + redacted text | `app/cache.py` | Production: Caching |
| JSON logs with latency, tokens and cost; `/metrics` | `app/observability.py` | Production: Monitoring, Cost Control |
| Safe fallback when the model fails | `app/service.py` | Production: Monitoring |
| Dockerfile, docker-compose, `/health` | root | Production: Docker, Cloud Deployment |

## Request flow

```
POST /triage ─► Pydantic checks input ─► redact PII ─► cache? ──hit──► answer (free, fast)
                                                          │ miss
                                                          ▼
                                    Claude (JSON schema) ─► Pydantic validates ─► output guardrails ─► cache ─► answer
                                                          │ error
                                                          ▼
                                                 safe fallback, needs_human = true
every request ─► one JSON log line + metrics (latency, tokens, cost, flags)
```

## Setup

```bash
cd support-triage
python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                                   # add ANTHROPIC_API_KEY to use Claude
```

With no key, the service uses the keyword baseline, so everything still runs.

## Run

```bash
uvicorn app.main:app --reload
curl -s localhost:8000/triage -H 'Content-Type: application/json' \
     -d '{"text": "bKash took my money twice for order HO-1234! Call me on 01712345678"}'
curl -s localhost:8000/metrics
```

## Evaluate

```bash
python -m evals.run_evals                      # keyword baseline
python -m evals.run_evals --backend claude     # needs ANTHROPIC_API_KEY (costs a few cents)
```

The baseline currently scores **81% category accuracy, 81% urgency accuracy, 73% both right** on the 26 tickets. Run the Claude backend and compare. Try `CLAUDE_MODEL=claude-haiku-5-5`: if a cheaper model scores the same, use it. The runner exits with code 1 when category accuracy drops below `--threshold` (default 0.75), so you can run it in CI before every deploy.

The eval set is small and written by one person. Before trusting a number, add real (redacted) tickets and have a second person check the labels.

## Test

```bash
pytest -q
```

The tests use a fake Anthropic client, so they need no key and no network.

## Docker

```bash
docker compose up --build
curl localhost:8000/health
```

## Example costs

`app/triage.py` holds an **example** price table (US dollars per million tokens). Check the current prices before you quote costs. Every response is logged with its token counts and cost, so `/metrics` shows the real total.

## Limits

- The cache and metrics live in memory, so each copy of the service has its own. Use Redis and Prometheus (or your cloud's tools) when you run several copies.
- Regex PII redaction misses things: names, addresses, Bangla text. Treat it as a first layer.
- There's no authentication. Put the service behind an API gateway or add API keys before exposing it.
