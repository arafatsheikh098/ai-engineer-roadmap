"""Chat with the trip agent in your terminal.

Run:  python -m agent.cli            (add --verbose to see every logged step)
"""
from __future__ import annotations

import argparse
import json
import logging
import os
from pathlib import Path

from .loop import TripAgent


def load_dotenv(path: Path = Path(__file__).resolve().parent.parent / ".env") -> None:
    if path.exists():
        for line in path.read_text(encoding="utf-8").splitlines():
            if "=" in line and not line.lstrip().startswith("#"):
                key, value = line.split("=", 1)
                os.environ.setdefault(key.strip(), value.strip())


def ask_human(name: str, args: dict) -> bool:
    """Human-in-the-loop: show exactly what will happen and wait for a clear yes."""
    print(f"\n⚠️  The agent wants to run {name} with:\n{json.dumps(args, indent=2, ensure_ascii=False)}")
    return input("Allow this? Type 'yes' to confirm: ").strip().lower() == "yes"


def main() -> None:
    parser = argparse.ArgumentParser(description="Trip and expense agent")
    parser.add_argument("--verbose", action="store_true", help="print every step as a JSON log line")
    parser.add_argument("--max-steps", type=int, default=int(os.environ.get("MAX_STEPS", "8")))
    args = parser.parse_args()

    load_dotenv()
    if not os.environ.get("ANTHROPIC_API_KEY"):
        raise SystemExit("Set ANTHROPIC_API_KEY in .env first (see .env.example).")
    logging.basicConfig(level=logging.INFO if args.verbose else logging.WARNING, format="%(message)s")

    agent = TripAgent(model=os.environ.get("CLAUDE_MODEL", "claude-opus-5-5"),
                      max_steps=args.max_steps, confirm=ask_human)
    print("Trip assistant. Type 'new' to start over, 'quit' to exit.")
    print("Try: Plan a 2-day Sylhet trip for 3 friends from Dhaka. Budget ৳6000 each. "
          "What's the weather, and what is the total in USD? Book the cheapest morning bus.\n")
    while True:
        try:
            text = input("you › ").strip()
        except (EOFError, KeyboardInterrupt):
            break
        if text in {"quit", "exit"}:
            break
        if text == "new":
            agent.reset()
            print("(memory cleared)")
            continue
        if text:
            print("agent ›", agent.ask(text))
            print(f"   [tokens so far: in {agent.usage['input_tokens']}, out {agent.usage['output_tokens']}]")


if __name__ == "__main__":
    main()
