"""A fake Anthropic client that returns a scripted JSON reply, so ClaudeTriager runs offline."""
import json
from types import SimpleNamespace as NS


class FakeAnthropic:
    def __init__(self, payload, stop_reason="end_turn", model="claude-haiku-5-5"):
        self.payload, self.stop_reason, self.model = payload, stop_reason, model
        self.calls = []
        self.beta = NS(messages=NS(create=self._create))

    def _create(self, **kwargs):
        self.calls.append(kwargs)
        text = self.payload if isinstance(self.payload, str) else json.dumps(self.payload)
        return NS(content=[NS(type="thinking", thinking=""), NS(type="text", text=text)],
                  stop_reason=self.stop_reason, model=self.model,
                  usage=NS(input_tokens=1000, output_tokens=200))


GOOD = {"category": "payment", "urgency": "high", "summary": "Double bKash charge.",
        "reply_draft": "Sorry about the double charge. Our payments team will check it today.",
        "needs_human": True}
