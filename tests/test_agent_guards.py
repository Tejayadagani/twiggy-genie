"""Regression tests for small-bug edge cases discovered during live testing."""
import json
import core
import genie


def test_query_strips_filler_adjectives_and_veg_keyword():
    uid = core.new_user("nonveg", [], "Mumbai")
    # Filler adjectives ("crispy", "tasty", "hot") must not kill valid matches
    res1 = core.search_restaurants(uid, query="crispy veg dosa")
    res2 = core.search_restaurants(uid, query="veg dishes", max_price=200)
    assert res2["restaurants"], "Expected real veg dishes under ₹200 in Mumbai"
    for r in res2["restaurants"]:
        assert r["city"] == "Mumbai"
        for d in r["dishes"]:
            assert d["veg_type"] == "veg"
    # "sweet" and "healthy" are real dataset words and must still work as queries
    res_sweet = core.search_restaurants(uid, query="sweet")
    assert all("sweet" in (r["name"] + " " + " ".join(d["name"] for d in r["dishes"])).lower() for r in res_sweet["restaurants"])
    assert isinstance(res1["restaurants"], list)


def test_cuisine_singular_plural_match():
    assert core._cuisine_match("dessert", "Desserts") is True
    assert core._cuisine_match("Desserts", "dessert") is True
    assert core._cuisine_match("Biryani", "South Indian") is False
    uid = core.new_user("veg", [], "Bengaluru")
    res = core.search_restaurants(uid, cuisine="dessert", max_price=200)
    assert res["restaurants"], "Singular 'dessert' should match 'Desserts' in Bengaluru"


def test_custom_avoid_list_blocks_matching_dishes():
    uid = core.new_user("nonveg", [], "Mumbai")
    before = core.search_restaurants(uid, query="Pav Bhaji")
    assert any("pav bhaji" in d["name"].lower() for r in before["restaurants"] for d in r["dishes"])
    with core.lock:
        core.put("avoid:" + uid, ["pav bhaji"])
        core.db.commit()
    after = core.search_restaurants(uid, query="Pav Bhaji")
    assert not any("pav bhaji" in d["name"].lower() for r in after["restaurants"] for d in r["dishes"])
    # Other dishes in Mumbai stay allowed
    other = core.search_restaurants(uid, query="Pani Puri")
    assert any("pani puri" in d["name"].lower() for r in other["restaurants"] for d in r["dishes"])


def test_compact_attaches_hints_for_empty_search_and_bad_dish_id():
    empty = json.loads(genie._compact({"ok": True, "data": {"restaurants": []}}))
    assert "hint" in empty
    wrong_city = json.loads(genie._compact({"ok": False, "code": "wrong_city", "message": "not in city"}))
    assert "hint" in wrong_city and "dish_id" in wrong_city["hint"]
    not_found = json.loads(genie._compact({"ok": False, "code": "not_found", "message": "missing"}))
    assert "hint" in not_found


def test_extra_content_stripped_for_groq_kept_for_gemini():
    msgs = [
        {
            "role": "assistant",
            "content": None,
            "tool_calls": [
                {
                    "id": "c1",
                    "type": "function",
                    "function": {"name": "search_restaurants", "arguments": "{}"},
                    "extra_content": {"google": {"thought_signature": "sig123"}},
                }
            ],
        }
    ]
    groq_msgs = genie._msgs_for_route(msgs, "https://api.groq.com/openai/v1/chat/completions")
    gem_msgs = genie._msgs_for_route(msgs, "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions")
    assert "extra_content" not in groq_msgs[0]["tool_calls"][0]
    assert "extra_content" in gem_msgs[0]["tool_calls"][0]

    # Groq -> Gemini mid-turn failover: unsigned Groq tool_calls must be flattened so Gemini doesn't 400
    groq_hist = [
        {"role": "user", "content": "show me paneer"},
        {
            "role": "assistant",
            "content": None,
            "tool_calls": [{"id": "g1", "type": "function", "function": {"name": "search_restaurants", "arguments": '{"query":"paneer"}'}}],
        },
        {"role": "tool", "tool_call_id": "g1", "content": '{"ok":true,"data":{"restaurants":[]}}'},
    ]
    gem_safe = genie._msgs_for_route(groq_hist, "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions")
    assert all("tool_calls" not in m for m in gem_safe)
    assert any("Tool result:" in (m.get("content") or "") for m in gem_safe)


def test_fuzzy_avoid_catches_panner_typo_without_blocking_pani_puri():
    uid = core.new_user("nonveg", [], "Pune")
    with core.lock:
        core.put("avoid:" + uid, ["panner"])
        core.db.commit()

    # Exact screenshot case: Chilli Paneer in Pune MUST be blocked by 'panner'
    chilli_paneer = next(
        d for d in core.D.values()
        if core.R[d["restaurant_id"]]["city"] == "Pune" and d["name"] == "Chilli Paneer"
    )
    assert core.term_matches_dish("panner", "Chilli Paneer") is True
    assert core.term_matches_dish("panir", "Pani Puri") is False
    assert core.term_matches_dish("biriyani", "Egg Biryani") is True
    assert core.term_matches_dish("peenut", "Peanut Chikki") is True
    assert core.term_matches_dish("dossa", "Masala Dosa") is True

    # Calling add_to_cart directly must block Chilli Paneer
    res = core.run(core.add_to_cart, uid, dish_id=chilli_paneer["id"], quantity=1)
    assert res["ok"] is False
    assert res["code"] == "allergen"
    assert "panner" in res["message"].lower()

    # Non-dairy, non-paneer dishes in Pune stay allowed
    assert core.term_matches_dish("panner", "Masala Dosa") is False
    assert core.term_matches_dish("panner", "Pasta") is False


def test_blocked_preview_matches_lists_real_blocked_dishes_without_id():
    uid = core.new_user("nonveg", [], "Pune")
    with core.lock:
        core.put("avoid:" + uid, ["panner"])
        core.db.commit()
    hits = genie._blocked_preview_matches(uid, "panner")
    assert hits, "Should report real paneer dishes in Pune as blocked informational matches"
    for h in hits:
        assert "id" not in h, "Blocked informational matches must NOT expose dish_id"
        assert h["reason"] and "panner" in h["reason"].lower()


