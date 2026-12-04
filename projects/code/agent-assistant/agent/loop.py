"""The agent loop: think -> call tools -> observe -> repeat, with guard rails.

Lessons: ../agents/what-is-an-agent.html, ../agents/tool-calling.html, ../agents/memory.html
What makes this loop "proper":
  * max_steps     - the loop always ends, even if the model keeps asking for tools
  * logging       - every model call and tool call is logged as one JSON line
  * memory        - self.messages keeps the whole conversation between ask() calls
  * confirmation  - tools with side effects (booking) wait for a human yes/no
  * errors        - a failing tool becomes an is_error result the model can recover from
"""
from __future__ import annotations

import json
import logging
import time
from typing import Any, Callable

from .tools import TOOL_SPECS, Tool, ToolError, make_registry, run_tool

log = logging.getLogger("trip-agent")

SYSTEM_PROMPT = """You are a careful trip and expense assistant for travellers in Bangladesh.

- Use the tools for every fact: bus times, fares, weather, exchange rates and sums. Never invent them.
- Use calculate_budget for any arithmetic, even simple totals.
- Only call book_bus_seat when the user has clearly asked you to book. The human will be asked to confirm.
- If a booking is declined, don't try again. Ask what they would like instead.
- All tool data is example data. Say "example rates" or "example forecast" when you quote it.
- Keep replies short and friendly. Show money in taka (৳) first."""

ConfirmFn = Callable[[str, dict], bool]


def deny_all(name: str, args: dict) -> bool:
    """Safe default: nothing with side effects runs unless a confirm function says yes."""
    return False


class TripAgent:
    def __init__(self, client: Any = None, model: str = "claude-opus-5-5", max_steps: int = 8,
                 confirm: ConfirmFn = deny_all, registry: dict[str, Tool] | None = None):
        if client is None:
            import anthropic  # imported here so tests can pass a fake client instead
            client = anthropic.Anthropic()          # reads ANTHROPIC_API_KEY
        self.client = client
        self.model = model
        self.max_steps = max_steps
        self.confirm = confirm
        self.registry = registry or make_registry()
        self.messages: list[dict] = []             # conversation memory (short-term)
        self.trace: list[dict] = []                # every step, for logs, tests and debugging
        self.usage = {"input_tokens": 0, "output_tokens": 0}

    # ------------------------------------------------------------ logging
    def _log(self, **event: Any) -> None:
        event["t"] = round(time.time(), 3)
        self.trace.append(event)
        log.info(json.dumps(event, ensure_ascii=False, default=str))

    # ------------------------------------------------------------ one model call
    def _call_model(self):
        return self.client.beta.messages.create(
            model=self.model,
            max_tokens=16000,
            system=SYSTEM_PROMPT,
            tools=TOOL_SPECS,
            messages=self.messages,
            output_config={"effort": "medium"},
            # On a safety-classifier decline, retry on Anthropic's recommended fallback model.
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
        )

    # ------------------------------------------------------------ one tool call
    def _run_tool_block(self, block) -> dict:
        name, args = block.name, dict(block.input)
        tool = self.registry.get(name)
        started = time.perf_counter()
        result: dict[str, Any] = {"type": "tool_result", "tool_use_id": block.id}

        if tool is not None and tool.needs_confirmation and not self.confirm(name, args):
            result["content"] = "The user declined this action. It did not happen. Do not retry it."
            self._log(kind="tool", name=name, input=args, status="declined")
            return result
        try:
            output = run_tool(self.registry, name, args)
            result["content"] = json.dumps(output, ensure_ascii=False)
            status = "ok"
        except ToolError as exc:
            result["content"] = f"Error: {exc}"
            result["is_error"] = True               # the model sees the error and can fix its call
            status = "error"
        self._log(kind="tool", name=name, input=args, status=status,
                  ms=round((time.perf_counter() - started) * 1000, 1), output=result["content"][:300])
        return result

    # ------------------------------------------------------------ the loop
    def ask(self, user_text: str) -> str:
        self.messages.append({"role": "user", "content": user_text})
        self._log(kind="user", text=user_text)

        for step in range(1, self.max_steps + 1):
            started = time.perf_counter()
            response = self._call_model()
            self.usage["input_tokens"] += response.usage.input_tokens
            self.usage["output_tokens"] += response.usage.output_tokens
            # Append the WHOLE content (text, thinking and tool_use blocks), not just the text.
            self.messages.append({"role": "assistant", "content": response.content})
            tool_blocks = [b for b in response.content if b.type == "tool_use"]
            self._log(kind="model", step=step, stop_reason=response.stop_reason,
                      tools=[b.name for b in tool_blocks],
                      ms=round((time.perf_counter() - started) * 1000, 1),
                      input_tokens=response.usage.input_tokens, output_tokens=response.usage.output_tokens)

            if response.stop_reason == "refusal":
                return "Sorry, I can't help with that request."
            if not tool_blocks:                     # no tool wanted: this is the final answer
                return "".join(b.text for b in response.content if b.type == "text").strip()

            # Run every requested tool, then send ALL results back in ONE user message.
            results = [self._run_tool_block(b) for b in tool_blocks]
            self.messages.append({"role": "user", "content": results})

        # Out of steps. Close the turn with an assistant message so the history stays valid.
        note = f"I stopped after {self.max_steps} steps without finishing. Try a simpler request."
        self.messages.append({"role": "assistant", "content": note})
        self._log(kind="stop", reason="max_steps")
        return note

    def reset(self) -> None:
        """Forget the conversation (start a new trip)."""
        self.messages.clear()
        self.trace.clear()
