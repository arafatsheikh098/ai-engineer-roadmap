"""Every shape that crosses a boundary, as Pydantic models.

Lessons: ../python/classes.html (Pydantic), ../llm/model-apis.html (JSON output)
The LLM must return TriageResult. The API returns TriageOut. Anything else is rejected.
"""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Category = Literal["delivery", "payment", "refund", "account", "product", "other"]
Urgency = Literal["low", "medium", "high"]
CATEGORIES: tuple[str, ...] = Category.__args__
URGENCIES: tuple[str, ...] = Urgency.__args__


class TriageResult(BaseModel):
    """What the model must produce. extra="forbid" rejects any field we didn't ask for."""
    model_config = ConfigDict(extra="forbid")

    category: Category
    urgency: Urgency
    summary: str = Field(min_length=3, max_length=200)
    reply_draft: str = Field(min_length=10, max_length=1200)
    needs_human: bool


# The same contract as JSON Schema, sent to the API as a structured-output format.
# The API guarantees valid JSON in this shape. Pydantic still checks lengths and values.
TRIAGE_JSON_SCHEMA = {
    "type": "object",
    "properties": {
        "category": {"type": "string", "enum": list(CATEGORIES)},
        "urgency": {"type": "string", "enum": list(URGENCIES)},
        "summary": {"type": "string", "description": "One sentence, under 200 characters."},
        "reply_draft": {"type": "string", "description": "A polite reply to the customer, under 150 words."},
        "needs_human": {"type": "boolean"},
    },
    "required": ["category", "urgency", "summary", "reply_draft", "needs_human"],
    "additionalProperties": False,
}


class TicketIn(BaseModel):
    text: str = Field(min_length=5, max_length=4000)
    customer_id: str | None = Field(default=None, max_length=64)


class TriageOut(BaseModel):
    request_id: str
    category: Category
    urgency: Urgency
    summary: str
    reply_draft: str
    needs_human: bool
    flags: list[str]           # e.g. ["pii_redacted:phone", "possible_prompt_injection"]
    cached: bool
    latency_ms: float
    model: str
