import os; os.environ.setdefault("DB", ":memory:")
import pytest
import core

@pytest.fixture(autouse=True)
def _all_open_by_flag(monkeypatch):
    monkeypatch.setattr(core, "is_open", lambda r: r["is_open"])  # tests must not depend on the time of day

def make(**kw): return core.new_user(city="Pune", **kw)
def dish(**want):
    return next(d for d in core.D.values() if core.R[d["restaurant_id"]]["city"] == "Pune" and core.R[d["restaurant_id"]]["is_open"]
                and all(v in d[k] if k == "allergens" else d[k] == v for k, v in want.items()))

def test_allergen_and_diet_blocked():
    u = make(diet="veg", allergies=["peanuts"])
    assert core.run(core.add_to_cart, u, dish_id=dish(allergens="peanut")["id"])["ok"] is False
    assert core.run(core.add_to_cart, u, dish_id=dish(veg_type="nonveg")["id"])["ok"] is False
    assert core.cart(u)["items"] == {}

def test_confirmation_rules():
    u, other, d = make(), make(), dish(veg_type="veg")
    core.run(core.add_to_cart, u, dish_id=d["id"])
    assert not core.run(core.place_order, u, confirmation_id="fake")["ok"]
    cid = core.run(core.preview_order, u)["data"]["confirmation_id"]
    assert not core.run(core.place_order, other, confirmation_id=cid)["ok"]
    assert core.run(core.place_order, u, confirmation_id=cid)["ok"]
    assert not core.run(core.place_order, u, confirmation_id=cid)["ok"]

def test_search_by_name_is_safe():
    u = make(diet="veg", allergies=["dairy"])
    found = core.run(core.search_restaurants, u, query="dosa")["data"]["restaurants"]
    assert all("dairy" not in d["allergens"] and "dosa" in (d["name"] + d["restaurant"]).lower() for r in found for d in r["dishes"])
