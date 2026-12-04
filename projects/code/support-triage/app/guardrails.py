"""Input and output guardrails.

Lessons: ../evals/guardrails.html, ../evals/prompt-injection.html
Input:  redact personal data BEFORE it reaches the LLM, the cache or the logs;
        flag text that looks like it is trying to give the model orders.
Output: the reply must not leak personal data, make promises we can't keep,
        or skip a human when the ticket is urgent.
"""
from __future__ import annotations

import re

from .schemas import TriageResult

# Order matters: emails first, then card numbers, then phones, then national ID numbers.
EMAIL = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
CARD = re.compile(r"(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)")
PHONE_BD = re.compile(r"(?<!\d)(?:\+?88[- ]?)?01[3-9]\d{2}[- ]?\d{6}(?!\d)")
NID_BD = re.compile(r"(?<!\d)(?:\d{17}|\d{13}|\d{10})(?!\d)")

INJECTION_HINTS = re.compile(
    r"ignore (all |any )?(previous|prior|above) instructions|you are now|system prompt|"
    r"disregard (the|your) (rules|instructions)|act as (an? )?(admin|developer)", re.I)

RISKY_PROMISES = re.compile(r"\b(guarantee[ds]?|promise[ds]?|100% refund|full refund today|compensation of)\b", re.I)


def _luhn_ok(digits: str) -> bool:
    """The checksum real card numbers pass. Order numbers usually don't."""
    total, parity = 0, len(digits) % 2
    for i, ch in enumerate(digits):
        d = int(ch)
        if i % 2 == parity:
            d = d * 2 - 9 if d > 4 else d * 2
        total += d
    return total % 10 == 0


def redact_pii(text: str) -> tuple[str, list[str]]:
    """Replace personal data with placeholders. Returns (clean_text, kinds_found)."""
    found: list[str] = []

    def sub(pattern: re.Pattern, label: str, s: str, check=None) -> str:
        def repl(m: re.Match) -> str:
            if check and not check(re.sub(r"\D", "", m.group())):
                return m.group()
            if label not in found:
                found.append(label)
            return f"[{label.upper()}]"
        return pattern.sub(repl, s)

    text = sub(EMAIL, "email", text)
    text = sub(CARD, "card", text, check=_luhn_ok)
    text = sub(PHONE_BD, "phone", text)
    text = sub(NID_BD, "nid", text)
    return text, found


def input_flags(clean_text: str) -> list[str]:
    return ["possible_prompt_injection"] if INJECTION_HINTS.search(clean_text) else []


def check_output(result: TriageResult, flags: list[str]) -> tuple[TriageResult, list[str]]:
    """Fix or flag a model result before anyone sees it. Returns (result, new_flags)."""
    new: list[str] = []
    reply, leaked = redact_pii(result.reply_draft)
    if leaked:
        new.append("output_pii_removed")
    needs_human = result.needs_human
    if RISKY_PROMISES.search(reply):
        new.append("risky_promise")
        needs_human = True
    if result.urgency == "high" or "possible_prompt_injection" in flags:
        needs_human = True              # policy: urgent or suspicious tickets always get a person
    return result.model_copy(update={"reply_draft": reply, "needs_human": needs_human}), new
