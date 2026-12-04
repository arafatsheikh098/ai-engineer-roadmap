from app.cache import TTLCache, cache_key


def test_key_ignores_case_and_spacing_but_not_model_or_prompt():
    assert cache_key("v1", "m", "Hello   World") == cache_key("v1", "m", "hello world")
    assert cache_key("v1", "m", "hi") != cache_key("v2", "m", "hi")
    assert cache_key("v1", "m", "hi") != cache_key("v1", "other", "hi")


def test_expiry_and_lru_eviction():
    now = [0.0]
    cache = TTLCache(max_items=2, ttl_seconds=10, clock=lambda: now[0])
    cache.set("a", 1); cache.set("b", 2)
    assert cache.get("a") == 1                          # "a" is now the most recently used
    cache.set("c", 3)                                   # evicts "b"
    assert cache.get("b") is None and cache.get("c") == 3
    now[0] = 11
    assert cache.get("a") is None                       # expired
