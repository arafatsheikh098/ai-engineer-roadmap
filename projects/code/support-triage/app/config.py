"""Settings from environment variables (see .env.example)."""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def _load_dotenv(path: Path) -> None:
    """Tiny .env reader. Real environment variables always win."""
    if path.exists():
        for line in path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, value = line.split("=", 1)
                os.environ.setdefault(key.strip(), value.strip())


@dataclass(frozen=True)
class Settings:
    backend: str            # "claude", "rules" or "auto" (claude when a key is set)
    claude_model: str
    cache_ttl_seconds: float
    cache_max_items: int
    has_api_key: bool


def get_settings() -> Settings:
    _load_dotenv(ROOT / ".env")
    env = os.environ.get
    return Settings(
        backend=env("TRIAGE_BACKEND", "auto"),
        claude_model=env("CLAUDE_MODEL", "claude-opus-5-5"),
        cache_ttl_seconds=float(env("CACHE_TTL_SECONDS", "3600")),
        cache_max_items=int(env("CACHE_MAX_ITEMS", "1000")),
        has_api_key=bool(env("ANTHROPIC_API_KEY")),
    )


def make_triager(s: Settings):
    from .triage import ClaudeTriager, RuleTriager

    use_claude = s.backend == "claude" or (s.backend == "auto" and s.has_api_key)
    return ClaudeTriager(s.claude_model) if use_claude else RuleTriager()
