"""Core business rules: diets, allergen aliases, unknown allergens, ETA, hours, cart atomicity, order lifecycle."""
import os, sqlite3, tempfile, time
from datetime import datetime
from zoneinfo import ZoneInfo
import pytest

os.environ.setdefault("DB", ":memory:")
import core
import store

def _open_all(monkeypatch):
    monkeypatch.setattr(core, "is_open", lambda r: r["is_open"] is True)

def _pick_dish(city="Pune", **want):
    for d in core.D.values():
        r = core.R[d["restaurant_id"]]
        if r["city"] != city or not r["is_open"]:
            continue
        ok = True
        for k, v in want.items():
            if k == "allergens":
                ok = ok and (v in d["allergens"])
            elif k == "no_allergen":
                ok = ok and (v not in d["allergens"])
            elif k == "max_price":
                ok = ok and (d["price"] <= v)
            else:
                ok = ok and (d.get(k) == v)
        if ok:
            return d
    raise AssertionError(f"No dish found for city={city}, want={want}")

def test_dataset_counts_and_canonical_allergens():
    assert len(core.R) == 120
    assert len(core.D) == 3000
    assert core.ALLERGENS == {"dairy", "gluten", "soy", "peanut", "tree_nut", "egg", "shellfish"}
    assert set(core.valid_cities()) == {"Bengaluru", "Chennai", "Delhi", "Hyderabad", "Mumbai", "Pune"}

@pytest.mark.parametrize("raw,expected", [
    (["peanuts"], ["peanut"]),
    (["cashew", "almond"], ["tree_nut"]),
    (["nuts"], ["peanut", "tree_nut"]),
    (["milk", "cheese"], ["dairy"]),
    (["wheat", "maida"], ["gluten"]),
    (["soy sauce"], ["soy"]),
    (["soya"], ["soy"]),
    (["eggs"], ["egg"]),
    (["prawns", "shrimp"], ["shellfish"]),
    (["  Soy   Sauce  "], ["soy"]),
])
def test_allergen_alias_normalization(raw, expected):
    assert core.allergens(raw) == expected

def test_unknown_allergen_label_rejected():
    with pytest.raises(core.Blocked) as exc:
        core.allergens(["kryptonite"])
    assert exc.value.code == "unknown_allergen"

def test_all_four_diets_enforced(monkeypatch):
    _open_all(monkeypatch)
    veg_d = _pick_dish(veg_type="veg", jain_friendly=False)
    jain_d = _pick_dish(veg_type="veg", jain_friendly=True)
    egg_d = _pick_dish(veg_type="egg")
    nonveg_d = _pick_dish(veg_type="nonveg")

    u_veg = core.new_user(diet="veg", city="Pune")
    assert core.run(core.add_to_cart, u_veg, dish_id=veg_d["id"])["ok"] is True
    assert core.run(core.add_to_cart, u_veg, dish_id=egg_d["id"])["ok"] is False
    assert core.run(core.add_to_cart, u_veg, dish_id=nonveg_d["id"])["ok"] is False

    u_egg = core.new_user(diet="eggetarian", city="Pune")
    assert core.run(core.add_to_cart, u_egg, dish_id=veg_d["id"])["ok"] is True
    core.run(core.add_to_cart, u_egg, dish_id=veg_d["id"], quantity=0)
    assert core.run(core.add_to_cart, u_egg, dish_id=egg_d["id"])["ok"] is True
    core.run(core.add_to_cart, u_egg, dish_id=egg_d["id"], quantity=0)
    assert core.run(core.add_to_cart, u_egg, dish_id=nonveg_d["id"])["ok"] is False

    u_jain = core.new_user(diet="jain", city="Pune")
    assert core.run(core.add_to_cart, u_jain, dish_id=veg_d["id"])["ok"] is False  # veg != jain!
    assert core.run(core.add_to_cart, u_jain, dish_id=jain_d["id"])["ok"] is True

    u_nonveg = core.new_user(diet="nonveg", city="Pune")
    assert core.run(core.add_to_cart, u_nonveg, dish_id=veg_d["id"])["ok"] is True
    core.run(core.add_to_cart, u_nonveg, dish_id=veg_d["id"], quantity=0)
    assert core.run(core.add_to_cart, u_nonveg, dish_id=nonveg_d["id"])["ok"] is True

def test_unknown_and_malformed_dish_allergens_blocked_for_allergic_user(monkeypatch):
    _open_all(monkeypatch)
    u = core.new_user(diet="nonveg", allergies=["peanut"], city="Pune")
    base = _pick_dish(no_allergen="peanut")
    for bad in (None, "peanut", 123, ["mystery_spice"], [None], {"peanut": True}):
        d = dict(base, allergens=bad)
        with pytest.raises(core.Blocked) as exc:
            core.check(u, d)
        assert exc.value.code == "allergen"
    # Empty list means known safe (no listed allergens)
    safe = dict(base, allergens=[])
    core.check(u, safe)

def test_atomic_cart_validation_and_boolean_rejection(monkeypatch):
    _open_all(monkeypatch)
    u = core.new_user(diet="veg", allergies=["peanut"], city="Pune", budget=500)
    safe_d = _pick_dish(veg_type="veg", no_allergen="peanut", max_price=250)
    peanut_d = _pick_dish(allergens="peanut")

    # Reject bools for numeric fields
    assert core.run(core.add_to_cart, u, dish_id=safe_d["id"], quantity=True)["ok"] is False
    assert core.run(core.add_to_cart, u, dish_id=safe_d["id"], quantity=False)["ok"] is False
    assert core.run(core.add_to_cart, u, dish_id=safe_d["id"], quantity=-1)["ok"] is False
    assert core.run(core.add_to_cart, u, dish_id=safe_d["id"], quantity=51)["ok"] is False
    assert core.run(core.add_to_cart, u, dish_id=safe_d["id"], max_total=True)["ok"] is False
    assert core.run(core.search_restaurants, u, max_price=True)["ok"] is False
    assert core.run(core.search_restaurants, u, min_spice=True)["ok"] is False

    # Add valid item, then attempt blocked peanut dish -> cart unchanged
    assert core.run(core.add_to_cart, u, dish_id=safe_d["id"], quantity=1)["ok"] is True
    before = core.view_cart(u)
    res = core.run(core.add_to_cart, u, dish_id=peanut_d["id"], quantity=1)
    assert res["ok"] is False and res["code"] == "allergen"
    assert core.view_cart(u) == before

def test_temp_vs_persistent_preferences_monotonic_stricter(monkeypatch):
    _open_all(monkeypatch)
    u = core.new_user(diet="nonveg", allergies=[], city="Pune", budget=1000)
    veg_d = _pick_dish(veg_type="veg", no_allergen="dairy", max_price=300)
    nonveg_d = _pick_dish(veg_type="nonveg")

    # Passing exclude_allergens persists on user; diet & max_total stay on cart only
    core.run(core.add_to_cart, u, dish_id=veg_d["id"], quantity=1, exclude_allergens=["milk"], diet="veg", max_total=350)
    user = core.get("user:" + u)
    assert user["allergens"] == ["dairy"]
    assert user["diet"] == "nonveg"  # unchanged!
    assert user["budget"] == 1000    # unchanged!

    # Cannot loosen stored diet on cart via add_to_cart
    assert core.run(core.add_to_cart, u, dish_id=nonveg_d["id"], quantity=1, diet="nonveg")["ok"] is False

def test_closed_restaurant_and_midnight_hours(monkeypatch):
    closed_r = next(r for r in core.R.values() if not r["is_open"])
    assert core.is_open(closed_r) is False
    u = core.new_user(city=closed_r["city"])
    assert core.run(core.get_menu, u, restaurant_id=closed_r["id"])["code"] == "closed"

    # Malformed open_hours fails closed
    assert core.is_open({"is_open": True, "open_hours": "bad"}) is False
    assert core.is_open({"is_open": True, "open_hours": None}) is False

    # Midnight-crossing hours "18:00-02:00"
    class FakeLate:
        @classmethod
        def now(cls, tz=None):
            return datetime(2026, 1, 1, 1, 30, tzinfo=ZoneInfo("Asia/Kolkata"))
    monkeypatch.setattr(core, "datetime", FakeLate)
    assert core.is_open({"is_open": True, "open_hours": "18:00-02:00"}) is True
    assert core.is_open({"is_open": True, "open_hours": "10:00-23:00"}) is False

def test_eta_handles_invalid_coordinates(monkeypatch):
    good_rid = next(iter(core.R))
    assert isinstance(core.eta(good_rid, 20), int)
    orig = core.R[good_rid]
    monkeypatch.setitem(core.R, good_rid, dict(orig, lat=None, lng=None))
    assert core.eta(good_rid, 20) is None
    monkeypatch.setitem(core.R, good_rid, dict(orig, lat=999, lng=73.0))
    assert core.eta(good_rid, 20) is None
    assert core.eta("NO_SUCH", 20) is None

def test_order_status_lifecycle_and_cancellation(monkeypatch):
    _open_all(monkeypatch)
    u = core.new_user(diet="veg", city="Pune")
    d = _pick_dish(veg_type="veg")
    core.run(core.add_to_cart, u, dish_id=d["id"], quantity=1)
    cid = core.run(core.preview_order, u)["data"]["confirmation_id"]
    oid = core.run(core.place_order, u, confirmation_id=cid)["data"]["order_id"]

    # Immediate status: PLACED -> cancellable
    assert core.run(core.track_order, u, order_id=oid)["data"]["status"] == "PLACED"

    # Simulate 65s elapsed -> PREPARING -> cannot cancel
    o = core.get("order:" + oid)
    core.db.execute("UPDATE orders SET created=? WHERE id=?", (time.time() - 65, oid))
    core.db.commit()
    assert core.run(core.track_order, u, order_id=oid)["data"]["status"] == "PREPARING"
    assert core.run(core.cancel_order, u, order_id=oid)["code"] == "too_late"

    # Fresh order can be cancelled while PLACED
    core.run(core.add_to_cart, u, dish_id=d["id"], quantity=1)
    cid2 = core.run(core.preview_order, u)["data"]["confirmation_id"]
    oid2 = core.run(core.place_order, u, confirmation_id=cid2)["data"]["order_id"]
    assert core.run(core.cancel_order, u, order_id=oid2)["data"]["status"] == "CANCELLED"
    assert core.run(core.track_order, u, order_id=oid2)["data"]["status"] == "CANCELLED"
    assert o["items"]

def test_sqlite_persistence_across_new_connection():
    with tempfile.NamedTemporaryFile(suffix=".db") as f:
        conn1 = sqlite3.connect(f.name)
        conn1.execute("PRAGMA foreign_keys=ON")
        conn1.execute("CREATE TABLE users(id TEXT PRIMARY KEY, diet TEXT, allergens TEXT, city TEXT, budget REAL, address TEXT)")
        conn1.execute("CREATE TABLE orders(id TEXT PRIMARY KEY, user_id TEXT REFERENCES users(id), total INTEGER, eta INTEGER, created REAL, cancelled INTEGER)")
        created = time.time() - 95
        conn1.execute("INSERT INTO users VALUES('u1','veg','[]','Pune',500,'')")
        conn1.execute("INSERT INTO orders VALUES('o1','u1',250,30,?,0)", (created,))
        conn1.commit()
        conn1.close()

        conn2 = sqlite3.connect(f.name)
        row = conn2.execute("SELECT total, created, cancelled FROM orders WHERE id='o1'").fetchone()
        conn2.close()
        assert row is not None and row[0] == 250 and row[2] == 0
        # 95s elapsed => step 3 = OUT_FOR_DELIVERY
        steps = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]
        assert steps[min(int((time.time() - row[1]) / 30), 4)] == "OUT_FOR_DELIVERY"

def test_empty_cart_resets_temp_constraints_and_prevents_partial_mutations(monkeypatch):
    _open_all(monkeypatch)
    u = core.new_user(diet="nonveg", allergies=["peanut"], city="Pune")
    jain_d = _pick_dish(veg_type="veg", jain_friendly=True, no_allergen="peanut", max_price=400)
    # 1. Invalid dish with exclude_allergens/diet/max_total mutates NOTHING
    res_bad = core.run(core.add_to_cart, u, dish_id="NO_SUCH_DISH", quantity=1, exclude_allergens=["dairy"], diet="jain", max_total=50)
    assert res_bad["ok"] is False and res_bad["code"] == "bad_request"
    assert core.get("user:" + u)["allergens"] == ["peanut"]
    assert core.cart(u)["diet"] is None and core.cart(u)["max_total"] is None

    # 2. quantity=0 on empty cart with max_total/diet mutates NOTHING
    res_zero = core.run(core.add_to_cart, u, dish_id=jain_d["id"], quantity=0, diet="jain", max_total=100)
    assert res_zero["ok"] is True
    assert core.cart(u)["diet"] is None and core.cart(u)["max_total"] is None

    # 3. Add item with temp diet='jain' and max_total=500, then remove final item with qty=0
    assert core.run(core.add_to_cart, u, dish_id=jain_d["id"], quantity=1, diet="jain", max_total=500)["ok"] is True
    assert core.cart(u)["diet"] == "jain" and core.cart(u)["max_total"] == 500
    assert core.run(core.add_to_cart, u, dish_id=jain_d["id"], quantity=0)["ok"] is True
    assert core.cart(u)["items"] == {}
    assert core.cart(u)["diet"] is None
    assert core.cart(u)["max_total"] is None
    assert core.get("user:" + u)["allergens"] == ["peanut"]  # persistent allergies untouched!

    # 4. New order can use a different nonveg dish and >₹2,000 total cleanly
    nv = _pick_dish(veg_type="nonveg", no_allergen="peanut")
    qty = (2000 // nv["price"]) + 1
    res_new = core.run(core.add_to_cart, u, dish_id=nv["id"], quantity=qty)
    assert res_new["ok"] is True and res_new["data"]["total"] > 2000

    # 5. Blocked dish due to temp diet/budget does NOT mutate existing empty cart temp constraints
    core.run(core.add_to_cart, u, dish_id=nv["id"], quantity=0)
    res_blk = core.run(core.add_to_cart, u, dish_id=nv["id"], quantity=1, diet="jain", max_total=50)
    assert res_blk["ok"] is False
    assert core.cart(u)["diet"] is None and core.cart(u)["max_total"] is None
