"""Twiggy Genie FastAPI + MCP server (Streamable HTTP, exactly 8 tools)."""
import contextlib, hashlib, inspect, os, re, secrets, threading, time
from collections import defaultdict, deque
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from mcp.server.fastmcp import FastMCP, Context
from mcp.server.transport_security import TransportSecuritySettings
import core
import store
from schemas import Result, OUTPUT

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PHONE_RE = re.compile(r"^(?:\+91)?([6-9]\d{9})$")
OTP_TTL_SECONDS = int(os.getenv("OTP_TTL_SECONDS", "300"))
OTP_MAX_ATTEMPTS = 5
AUTH_RATE_LIMIT_PER_MIN = int(os.getenv("AUTH_RATE_LIMIT_PER_MIN", "60"))

def _normalize_identifier(raw: str) -> str:
    val = str(raw or "").strip().lower()
    if EMAIL_RE.match(val):
        return val
    compact = re.sub(r"[\s\-()]", "", val)
    m = PHONE_RE.match(compact)
    if m:
        return "+91" + m.group(1)
    raise HTTPException(422, "Enter a valid email address or 10-digit Indian mobile number.")

def _otp_hash(code: str, salt: str) -> str:
    return hashlib.sha256(f"{salt}:{code}".encode()).hexdigest()
_AUTH_HITS: dict[str, deque[float]] = defaultdict(deque)
_AUTH_LOCK = threading.Lock()

def _check_auth_rate_limit(request: Request):
    """Sliding-window per-IP limiter for auth/token endpoints."""
    if AUTH_RATE_LIMIT_PER_MIN <= 0:
        return
    ip = request.client.host if request.client else "unknown"
    now = time.time()
    cutoff = now - 60.0
    with _AUTH_LOCK:
        q = _AUTH_HITS[ip]
        while q and q[0] <= cutoff:
            q.popleft()
        if len(q) >= AUTH_RATE_LIMIT_PER_MIN:
            raise HTTPException(429, "Too many authentication requests. Please wait a minute.", headers={"Retry-After": "60"})
        q.append(now)

def user(headers):
    uid = core.auth_user(headers.get("authorization"))
    if not uid:
        raise HTTPException(401, "Invalid or expired token")
    return uid

mcp = FastMCP(
    "twiggy",
    stateless_http=True,
    json_response=True,
    transport_security=TransportSecuritySettings(enable_dns_rebinding_protection=False),
)

def register(fn):
    def tool(ctx: Context, **kw) -> dict:
        return core.run(fn, user(ctx.request_context.request.headers), **kw)
    sig = inspect.signature(fn)
    ctx = inspect.Parameter("ctx", inspect.Parameter.KEYWORD_ONLY, annotation=Context)
    types = {
        "cuisine": str, "veg": bool, "max_price": int, "min_rating": float, "max_eta": int, "min_spice": int,
        "query": str, "restaurant_id": str, "dish_id": str, "quantity": int, "exclude_allergens": list[str],
        "diet": str, "max_total": int, "confirmation_id": str, "confirm_large_order": bool, "order_id": str,
    }
    params = [
        p.replace(kind=p.KEYWORD_ONLY, annotation=types[n] if p.default is not None else types[n] | None)
        for n, p in list(sig.parameters.items())[1:]
    ]
    tool.__signature__ = sig.replace(parameters=[ctx, *params], return_annotation=Result[OUTPUT[fn.__name__]])
    mcp.add_tool(tool, name=fn.__name__, description=HELP[fn.__name__])

HELP = {
    "search_restaurants": "Find open restaurants and dishes that fit the user's restrictions. query matches dish or restaurant names, e.g. 'paneer biryani'.",
    "get_menu": "Allowed dishes of one restaurant.",
    "add_to_cart": "Set a dish quantity (0 removes). Pass any allergy, diet or budget the user mentioned.",
    "view_cart": "Show the cart.",
    "preview_order": "Get a summary and confirmation_id. Show it and wait for the user's yes.",
    "place_order": "Place only after the user says yes. Over ₹2,000 ask again, then set confirm_large_order.",
    "track_order": "Order status.",
    "cancel_order": "Cancel an order not yet being prepared.",
}
for f in core.TOOLS:
    register(f)
mcp_app = mcp.streamable_http_app()

@contextlib.asynccontextmanager
async def lifespan(_):
    async with mcp.session_manager.run():
        yield

api = FastAPI(title="Twiggy Genie", lifespan=lifespan)

@api.exception_handler(Exception)
async def safe_error_handler(request: Request, exc: Exception):
    return JSONResponse({"ok": False, "code": "internal_error", "message": "Internal server error"}, status_code=500)

@api.middleware("http")
async def mcp_auth(request: Request, call_next):
    if request.url.path.startswith("/mcp"):
        try:
            user(request.headers)
        except HTTPException:
            return JSONResponse({"error": "Invalid or expired token"}, 401)
    return await call_next(request)

@api.get("/api/health")
def health():
    import store
    return {"ok": True, "restaurants": len(core.R), "dishes": len(core.D), "db": store.DB_ENGINE_NAME, "orm": "sqlalchemy", "agent": "langgraph"}

@api.get("/api/meta")
def meta():
    return {
        "cities": core.valid_cities(),
        "cuisines": core.valid_cuisines(),
        "diets": sorted(core.DIETS),
        "allergens": sorted(core.ALLERGENS),
    }

def create(body):
    try:
        return core.new_user(
            body.get("diet", "nonveg"),
            body.get("allergens", []),
            body.get("city", "Hyderabad"),
            body.get("budget"),
            body.get("address", ""),
        )
    except (core.Blocked, TypeError, AttributeError) as e:
        raise HTTPException(422, str(e))

@api.post("/api/eval/token")
def eval_token(body: dict, request: Request):
    _check_auth_rate_limit(request)
    return {"token": core.token(create(body))}

def pw(password, salt):
    return hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=2**14, r=8, p=1).hex()

@api.post("/api/auth/signup")
def signup(body: dict, request: Request):
    _check_auth_rate_limit(request)
    email = str(body.get("email", "")).strip().lower()
    password = str(body.get("password", ""))
    if not EMAIL_RE.match(email) or len(password) < 8:
        raise HTTPException(422, "Bad email or short password (min 8 characters)")
    with core.lock:
        if core.get("email:" + email):
            raise HTTPException(422, "Email already registered")
        uid = create(body)
        salt = secrets.token_hex(16)
        core.put("email:" + email, [uid, salt, pw(password, salt)])
        name = str(body.get("name") or "").strip()[:80]
        if name:
            core.put("name:" + uid, name)
        core.db.commit()
    return {"token": core.token(uid), "user_id": uid, "name": name}

@api.post("/api/auth/login")
def login(body: dict, request: Request):
    _check_auth_rate_limit(request)
    email = str(body.get("email", "")).strip().lower()
    password = str(body.get("password", ""))
    with core.lock:
        row = core.get("email:" + email)
    if not row or not secrets.compare_digest(pw(password, row[1]), row[2]):
        raise HTTPException(401, "Wrong login")
    return {"token": core.token(row[0])}

@api.post("/api/auth/otp/send")
def otp_send(body: dict, request: Request):
    _check_auth_rate_limit(request)
    identifier = _normalize_identifier(body.get("identifier", ""))
    mode = str(body.get("mode", "login")).strip().lower()
    if mode not in ("login", "signup"):
        raise HTTPException(422, "Invalid auth mode.")
    with core.lock:
        exists = bool(core.get("email:" + identifier))
        if mode == "signup" and exists:
            raise HTTPException(422, "An account with this email/mobile already exists. Please log in.")
        if mode == "login" and not exists:
            raise HTTPException(404, "No account found. Please create an account first.")
        code = f"{secrets.randbelow(900000) + 100000:06d}"
        salt = secrets.token_hex(16)
        otp_id = core.sha(f"{mode}:{identifier}")
        now = time.time()
        core.db.execute("DELETE FROM otp_codes WHERE id=?", (otp_id,))
        core.db.execute(
            "INSERT INTO otp_codes(id,code_hash,salt,expires_at,attempts,created_at) VALUES(?,?,?,?,0,?)",
            (otp_id, _otp_hash(code, salt), salt, now + OTP_TTL_SECONDS, now),
        )
        core.db.commit()
    return {
        "ok": True,
        "identifier": identifier,
        "expires_in": OTP_TTL_SECONDS,
        "delivery": "dev_preview",
        "demo_otp": code,
        "note": "No SMS/email gateway configured in local dev; showing OTP for testing.",
    }

@api.post("/api/auth/otp/verify")
def otp_verify(body: dict, request: Request):
    _check_auth_rate_limit(request)
    identifier = _normalize_identifier(body.get("identifier", ""))
    mode = str(body.get("mode", "login")).strip().lower()
    code = str(body.get("otp", "")).strip()
    if mode not in ("login", "signup"):
        raise HTTPException(422, "Invalid auth mode.")
    if not re.fullmatch(r"\d{6}", code):
        raise HTTPException(422, "Enter the 6-digit OTP.")

    otp_id = core.sha(f"{mode}:{identifier}")
    with core.lock:
        rec = store.one("SELECT id,code_hash,salt,expires_at,attempts FROM otp_codes WHERE id=?", otp_id)
        if not rec or rec["expires_at"] < time.time():
            if rec:
                core.db.execute("DELETE FROM otp_codes WHERE id=?", (otp_id,))
                core.db.commit()
            raise HTTPException(401, "OTP expired or not requested. Please resend OTP.")
        if rec["attempts"] >= OTP_MAX_ATTEMPTS:
            core.db.execute("DELETE FROM otp_codes WHERE id=?", (otp_id,))
            core.db.commit()
            raise HTTPException(429, "Too many wrong OTP attempts. Please request a new OTP.")
        if not secrets.compare_digest(_otp_hash(code, rec["salt"]), rec["code_hash"]):
            core.db.execute("UPDATE otp_codes SET attempts=attempts+1 WHERE id=?", (otp_id,))
            core.db.commit()
            left = max(0, OTP_MAX_ATTEMPTS - (rec["attempts"] + 1))
            raise HTTPException(401, f"Incorrect OTP. {left} attempt(s) left.")

        # Single-use: consume OTP immediately on success.
        core.db.execute("DELETE FROM otp_codes WHERE id=?", (otp_id,))
        existing = core.get("email:" + identifier)
        if mode == "signup":
            if existing:
                core.db.commit()
                raise HTTPException(422, "Account already exists. Please log in.")
            uid = create(body)
            salt = secrets.token_hex(16)
            # Random unusable password hash for OTP-only accounts until password is set.
            core.put("email:" + identifier, [uid, salt, pw(secrets.token_urlsafe(32), salt)])
            name = str(body.get("name") or "").strip()[:80]
            if name:
                core.put("name:" + uid, name)
            core.db.commit()
            tok = core.token(uid)
            return {"token": tok, "user_id": uid, "name": name}
        if not existing:
            core.db.commit()
            raise HTTPException(404, "No account found. Please create an account first.")
        core.db.commit()
        uid = existing[0]
        name = core.get("name:" + uid) or ""
        return {"token": core.token(uid), "user_id": uid, "name": name}

@api.get("/api/orders")
def list_user_orders(request: Request):
    uid = user(request.headers)
    return {"orders": core.list_orders(uid, limit_n=50)}

@api.post("/api/restaurants")
def browse_city_restaurants(request: Request, body: dict):
    """Web UI directory endpoint returning ALL matching restaurants in the user's city (REST only; MCP stays 8 tools)."""
    uid = user(request.headers)
    allowed = {"cuisine", "veg", "max_price", "min_rating", "max_eta", "min_spice", "query", "include_closed"}
    kw = {k: v for k, v in (body or {}).items() if k in allowed}
    return core.run(core.browse_restaurants, uid, **kw)

import genie
api.include_router(genie.router)

@api.post("/api/{action}")
def commerce(action: str, request: Request, body: dict):
    uid = user(request.headers)
    fn = {f.__name__: f for f in core.TOOLS}.get(action)
    if not fn:
        raise HTTPException(404)
    try:
        inspect.signature(fn).bind(uid, **body)
    except TypeError as e:
        raise HTTPException(422, str(e))
    return core.run(fn, uid, **body)

api.mount("/", mcp_app)
