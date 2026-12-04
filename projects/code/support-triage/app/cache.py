"""A small in-memory cache with a size limit and an expiry time.

Lesson: ../prod/caching.html
The key includes the prompt version and the model, so changing either one
can never serve an old answer. Swap this for Redis when you run more than one copy.
"""
from __future__ import annotations

import hashlib
import threading
import time
from collections import OrderedDict
from typing import Any


def cache_key(prompt_version: str, model: str, clean_text: str) -> str:
    normalised = " ".join(clean_text.lower().split())      # "Hello  World" == "hello world"
    return hashlib.sha256(f"{prompt_version}|{model}|{normalised}".encode("utf-8")).hexdigest()


class TTLCache:
    def __init__(self, max_items: int = 1000, ttl_seconds: float = 3600, clock=time.monotonic):
        self.max_items, self.ttl, self.clock = max_items, ttl_seconds, clock
        self._data: OrderedDict[str, tuple[float, Any]] = OrderedDict()
        self._lock = threading.Lock()                      # FastAPI runs sync endpoints in threads

    def get(self, key: str) -> Any | None:
        with self._lock:
            item = self._data.get(key)
            if item is None:
                return None
            stored_at, value = item
            if self.clock() - stored_at > self.ttl:        # expired
                del self._data[key]
                return None
            self._data.move_to_end(key)                    # mark as recently used
            return value

    def set(self, key: str, value: Any) -> None:
        with self._lock:
            self._data[key] = (self.clock(), value)
            self._data.move_to_end(key)
            while len(self._data) > self.max_items:        # evict the least recently used
                self._data.popitem(last=False)

    def __len__(self) -> int:
        return len(self._data)
