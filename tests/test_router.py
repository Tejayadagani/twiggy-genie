"""Tests for the multi-model fallback router in genie.py."""
import asyncio, os
import httpx
import pytest

os.environ.setdefault("DB", ":memory:")
import genie

def _ok_resp(model, text="ok"):
    return httpx.Response(
        200,
        json={
            "model": model,
            "choices": [{"message": {"role": "assistant", "content": text}}],
            "usage": {"total_tokens": 42},
        },
        request=httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions"),
    )

def _err_resp(status, body=None, headers=None):
    return httpx.Response(
        status,
        json=body or {"error": {"code": "rate_limit_exceeded"}},
        headers=headers or {},
        request=httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions"),
    )

def _patch_client(monkeypatch, handler):
    class FakeClient:
        is_closed = False
        def __init__(self, *a, **kw): pass
        async def post(self, url, headers=None, json=None):
            return handler(url, headers, json)
    genie._HTTP_CLIENT = None
    monkeypatch.setattr(genie.httpx, "AsyncClient", FakeClient)

def test_router_uses_primary_when_healthy(monkeypatch):
    genie._ROUTE_COOLDOWNS.clear()
    monkeypatch.setenv("GROQ_API_KEY", "test-key")
    seen = []
    def handler(url, headers, body):
        seen.append(body["model"])
        return _ok_resp(body["model"])
    _patch_client(monkeypatch, handler)
    out = asyncio.run(genie.llm([{"role": "user", "content": "hi"}], []))
    assert out["_route_model"] == genie.MODEL
    assert seen == [genie.MODEL]

def test_router_falls_back_on_429_and_cools_down_primary(monkeypatch):
    genie._ROUTE_COOLDOWNS.clear()
    monkeypatch.setenv("GROQ_API_KEY", "test-key")
    calls = []
    def handler(url, headers, body):
        calls.append(body["model"])
        if body["model"] == genie.MODEL:
            return _err_resp(429, headers={"Retry-After": "30"})
        return _ok_resp(body["model"])
    _patch_client(monkeypatch, handler)

    out1 = asyncio.run(genie.llm([{"role": "user", "content": "hi"}], []))
    assert out1["_route_model"] == "qwen/qwen3.8-27b"
    assert calls == [genie.MODEL, "qwen/qwen3.8-27b"]

    # Second call skips cooled-down primary immediately
    calls.clear()
    out2 = asyncio.run(genie.llm([{"role": "user", "content": "hi again"}], []))
    assert out2["_route_model"] == "qwen/qwen3.8-27b"
    assert calls == ["qwen/qwen3.8-27b"]

def test_router_retries_tool_use_failed_then_falls_back(monkeypatch):
    genie._ROUTE_COOLDOWNS.clear()
    monkeypatch.setenv("GROQ_API_KEY", "test-key")
    calls = []
    def handler(url, headers, body):
        calls.append((body["model"], body.get("parallel_tool_calls")))
        if body["model"] == genie.MODEL:
            return _err_resp(400, {"error": {"code": "tool_use_failed", "message": "failed to call a function"}})
        return _ok_resp(body["model"])
    _patch_client(monkeypatch, handler)

    out = asyncio.run(genie.llm([{"role": "user", "content": "order"}], []))
    assert out["_route_model"] == "qwen/qwen3.8-27b"
    assert calls[0] == (genie.MODEL, None)
    assert calls[1] == (genie.MODEL, False)
    assert calls[2][0] == "qwen/qwen3.8-27b"

def test_router_raises_rate_limit_when_all_routes_exhausted(monkeypatch):
    genie._ROUTE_COOLDOWNS.clear()
    monkeypatch.setenv("GROQ_API_KEY", "test-key")
    async def no_sleep(_): pass
    monkeypatch.setattr(genie.asyncio, "sleep", no_sleep)
    _patch_client(monkeypatch, lambda u, h, b: _err_resp(429, headers={"Retry-After": "1"}))
    with pytest.raises(RuntimeError, match="GROQ_RATE_LIMIT"):
        asyncio.run(genie.llm([{"role": "user", "content": "hi"}], []))

def test_router_recovers_with_tool_choice_none_after_tool_results(monkeypatch):
    genie._ROUTE_COOLDOWNS.clear()
    monkeypatch.setenv("GROQ_API_KEY", "test-key")
    calls = []
    def handler(url, headers, body):
        calls.append((body["model"], body.get("tool_choice")))
        if body.get("tool_choice") == "none":
            return _ok_resp(body["model"], "Added Masala Dosa (₹231) to your cart.")
        return _err_resp(400, {"error": {"code": "tool_use_failed", "message": "failed to call a function"}})
    _patch_client(monkeypatch, handler)

    msgs = [
        {"role": "user", "content": "Find me a crispy veg dosa under 250"},
        {"role": "tool", "tool_call_id": "t1", "content": '{"ok":true,"data":{"total":231}}'},
    ]
    out = asyncio.run(genie.llm(msgs, []))
    assert out["choices"][0]["message"]["content"] == "Added Masala Dosa (₹231) to your cart."
    assert any(tc == "none" for _, tc in calls)
