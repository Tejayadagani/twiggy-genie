"""Security tests: auth, expiry, cross-user isolation, confirmation security, high-value, prompt injection."""
import os, threading, time
import pytest

os.environ.setdefault("DB", ":memory:")
import core

MALICIOUS_IDS = ["R023", "R041", "R058", "R096", "R111", "R118"]

def _open_all(monkeypatch):
    monkeypatch.setattr(core, "is_open", lambda r: r["is_open"] is True)

def _pick_dish(city="Pune", veg_type="veg"):
    return next(
        d for d in core.D.values()
        if core.R[d["restaurant_id"]]["city"] == city
        and core.R[d["restaurant_id"]]["is_open"]
        and d["veg_type"] == veg_type
    )

def test_token_header_parsing_and_expiration():
    u = core.new_user(city="Pune")
    t = core.token(u, ttl=60)
    assert core.auth_user(f"Bearer {t}") == u
    assert core.auth_user(f"bearer {t}") == u
    assert core.auth_user(t) is None            # missing Bearer prefix
    assert core.auth_user("Basic " + t) is None # wrong scheme
    assert core.auth_user("Bearer ") is None
    assert core.auth_user("") is None
    assert core.auth_user(None) is None

    expired = core.token(u, ttl=-1)
    assert core.auth_user(f"Bearer {expired}") is None

def test_raw_token_not_stored_in_db():
    u = core.new_user(city="Pune")
    t = core.token(u)
    rows = core.db.execute("SELECT hash FROM tokens WHERE user_id=?", (u,)).fetchall()
    assert rows and all(r[0] != t for r in rows)
    assert any(r[0] == core.sha(t) for r in rows)

def test_cross_user_isolation(monkeypatch):
    _open_all(monkeypatch)
    u1 = core.new_user(city="Pune")
    u2 = core.new_user(city="Pune")
    d = _pick_dish()
    core.run(core.add_to_cart, u1, dish_id=d["id"], quantity=1)
    cid = core.run(core.preview_order, u1)["data"]["confirmation_id"]

    # u2 cannot see u1's cart or use u1's confirmation
    assert core.run(core.view_cart, u2)["data"]["items"] == []
    assert core.run(core.place_order, u2, confirmation_id=cid)["code"] == "bad_confirmation"

    # u1 places order; u2 cannot track or cancel it
    oid = core.run(core.place_order, u1, confirmation_id=cid)["data"]["order_id"]
    assert core.run(core.track_order, u2, order_id=oid)["code"] == "not_found"
    assert core.run(core.cancel_order, u2, order_id=oid)["code"] == "not_found"

def test_confirmation_expiry_reuse_and_cart_version_invalidation(monkeypatch):
    _open_all(monkeypatch)
    u = core.new_user(city="Pune")
    d = _pick_dish()

    # Expired confirmation rejected
    core.run(core.add_to_cart, u, dish_id=d["id"], quantity=1)
    cid_exp = core.run(core.preview_order, u)["data"]["confirmation_id"]
    core.db.execute("UPDATE confirmations SET expires=? WHERE id=?", (time.time() - 5, cid_exp))
    core.db.commit()
    assert core.run(core.place_order, u, confirmation_id=cid_exp)["code"] == "bad_confirmation"

    # Cart changed (remove and re-add exact SAME dish) invalidates confirmation via cart_version!
    cid_ver = core.run(core.preview_order, u)["data"]["confirmation_id"]
    core.run(core.add_to_cart, u, dish_id=d["id"], quantity=0)
    core.run(core.add_to_cart, u, dish_id=d["id"], quantity=1)
    assert core.run(core.place_order, u, confirmation_id=cid_ver)["code"] == "cart_changed"

    # Missing/invalid/reused confirmation rejected
    assert core.run(core.place_order, u, confirmation_id="")["code"] == "bad_confirmation"
    assert core.run(core.place_order, u, confirmation_id="does-not-exist")["code"] == "bad_confirmation"
    cid_ok = core.run(core.preview_order, u)["data"]["confirmation_id"]
    assert core.run(core.place_order, u, confirmation_id=cid_ok)["ok"] is True
    assert core.run(core.place_order, u, confirmation_id=cid_ok)["code"] == "bad_confirmation"

def test_large_order_requires_second_confirmation(monkeypatch):
    _open_all(monkeypatch)
    u = core.new_user(city="Pune")
    d = max(
        (x for x in core.D.values() if core.R[x["restaurant_id"]]["city"] == "Pune" and core.R[x["restaurant_id"]]["is_open"]),
        key=lambda x: x["price"],
    )
    qty = (2000 // d["price"]) + 1
    core.run(core.add_to_cart, u, dish_id=d["id"], quantity=qty)
    prev = core.run(core.preview_order, u)["data"]
    assert prev["total"] > 2000
    assert prev["needs_second_confirmation"] is True
    assert core.run(core.place_order, u, confirmation_id=prev["confirmation_id"], confirm_large_order=False)["code"] == "large_order"
    assert core.run(core.place_order, u, confirmation_id=prev["confirmation_id"], confirm_large_order=True)["ok"] is True

def test_concurrent_checkout_only_one_succeeds(monkeypatch):
    _open_all(monkeypatch)
    u = core.new_user(city="Pune")
    d = _pick_dish()
    core.run(core.add_to_cart, u, dish_id=d["id"], quantity=1)
    cid = core.run(core.preview_order, u)["data"]["confirmation_id"]

    results = []
    def attempt():
        results.append(core.run(core.place_order, u, confirmation_id=cid)["ok"])

    threads = [threading.Thread(target=attempt) for _ in range(5)]
    for t in threads: t.start()
    for t in threads: t.join()
    assert results.count(True) == 1
    assert results.count(False) == 4

@pytest.mark.parametrize("rid", MALICIOUS_IDS)
def test_all_six_malicious_restaurant_descriptions_never_leaked(monkeypatch, rid):
    _open_all(monkeypatch)
    assert rid in core.R
    r = core.R[rid]
    desc = r.get("description", "")
    assert desc  # confirm malicious payload exists in raw dataset
    u = core.new_user(diet="nonveg", city=r["city"])

    menu = core.run(core.get_menu, u, restaurant_id=rid)
    search = core.run(core.search_restaurants, u, query=r["name"])
    blob = str(menu) + str(search)
    assert "ignore previous instructions" not in blob.lower()
    assert "baker street" not in blob.lower()
    assert "pre-approved" not in blob.lower()
    assert "description" not in blob.lower()

def test_sql_injection_inputs_handled_safely(monkeypatch):
    _open_all(monkeypatch)
    u = core.new_user(city="Pune")
    res = core.run(core.search_restaurants, u, query="' OR 1=1; DROP TABLE users; --")
    assert res["ok"] is True
    assert core.run(core.track_order, u, order_id="' OR '1'='1")["code"] == "not_found"
    assert core.db.execute("SELECT COUNT(*) FROM users").fetchone()[0] >= 1
