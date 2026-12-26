"""REST API and MCP Streamable HTTP integration tests."""
import asyncio, os
import httpx
import pytest
from fastapi.testclient import TestClient

os.environ.setdefault("DB", ":memory:")
import app as app_mod
import core

EXPECTED_MCP_TOOLS = {
    "search_restaurants",
    "get_menu",
    "add_to_cart",
    "view_cart",
    "preview_order",
    "place_order",
    "track_order",
    "cancel_order",
}

@pytest.fixture(scope="module")
def client():
    with TestClient(app_mod.api) as c:
        yield c

def test_exact_eight_mcp_tools_registered():
    tools = asyncio.run(app_mod.mcp.list_tools())
    names = {t.name for t in tools}
    assert names == EXPECTED_MCP_TOOLS
    assert len(tools) == 8
    assert all(t.outputSchema for t in tools)
    assert all(t.description for t in tools)

def test_rest_auth_health_meta_and_orders(client, monkeypatch):
    monkeypatch.setattr(core, "is_open", lambda r: r["is_open"] is True)
    h = client.get("/api/health")
    assert h.status_code == 200 and h.json()["ok"] is True
    assert h.json()["restaurants"] == 120 and h.json()["dishes"] == 3000

    m = client.get("/api/meta")
    assert m.status_code == 200
    assert "Pune" in m.json()["cities"] and "soy" in m.json()["allergens"]

    # Unauthenticated MCP rejected with 401
    assert client.post("/mcp", json={}).status_code == 401
    assert client.post("/mcp", headers={"Authorization": "Bearer invalid"}, json={}).status_code == 401
    assert client.get("/api/orders").status_code == 401

    # Fresh eval token creates isolated user
    tok = client.post("/api/eval/token", json={"diet": "veg", "allergens": ["soy sauce"], "city": "Pune", "budget": 500})
    assert tok.status_code == 200
    head = {"Authorization": "Bearer " + tok.json()["token"]}

    # Profile reflects normalized allergen
    me = client.get("/api/me", headers=head)
    assert me.status_code == 200
    assert me.json()["profile"]["allergens"] == ["soy"]

    # Full REST order lifecycle + validate Pydantic MCP output schemas
    import schemas
    sr = client.post("/api/search_restaurants", headers=head, json={"max_price": 300})
    assert sr.status_code == 200 and sr.json()["ok"] is True
    schemas.Result[schemas.Search].model_validate(sr.json())
    rest = sr.json()["data"]["restaurants"][0]
    dish = rest["dishes"][0]

    menu = client.post("/api/get_menu", headers=head, json={"restaurant_id": rest["id"]})
    schemas.Result[schemas.Menu].model_validate(menu.json())

    added = client.post("/api/add_to_cart", headers=head, json={"dish_id": dish["id"], "quantity": 1})
    schemas.Result[schemas.Cart].model_validate(added.json())
    assert added.json()["ok"] is True

    prev_resp = client.post("/api/preview_order", headers=head, json={}).json()
    schemas.Result[schemas.Preview].model_validate(prev_resp)
    prev = prev_resp["data"]
    placed = client.post("/api/place_order", headers=head, json={"confirmation_id": prev["confirmation_id"]}).json()
    schemas.Result[schemas.Order].model_validate(placed)
    assert placed["ok"] is True
    oid = placed["data"]["order_id"]

    hist = client.get("/api/orders", headers=head).json()["orders"]
    assert any(o["order_id"] == oid for o in hist)

    cancelled = client.post("/api/cancel_order", headers=head, json={"order_id": oid}).json()
    assert cancelled["ok"] is True and cancelled["data"]["status"] == "CANCELLED"

    # Invalid action returns 404; invalid arg returns 422
    assert client.post("/api/nonexistent_tool", headers=head, json={}).status_code == 404
    assert client.post("/api/add_to_cart", headers=head, json={"bad_arg": 1}).status_code == 422

    # Empty chat rejected
    assert client.post("/api/chat", headers=head, json={"text": "   "}).status_code == 422

def test_signup_login_and_profile_update(client, monkeypatch):
    monkeypatch.setattr(core, "is_open", lambda r: r["is_open"] is True)
    # Weak password / bad email rejected
    assert client.post("/api/auth/signup", json={"email": "bad", "password": "123"}).status_code == 422
    body = {"email": "  TestUser@Example.com  ", "password": "securepassword123", "diet": "jain", "city": "Mumbai", "allergens": ["milk"]}
    s = client.post("/api/auth/signup", json=body)
    assert s.status_code == 200
    # Duplicate rejected
    assert client.post("/api/auth/signup", json=body).status_code == 422
    # Wrong password rejected
    assert client.post("/api/auth/login", json={"email": "testuser@example.com", "password": "wrongpassword"}).status_code == 401
    # Correct login succeeds (case-insensitive trimmed email)
    l = client.post("/api/auth/login", json={"email": "TESTUSER@example.com", "password": "securepassword123"})
    assert l.status_code == 200
    head = {"Authorization": "Bearer " + l.json()["token"]}
    # Bad profile budget rejected (bool / negative / NaN-like)
    assert client.post("/api/profile", headers=head, json={"budget": -10}).status_code == 422
    assert client.post("/api/profile", headers=head, json={"budget": True}).status_code == 422
    # Valid profile update succeeds
    p = client.post("/api/profile", headers=head, json={"diet": "veg", "allergens": ["nuts"], "budget": 600, "address": "MG Road"})
    assert p.status_code == 200
    assert p.json()["allergens"] == ["peanut", "tree_nut"]
    assert p.json()["address"] == "MG Road"

def test_auth_rate_limiter_enforced(client, monkeypatch):
    app_mod._AUTH_HITS.clear()
    monkeypatch.setattr(app_mod, "AUTH_RATE_LIMIT_PER_MIN", 3)
    for _ in range(3):
        r = client.post("/api/auth/login", json={"email": "nobody@example.com", "password": "wrongpassword"})
        assert r.status_code == 401
    blocked = client.post("/api/auth/login", json={"email": "nobody@example.com", "password": "wrongpassword"})
    assert blocked.status_code == 429
    assert blocked.headers.get("retry-after") == "60"
    app_mod._AUTH_HITS.clear()

def test_otp_signup_login_isolation_and_security(client, monkeypatch):
    app_mod._AUTH_HITS.clear()
    monkeypatch.setattr(core, "is_open", lambda r: r["is_open"] is True)

    # 1. Invalid identifier rejected
    assert client.post("/api/auth/otp/send", json={"identifier": "123", "mode": "signup"}).status_code == 422

    # 2. Login OTP for non-existent phone rejected (404)
    assert client.post("/api/auth/otp/send", json={"identifier": "9876543210", "mode": "login"}).status_code == 404

    # 3. Signup OTP for user A (mobile number)
    s1 = client.post("/api/auth/otp/send", json={"identifier": "9876543210", "mode": "signup"})
    assert s1.status_code == 200 and s1.json()["delivery"] == "dev_preview"
    otp_a = s1.json()["demo_otp"]

    # Wrong OTP fails
    assert client.post("/api/auth/otp/verify", json={"identifier": "9876543210", "mode": "signup", "otp": "000000"}).status_code == 401

    # Valid OTP creates isolated account A
    v1 = client.post("/api/auth/otp/verify", json={"identifier": "+919876543210", "mode": "signup", "otp": otp_a, "name": "Ravi", "city": "Pune"})
    assert v1.status_code == 200 and v1.json()["name"] == "Ravi"
    tok_a = v1.json()["token"]
    h_a = {"Authorization": "Bearer " + tok_a}

    # Reused OTP rejected (single-use)
    assert client.post("/api/auth/otp/verify", json={"identifier": "+919876543210", "mode": "signup", "otp": otp_a}).status_code == 401

    # Duplicate signup rejected
    assert client.post("/api/auth/otp/send", json={"identifier": "9876543210", "mode": "signup"}).status_code == 422

    # 4. Signup OTP for user B (email)
    s2 = client.post("/api/auth/otp/send", json={"identifier": "priya@example.com", "mode": "signup"})
    assert s2.status_code == 200
    v2 = client.post("/api/auth/otp/verify", json={"identifier": "priya@example.com", "mode": "signup", "otp": s2.json()["demo_otp"], "name": "Priya", "city": "Pune"})
    assert v2.status_code == 200
    h_b = {"Authorization": "Bearer " + v2.json()["token"]}
    assert v1.json()["user_id"] != v2.json()["user_id"]

    # User A adds an item and places an order; User B cannot see A's cart or order!
    dish = client.post("/api/search_restaurants", headers=h_a, json={"max_price": 300}).json()["data"]["restaurants"][0]["dishes"][0]
    client.post("/api/add_to_cart", headers=h_a, json={"dish_id": dish["id"], "quantity": 1})
    assert client.post("/api/view_cart", headers=h_b, json={}).json()["data"]["items"] == []
    cid = client.post("/api/preview_order", headers=h_a, json={}).json()["data"]["confirmation_id"]
    oid = client.post("/api/place_order", headers=h_a, json={"confirmation_id": cid}).json()["data"]["order_id"]
    assert client.get("/api/orders", headers=h_b).json()["orders"] == []
    assert client.post("/api/track_order", headers=h_b, json={"order_id": oid}).json()["code"] == "not_found"

    # 5. User A logs in again via OTP -> sees their OWN order, NOT B's!
    l1 = client.post("/api/auth/otp/send", json={"identifier": "9876543210", "mode": "login"})
    assert l1.status_code == 200
    lv1 = client.post("/api/auth/otp/verify", json={"identifier": "9876543210", "mode": "login", "otp": l1.json()["demo_otp"]})
    assert lv1.status_code == 200 and lv1.json()["user_id"] == v1.json()["user_id"]
    assert any(o["order_id"] == oid for o in client.get("/api/orders", headers={"Authorization": "Bearer " + lv1.json()["token"]}).json()["orders"])

    # 6. Max 5 wrong OTP attempts locks and deletes code
    s_lock = client.post("/api/auth/otp/send", json={"identifier": "9876543210", "mode": "login"})
    real_otp = s_lock.json()["demo_otp"]
    wrong = "111111" if real_otp != "111111" else "222222"
    for _ in range(5):
        assert client.post("/api/auth/otp/verify", json={"identifier": "9876543210", "mode": "login", "otp": wrong}).status_code == 401
    assert client.post("/api/auth/otp/verify", json={"identifier": "9876543210", "mode": "login", "otp": real_otp}).status_code == 429
    assert client.post("/api/auth/otp/verify", json={"identifier": "9876543210", "mode": "login", "otp": real_otp}).status_code == 401
