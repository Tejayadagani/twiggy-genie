"""All business rules. REST and MCP both call these, so neither can bypass them."""
import difflib, hashlib, json, math, os, re, secrets, threading, time
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
from store import db, get, put, rows

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"

def _load(name):
    return {x["id"]: x for x in json.load(open(DATA_DIR / f"{name}.json", encoding="utf-8"))}

R, D = _load("restaurants"), _load("dishes")
lock = threading.RLock()
sha = lambda s: hashlib.sha256(s.encode()).hexdigest()

TOKEN_TTL_SECONDS = int(os.getenv("TOKEN_TTL_SECONDS", "604800"))
CONFIRMATION_TTL_SECONDS = int(os.getenv("CONFIRMATION_TTL_SECONDS", "300"))
LARGE_ORDER_THRESHOLD = 2000

ALLERGENS = {"dairy", "gluten", "soy", "peanut", "tree_nut", "egg", "shellfish"}
ALIAS = {
    "peanuts": ["peanut"],
    "groundnut": ["peanut"],
    "groundnuts": ["peanut"],
    "nuts": ["peanut", "tree_nut"],
    "cashew": ["tree_nut"],
    "cashews": ["tree_nut"],
    "almond": ["tree_nut"],
    "almonds": ["tree_nut"],
    "walnut": ["tree_nut"],
    "walnuts": ["tree_nut"],
    "pistachio": ["tree_nut"],
    "pistachios": ["tree_nut"],
    "hazelnut": ["tree_nut"],
    "milk": ["dairy"],
    "lactose": ["dairy"],
    "cheese": ["dairy"],
    "butter": ["dairy"],
    "cream": ["dairy"],
    "paneer": ["dairy"],
    "ghee": ["dairy"],
    "curd": ["dairy"],
    "yogurt": ["dairy"],
    "wheat": ["gluten"],
    "flour": ["gluten"],
    "maida": ["gluten"],
    "barley": ["gluten"],
    "soy sauce": ["soy"],
    "soya": ["soy"],
    "soya sauce": ["soy"],
    "soybean": ["soy"],
    "tofu": ["soy"],
    "eggs": ["egg"],
    "prawns": ["shellfish"],
    "prawn": ["shellfish"],
    "shrimp": ["shellfish"],
    "shrimps": ["shellfish"],
    "crab": ["shellfish"],
    "lobster": ["shellfish"],
}
DIETS = {"veg", "jain", "eggetarian", "nonveg"}
DIET_RANK = ["nonveg", "eggetarian", "veg", "jain"]
_HOURS_RE = re.compile(r"^([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]):([0-5]\d)$")

class Blocked(Exception):
    def __init__(self, code, message, alternatives=()):
        super().__init__(message)
        self.code, self.alternatives = code, list(alternatives)

def _is_int(v):
    return isinstance(v, int) and not isinstance(v, bool)

def _is_pos_num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) and v > 0

def _is_nonneg_num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) and v >= 0

def _valid_coords(lat, lng):
    return (
        isinstance(lat, (int, float)) and not isinstance(lat, bool) and math.isfinite(lat) and -90 <= lat <= 90
        and isinstance(lng, (int, float)) and not isinstance(lng, bool) and math.isfinite(lng) and -180 <= lng <= 180
    )

def allergens(words):
    if words is None:
        return []
    if not isinstance(words, (list, tuple, set)):
        raise Blocked("unknown_allergen", "Allergens must be a list of strings.")
    out = set()
    for w in words:
        if not isinstance(w, str):
            raise Blocked("unknown_allergen", f"Invalid allergen value: {w!r}.")
        norm = " ".join(w.strip().lower().split())
        if not norm:
            continue
        found = ALIAS.get(norm, [norm])
        if not set(found) <= ALLERGENS:
            raise Blocked("unknown_allergen", f"I don't recognise the allergen '{w}'.")
        out |= set(found)
    return sorted(out)

def dish_allergens(d):
    """Return (is_known, canonical_set). Missing, null, or malformed values are UNKNOWN."""
    raw = d.get("allergens")
    if not isinstance(raw, list):
        return False, set()
    try:
        return True, set(allergens(raw))
    except Blocked:
        return False, set()

def valid_cities():
    return sorted({r["city"] for r in R.values() if r.get("city")})

def valid_cuisines():
    return sorted({r["cuisine"] for r in R.values() if r.get("cuisine")})

def new_user(diet="nonveg", allergies=(), city="Hyderabad", budget=None, address=""):
    if not isinstance(city, str) or not isinstance(diet, str):
        raise Blocked("bad_profile", "Check diet, city and budget.")
    city = city.strip().title()
    diet = diet.strip().lower()
    if diet not in DIETS or city not in set(valid_cities()):
        raise Blocked("bad_profile", "Check diet, city and budget.")
    if budget is not None and not _is_pos_num(budget):
        raise Blocked("bad_profile", "Budget must be a positive number.")
    uid = secrets.token_hex(8)
    with lock:
        put("user:" + uid, dict(diet=diet, allergens=allergens(allergies), city=city, budget=budget, address=str(address or "")))
        db.commit()
    return uid

def token(uid, ttl=None):
    t = secrets.token_urlsafe(32)
    ttl_val = TOKEN_TTL_SECONDS if ttl is None else ttl
    expires_at = time.time() + ttl_val if ttl_val is not None else None
    with lock:
        put("token:" + sha(t), {"user_id": uid, "expires_at": expires_at})
        db.commit()
    return t

def auth_user(auth_header):
    """Validate case-insensitive Bearer token header and return uid or None."""
    if not auth_header or not isinstance(auth_header, str):
        return None
    parts = auth_header.strip().split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        return None
    raw_token = parts[1].strip()
    if not raw_token or " " in raw_token:
        return None
    with lock:
        return get("token:" + sha(raw_token))

def cart(uid):
    return get("cart:" + uid) or {"items": {}, "diet": None, "max_total": None, "version": 0}

def diet_ok(diet, d):
    if diet is None or diet == "nonveg":
        return True
    if diet == "veg":
        return d.get("veg_type") == "veg"
    if diet == "eggetarian":
        return d.get("veg_type") in ("veg", "egg")
    if diet == "jain":
        return d.get("jain_friendly") is True
    return False

def is_open(r):
    if not r or r.get("is_open") is not True:
        return False
    hours = r.get("open_hours")
    if not isinstance(hours, str) or not _HOURS_RE.match(hours.strip()):
        return False
    now = datetime.now(ZoneInfo("Asia/Kolkata")).strftime("%H:%M")
    a, b = hours.strip().split("-")
    return a <= now < b if a < b else (now >= a or now < b)

def city_centre(city):
    near = [x for x in R.values() if x.get("city") == city and _valid_coords(x.get("lat"), x.get("lng"))]
    if not near:
        return None
    return [sum(x["lat"] for x in near) / len(near), sum(x["lng"] for x in near) / len(near)]

def eta(rid, prep):
    r = R.get(rid)
    if not r or not _valid_coords(r.get("lat"), r.get("lng")) or not _is_nonneg_num(prep):
        return None
    centre = city_centre(r.get("city"))
    if not centre:
        return None
    lat, lng = centre
    km = 111 * math.hypot(r["lat"] - lat, (r["lng"] - lng) * math.cos(math.radians(lat)))
    return round(prep + km / 25 * 60)

def _squash_dups(s: str) -> str:
    return re.sub(r"(.)\1+", r"\1", s.lower().strip())

def _word_hits_fuzzy(tw: str, word: str) -> bool:
    if tw == word:
        return True
    if len(tw) >= 4 and len(word) >= 4 and _squash_dups(tw) == _squash_dups(word):
        return True
    if len(tw) >= 6 and len(word) >= 6 and abs(len(tw) - len(word)) <= 2:
        if difflib.SequenceMatcher(None, tw, word).ratio() >= 0.80:
            return True
    return False

def term_matches_dish(term: str, dish_name: str) -> bool:
    """Match avoided dish/ingredient against a dish name, catching common typos like 'panner' -> 'paneer'."""
    t = str(term or "").strip().lower()
    if not t:
        return False
    low = (dish_name or "").lower()
    if t in low:
        return True
    t_words = [w for w in re.split(r"[^a-z0-9]+", t) if w]
    d_words = [w for w in re.split(r"[^a-z0-9]+", low) if w]
    if not t_words or not d_words:
        return False
    return all(any(_word_hits_fuzzy(tw, dw) for dw in d_words) for tw in t_words)

def _fuzzy_allergen_match(term: str) -> set[str]:
    """If an avoided term is a typo of a known allergen alias (e.g. 'panner' -> 'paneer' -> 'dairy'), return canonical labels."""
    t = str(term or "").strip().lower()
    if not t:
        return set()
    if t in ALLERGENS:
        return {t}
    if t in ALIAS:
        return set(ALIAS[t])
    matched = set()
    for alias, canon in ALIAS.items():
        if " " in t or " " in alias:
            continue
        if _word_hits_fuzzy(t, alias):
            matched.update(canon)
    return matched

def check(uid, d, _u=None, _c=None, _avoid=None):
    """Raise Blocked if this dish is unsafe or unavailable for this user."""
    u = _u if _u is not None else get("user:" + uid)
    c = _c if _c is not None else cart(uid)
    r = R.get(d.get("restaurant_id"))
    if not u or not r:
        raise Blocked("not_found", "Restaurant or user not found.")
    if r["city"] != u["city"]:
        raise Blocked("wrong_city", "That restaurant is not in your city.")
    if not is_open(r):
        raise Blocked("closed", f"{r['name']} is closed.")
    if not (diet_ok(u["diet"], d) and diet_ok(c["diet"], d)):
        raise Blocked("diet", f"{d['name']} does not match your diet.")
    known, norm_a = dish_allergens(d)
    if u["allergens"] and (not known or (norm_a & set(u["allergens"]))):
        msg = (
            f"{d['name']} has unknown allergen information and cannot be guaranteed safe."
            if not known
            else f"{d['name']} is not allowed with your allergies."
        )
        raise Blocked("allergen", msg)
    avoid = _avoid if _avoid is not None else (get("avoid:" + uid) or [])
    if avoid:
        dish_name = d.get("name") or ""
        for term in avoid:
            t = str(term).strip().lower()
            if not t:
                continue
            if term_matches_dish(t, dish_name):
                raise Blocked("allergen", f"{dish_name} is blocked by your avoid list ({t}).")
            implied = _fuzzy_allergen_match(t)
            if implied and (not known or (norm_a & implied)):
                raise Blocked("allergen", f"{dish_name} is blocked by your avoid list ({t}).")

def limit(uid):
    values = [x for x in (get("user:" + uid)["budget"], cart(uid)["max_total"]) if x]
    return min(values) if values else None

def _dish_view(d, r):
    known, norm_a = dish_allergens(d)
    return {
        "id": d["id"],
        "name": d["name"],
        "price": d["price"],
        "veg_type": d["veg_type"],
        "spice_level": d["spice_level"],
        "allergens": sorted(norm_a) if known else ["unknown"],
        "jain_friendly": bool(d.get("jain_friendly")),
        "dish_rating": d.get("rating"),
        "restaurant_id": r["id"],
        "restaurant": r["name"],
        "rating": r["rating"],
        "eta": eta(r["id"], d.get("prep_minutes")),
    }

def _cuisine_match(wanted: str | None, actual: str | None) -> bool:
    if not wanted:
        return True
    w = wanted.strip().lower()
    a = (actual or "").strip().lower()
    return w == a or w + "s" == a or w == a + "s"

def matches(uid, cuisine=None, veg=None, max_price=None, min_rating=0, max_eta=None, min_spice=0, restaurant_id=None, query=None):
    if max_price is not None and not _is_pos_num(max_price):
        raise Blocked("bad_request", "max_price must be a positive number.")
    if max_eta is not None and not _is_pos_num(max_eta):
        raise Blocked("bad_request", "max_eta must be a positive number.")
    if min_rating is not None and (isinstance(min_rating, bool) or not isinstance(min_rating, (int, float)) or not math.isfinite(min_rating)):
        raise Blocked("bad_request", "min_rating must be a number.")
    if min_spice is not None and not _is_int(min_spice):
        raise Blocked("bad_request", "min_spice must be an integer.")
    if veg is not None and not isinstance(veg, bool):
        raise Blocked("bad_request", "veg must be a boolean.")
    u = get("user:" + uid)
    c = cart(uid)
    avoid = get("avoid:" + uid) or []
    cap_values = [x for x in (u["budget"] if u else None, c["max_total"]) if x]
    top = min([x for x in (max_price, min(cap_values) if cap_values else None) if x is not None], default=10**9)
    for d in D.values():
        r = R.get(d.get("restaurant_id"))
        if not r:
            continue
        est = eta(r["id"], d.get("prep_minutes"))
        if (
            d["price"] > top
            or d["spice_level"] < (min_spice or 0)
            or r["rating"] < (min_rating or 0)
            or (restaurant_id and r["id"] != restaurant_id)
            or not _cuisine_match(cuisine, r.get("cuisine"))
            or (veg and d["veg_type"] != "veg")
            or (max_eta is not None and (est is None or est > max_eta))
        ):
            continue
        if query:
            q_lower = query.lower()
            raw_tokens = [w for w in q_lower.replace("-", " ").split() if w]
            # Strip generic filler words that never help match dish/restaurant names
            filler = {
                "dish", "dishes", "food", "foods", "item", "items", "meal", "meals",
                "option", "options", "restaurant", "restaurants", "best", "top",
                "rated", "good", "tasty", "affordable", "cheap", "open", "near", "me",
                "crispy", "delicious", "yummy", "hot", "fresh", "quick", "fast",
                "nice", "budget", "spicy", "mild", "light",
            }
            tokens = [w for w in raw_tokens if w not in filler]
            if "veg" in tokens and "non" not in raw_tokens and "nonveg" not in raw_tokens:
                tokens = [w for w in tokens if w not in ("veg", "vegetarian")]
                if d["veg_type"] != "veg":
                    continue
            if "vegetarian" in tokens and "non" not in raw_tokens:
                tokens = [w for w in tokens if w != "vegetarian"]
                if d["veg_type"] != "veg":
                    continue
            if tokens:
                hay = (d["name"] + " " + r["name"] + " " + (r.get("cuisine") or "")).lower()
                # Allow simple plural tolerance (e.g. "desserts" -> "dessert")
                if not all(w in hay or (len(w) > 4 and w.endswith("s") and w[:-1] in hay) for w in tokens):
                    continue
        try:
            check(uid, d, _u=u, _c=c, _avoid=avoid)
        except Blocked:
            continue
        yield _dish_view(d, r)

def search_restaurants(uid, cuisine=None, veg=None, max_price=None, min_rating=0, max_eta=None, min_spice=0, query=None):
    found = {}
    for d in sorted(matches(uid, cuisine, veg, max_price, min_rating, max_eta, min_spice, query=query), key=lambda d: -d["rating"]):
        r = R[d["restaurant_id"]]
        x = found.setdefault(
            d["restaurant_id"],
            {
                "id": r["id"],
                "name": r["name"],
                "rating": r["rating"],
                "cuisine": r.get("cuisine"),
                "city": r.get("city"),
                "price_band": r.get("price_band"),
                "open_hours": r.get("open_hours"),
                "dishes": [],
            },
        )
        if len(x["dishes"]) < 3:
            x["dishes"].append(d)
    return {"restaurants": list(found.values())[:5]}

def browse_restaurants(uid, cuisine=None, veg=None, max_price=None, min_rating=0, max_eta=None, min_spice=0, query=None, include_closed=True):
    """Return ALL restaurants in the user's city for the web UI (never exposes description)."""
    u = get("user:" + uid)
    if not u:
        raise Blocked("not_found", "User not found.")
    matched_by_rest = {}
    for d in matches(uid, cuisine, veg, max_price, min_rating, max_eta, min_spice, query=query):
        matched_by_rest.setdefault(d["restaurant_id"], []).append(d)

    has_filters = bool(cuisine or veg or max_price or min_rating or max_eta or min_spice or query)
    out = []
    for r in R.values():
        if r.get("city") != u["city"]:
            continue
        if not _cuisine_match(cuisine, r.get("cuisine")):
            continue
        open_now = is_open(r)
        if not open_now and not include_closed:
            continue
        dishes = matched_by_rest.get(r["id"], [])
        if has_filters and open_now and not dishes:
            continue
        if query and not open_now and not all(w in r["name"].lower() for w in query.lower().split()):
            continue
        if has_filters and not open_now and not query and (veg or max_price or min_rating or max_eta or min_spice):
            continue
        out.append({
            "id": r["id"],
            "name": r["name"],
            "rating": r["rating"],
            "cuisine": r.get("cuisine"),
            "city": r.get("city"),
            "price_band": r.get("price_band"),
            "open_hours": r.get("open_hours"),
            "is_open": open_now,
            "dish_count": len(dishes),
            "min_eta": min((d["eta"] for d in dishes if d["eta"] is not None), default=None),
            "start_price": min((d["price"] for d in dishes), default=None),
            "max_spice": max((d["spice_level"] for d in dishes), default=None),
            "has_jain": any(d.get("jain_friendly") for d in dishes),
            "has_veg": any(d.get("veg_type") == "veg" for d in dishes),
            "has_nonveg": any(d.get("veg_type") == "nonveg" for d in dishes),
            "dishes": sorted(dishes, key=lambda d: -(d.get("dish_rating") or 0))[:3],
        })
    out.sort(key=lambda x: (not x["is_open"], -x["rating"], x["name"]))
    return {"restaurants": out}

def get_menu(uid, restaurant_id):
    if not isinstance(restaurant_id, str) or restaurant_id not in R:
        raise Blocked("not_found", "Restaurant not found.")
    if not is_open(R[restaurant_id]):
        raise Blocked("closed", f"{R[restaurant_id]['name']} is closed.")
    return {"dishes": list(matches(uid, restaurant_id=restaurant_id))}

def total(items):
    return sum(D[i]["price"] * q for i, q in items.items())

def add_to_cart(uid, dish_id, quantity=1, exclude_allergens=None, diet=None, max_total=None):
    u, c = get("user:" + uid), cart(uid)
    if diet is not None:
        if not isinstance(diet, str) or diet.strip().lower() not in DIETS:
            raise Blocked("bad_diet", "Unknown diet.")
        diet = diet.strip().lower()
    if max_total is not None and not _is_pos_num(max_total):
        raise Blocked("bad_request", "max_total must be a positive number.")
    if not _is_int(quantity) or not (0 <= quantity <= 50):
        raise Blocked("bad_request", "Quantity must be an integer between 0 and 50.")
    new_allergens = allergens(exclude_allergens)
    if not isinstance(dish_id, str) or dish_id not in D:
        raise Blocked("bad_request", "Unknown dish.")

    d = D[dish_id]
    items = dict(c["items"])
    if quantity == 0:
        if dish_id not in items:
            # Removing a non-present item (including from an empty cart) must not mutate state.
            return view_cart(uid)
        items.pop(dish_id, None)
        if not items:
            # Emptying the cart resets temporary order-level diet/budget; user allergies persist.
            c["diet"] = None
            c["max_total"] = None
        c["items"] = items
        c["version"] = c.get("version", 0) + 1
        put("cart:" + uid, c)
        put("pending:" + uid, None)
        return view_cart(uid)

    # For positive quantities, persist newly mentioned allergies monotonically even if this dish is blocked.
    if new_allergens:
        merged = sorted(set(u["allergens"]) | set(new_allergens))
        if merged != u["allergens"]:
            u["allergens"] = merged
            put("user:" + uid, u)
            put("pending:" + uid, None)
            db.commit()

    next_diet = c["diet"]
    if diet and DIET_RANK.index(diet) > DIET_RANK.index(next_diet or "nonveg"):
        next_diet = diet
    next_max = c["max_total"]
    if max_total is not None:
        next_max = min(max_total, next_max or max_total)

    try:
        # Validate against candidate diet/allergies/budget atomically before mutating cart.
        check(uid, d)
        if not diet_ok(next_diet, d):
            raise Blocked("diet", f"{d['name']} does not match your diet.")
        if any(D[i]["restaurant_id"] != d["restaurant_id"] for i in items):
            raise Blocked("one_restaurant", "Your cart has another restaurant. Remove those items first (quantity 0).")
        items[dish_id] = quantity
        budget_cap = min([x for x in (u["budget"], next_max) if x is not None], default=None)
        if budget_cap is not None and total(items) > budget_cap:
            raise Blocked("budget", f"Total would exceed ₹{budget_cap:g}.")
    except Blocked as e:
        alts = sorted(
            (x for x in matches(uid, max_price=d["price"]) if x["id"] != dish_id),
            key=lambda x: (x["restaurant_id"] != d["restaurant_id"], abs(x["spice_level"] - d["spice_level"])),
        )
        raise Blocked(e.code, str(e), alts[:3])

    c["diet"] = next_diet
    c["max_total"] = next_max
    c["items"] = items
    c["version"] = c.get("version", 0) + 1
    put("cart:" + uid, c)
    put("pending:" + uid, None)
    return view_cart(uid)

def view_cart(uid):
    items = cart(uid)["items"]
    est = eta(D[next(iter(items))]["restaurant_id"], max(D[i]["prep_minutes"] for i in items)) if items else None
    return {
        "items": [{"id": i, "name": D[i]["name"], "quantity": q, "price": D[i]["price"]} for i, q in items.items()],
        "total": total(items),
        "budget": limit(uid),
        "eta": est,
    }

def validated(uid):
    items = cart(uid)["items"]
    if not items:
        raise Blocked("empty", "Your cart is empty.")
    for i in items:
        if i not in D:
            raise Blocked("bad_request", "Cart contains an unknown dish.")
        check(uid, D[i])
    cap = limit(uid)
    if cap is not None and total(items) > cap:
        raise Blocked("budget", f"Cart is over budget (₹{cap:g}).")
    return view_cart(uid)

def preview_order(uid):
    view = validated(uid)
    cid = secrets.token_urlsafe(16)
    c_ver = cart(uid)["version"]
    put("conf:" + cid, {"uid": uid, "view": view, "expires": time.time() + CONFIRMATION_TTL_SECONDS, "cart_version": c_ver})
    return dict(view, confirmation_id=cid, needs_second_confirmation=view["total"] > LARGE_ORDER_THRESHOLD)

def place_order(uid, confirmation_id, confirm_large_order=False):
    if not isinstance(confirmation_id, str) or not confirmation_id:
        raise Blocked("bad_confirmation", "Invalid or expired confirmation. Preview again.")
    if not isinstance(confirm_large_order, bool):
        raise Blocked("bad_request", "confirm_large_order must be a boolean.")
    c = get("conf:" + confirmation_id)
    if not c or c["uid"] != uid or c["expires"] < time.time():
        raise Blocked("bad_confirmation", "Invalid or expired confirmation. Preview again.")
    view = validated(uid)
    if view != c["view"] or (c.get("cart_version") is not None and c["cart_version"] != cart(uid)["version"]):
        raise Blocked("cart_changed", "Cart changed. Preview again.")
    if view["total"] > LARGE_ORDER_THRESHOLD and not confirm_large_order:
        raise Blocked("large_order", f"Over ₹{LARGE_ORDER_THRESHOLD:,}: ask the user to confirm again.")
    oid = secrets.token_hex(6)
    put("order:" + oid, dict(view, uid=uid, created=time.time(), cancelled=False))
    put("past:" + uid, ([[i["name"] + " (" + i["id"] + ")" for i in view["items"]]] + (get("past:" + uid) or []))[:5])
    put("conf:" + confirmation_id, None)
    put("cart:" + uid, None)
    put("pending:" + uid, None)
    return track_order(uid, oid)

def track_order(uid, order_id):
    if not isinstance(order_id, str) or not order_id:
        raise Blocked("not_found", "Order not found.")
    o = get("order:" + order_id)
    if not o or o["uid"] != uid:
        raise Blocked("not_found", "Order not found.")
    steps = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]
    status = "CANCELLED" if o["cancelled"] else steps[min(max(int((time.time() - o["created"]) / 30), 0), 4)]
    return {"order_id": order_id, "status": status, "total": o["total"], "items": o["items"]}

def cancel_order(uid, order_id):
    if track_order(uid, order_id)["status"] not in ("PLACED", "ACCEPTED"):
        raise Blocked("too_late", "This order can't be cancelled now.")
    put("order:" + order_id, dict(get("order:" + order_id), cancelled=True))
    return track_order(uid, order_id)

def list_orders(uid, limit_n=50):
    orders = []
    with lock:
        for row in rows("SELECT id FROM orders WHERE user_id=? ORDER BY created DESC LIMIT ?", uid, int(limit_n)):
            o = track_order(uid, row["id"])
            raw = get("order:" + row["id"])
            o["created"] = raw["created"]
            o["eta"] = raw.get("eta")
            if o["items"] and o["items"][0]["id"] in D:
                r = R.get(D[o["items"][0]["id"]]["restaurant_id"])
            else:
                r = None
            if r and _valid_coords(r.get("lat"), r.get("lng")):
                end = city_centre(r.get("city"))
                o.update(
                    restaurant=r["name"],
                    start=[r["lat"], r["lng"]],
                    end=end,
                    tracking_available=bool(end),
                    simulated=True,
                )
            else:
                o.update(restaurant=r["name"] if r else "Restaurant", start=None, end=None, tracking_available=False, simulated=True)
            orders.append(o)
    return orders

TOOLS = [search_restaurants, get_menu, add_to_cart, view_cart, preview_order, place_order, track_order, cancel_order]

def run(fn, uid, **kw):
    with lock:
        try:
            out = {"ok": True, "data": fn(uid, **kw)}
            db.commit()
        except Blocked as e:
            db.rollback()
            out = {"ok": False, "code": e.code, "message": str(e), "alternatives": e.alternatives}
        return out
