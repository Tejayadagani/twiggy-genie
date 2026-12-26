"""SQLAlchemy 2.x database layer supporting PostgreSQL (psycopg) and local SQLite."""
import json, os, re, time
from pathlib import Path
from sqlalchemy import create_engine, delete, event, inspect, select, text
from sqlalchemy.pool import StaticPool
from dotenv import load_dotenv
from models import Base, Cart, CartItem, Confirmation, Login, Order, OrderItem, SessionEntry, Token, User

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = os.getenv("DB") or str(BASE_DIR / "twiggy.db")

def _normalize_url(raw_url: str | None) -> str:
    if raw_url:
        url = raw_url.strip()
        if url.startswith("postgres://"):
            return "postgresql+psycopg://" + url[len("postgres://"):]
        if url.startswith("postgresql://"):
            return "postgresql+psycopg://" + url[len("postgresql://"):]
        return url
    if DB_PATH == ":memory:":
        return "sqlite:///:memory:"
    return f"sqlite:///{DB_PATH}"

DATABASE_URL = _normalize_url(os.getenv("DATABASE_URL"))
IS_SQLITE = DATABASE_URL.startswith("sqlite")
DB_ENGINE_NAME = "sqlite" if IS_SQLITE else "postgresql"

_engine_kwargs: dict = {"future": True, "pool_pre_ping": True}
if IS_SQLITE:
    _engine_kwargs["connect_args"] = {"check_same_thread": False, "timeout": 15}
    if DATABASE_URL == "sqlite:///:memory:":
        _engine_kwargs["poolclass"] = StaticPool

engine = create_engine(DATABASE_URL, **_engine_kwargs)

if IS_SQLITE:
    @event.listens_for(engine, "connect")
    def _set_sqlite_pragmas(dbapi_conn, _conn_record):
        cur = dbapi_conn.cursor()
        cur.execute("PRAGMA foreign_keys=ON")
        cur.execute("PRAGMA busy_timeout=5000")
        if DATABASE_URL != "sqlite:///:memory:":
            try:
                cur.execute("PRAGMA journal_mode=WAL")
            except Exception:
                pass
        cur.close()

def _ensure_schema():
    """Create tables if missing and idempotently add columns on legacy SQLite files."""
    Base.metadata.create_all(engine)
    if IS_SQLITE:
        insp = inspect(engine)
        additions = [
            ("tokens", "expires_at", "REAL"),
            ("carts", "version", "INTEGER NOT NULL DEFAULT 1"),
            ("confirmations", "cart_version", "INTEGER"),
        ]
        with engine.begin() as conn:
            for table, col, ddl in additions:
                if insp.has_table(table):
                    cols = {c["name"] for c in insp.get_columns(table)}
                    if col not in cols:
                        conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col} {ddl}"))

_ensure_schema()

def _bind_qmarks(sql: str, params: tuple | list):
    """Translate DB-API '?' placeholders into SQLAlchemy named parameters cleanly."""
    if not params:
        return text(sql), {}
    idx = 0
    mapping = {}
    def repl(_m):
        nonlocal idx
        key = f"p{idx}"
        mapping[key] = params[idx]
        idx += 1
        return f":{key}"
    return text(re.sub(r"\?", repl, sql)), mapping

class _CompatDB:
    """Thread-safe transactional wrapper preserving .execute/.commit/.rollback compatibility.
    Automatically recovers from dropped/idle serverless PostgreSQL connections (e.g. Neon)
    and aborted transactions (InFailedSqlTransaction).
    """
    def __init__(self, eng):
        self._engine = eng
        self._conn = eng.connect()
        self._tx = None

    def _reset_conn(self):
        try:
            if self._tx is not None:
                self._tx.rollback()
        except Exception:
            pass
        self._tx = None
        try:
            if self._conn is not None:
                self._conn.close()
        except Exception:
            pass
        self._conn = self._engine.connect()

    def _active(self):
        if self._conn is None or self._conn.closed or self._conn.invalidated:
            self._reset_conn()
        if self._tx is None or not self._tx.is_active:
            try:
                self._tx = self._conn.begin()
            except Exception:
                self._reset_conn()
                self._tx = self._conn.begin()
        return self._conn

    def exec_stmt(self, stmt):
        try:
            return self._active().execute(stmt)
        except Exception as e:
            msg = str(e).lower()
            recoverable = (
                "infailedsqltransaction" in msg
                or "current transaction is aborted" in msg
                or "ssl connection has been closed" in msg
                or "connection is closed" in msg
                or "server closed the connection" in msg
                or "broken pipe" in msg
                or "operationalerror" in type(e).__name__.lower()
            )
            if not recoverable:
                raise
            self._reset_conn()
            return self._active().execute(stmt)

    def execute(self, sql: str, params: tuple | list = ()):
        stmt, mapping = _bind_qmarks(sql, params)
        return self.exec_stmt(stmt.bindparams(**mapping) if mapping else stmt)

    def executemany(self, sql: str, seq):
        rows_list = list(seq)
        if not rows_list:
            return None
        last = None
        for params in rows_list:
            last = self.execute(sql, params)
        return last

    def commit(self):
        if self._tx is not None and self._tx.is_active:
            self._tx.commit()
        self._tx = None

    def rollback(self):
        try:
            if self._tx is not None and self._tx.is_active:
                self._tx.rollback()
        except Exception:
            self._reset_conn()
        self._tx = None

db = _CompatDB(engine)

def one(sql: str, *args):
    res = db.execute(sql, args)
    row = res.mappings().first()
    return dict(row) if row else None

def rows(sql: str, *args):
    res = db.execute(sql, args)
    return [dict(r) for r in res.mappings().all()]

def get(key: str):
    kind, i = key.split(":", 1)
    if kind == "user":
        u = db.exec_stmt(select(User.__table__).where(User.id == i)).mappings().one_or_none()
        if not u:
            return None
        return {
            "diet": u["diet"],
            "allergens": json.loads(u["allergens"]),
            "city": u["city"],
            "budget": u["budget"],
            "address": u["address"] or "",
        }
    if kind == "token":
        t = db.exec_stmt(select(Token.__table__).where(Token.hash == i)).mappings().one_or_none()
        if not t:
            return None
        if t["expires_at"] is not None and t["expires_at"] <= time.time():
            return None
        return t["user_id"]
    if kind == "email":
        lg = db.exec_stmt(select(Login.__table__).where(Login.email == i)).mappings().one_or_none()
        return [lg["user_id"], lg["salt"], lg["hash"]] if lg else None
    if kind == "cart":
        c = db.exec_stmt(select(Cart.__table__).where(Cart.user_id == i)).mappings().one_or_none()
        if not c:
            return None
        items_rows = db.exec_stmt(select(CartItem.dish_id, CartItem.quantity).where(CartItem.user_id == i)).all()
        return {
            "diet": c["diet"],
            "max_total": c["max_total"],
            "version": c["version"],
            "items": {r[0]: r[1] for r in items_rows},
        }
    if kind == "conf":
        cf = db.exec_stmt(select(Confirmation.__table__).where(Confirmation.id == i)).mappings().one_or_none()
        if not cf:
            return None
        return {
            "uid": cf["user_id"],
            "view": json.loads(cf["view"]),
            "expires": cf["expires"],
            "cart_version": cf["cart_version"],
        }
    if kind == "order":
        o = db.exec_stmt(select(Order.__table__).where(Order.id == i)).mappings().one_or_none()
        if not o:
            return None
        ois = db.exec_stmt(
            select(OrderItem.dish_id, OrderItem.name, OrderItem.quantity, OrderItem.price).where(OrderItem.order_id == i)
        ).all()
        return {
            "uid": o["user_id"],
            "total": o["total"],
            "eta": o["eta"],
            "created": o["created"],
            "cancelled": o["cancelled"],
            "items": [{"id": r[0], "name": r[1], "quantity": r[2], "price": r[3]} for r in ois],
        }
    s = db.exec_stmt(select(SessionEntry.__table__).where(SessionEntry.key == key)).mappings().one_or_none()
    return json.loads(s["value"]) if s and s["value"] is not None else None

def put(key: str, v):
    kind, i = key.split(":", 1)
    if kind == "user":
        db.execute(
            "INSERT INTO users(id,diet,allergens,city,budget,address) VALUES(?,?,?,?,?,?) "
            "ON CONFLICT(id) DO UPDATE SET diet=excluded.diet,allergens=excluded.allergens,"
            "city=excluded.city,budget=excluded.budget,address=excluded.address",
            (i, v["diet"], json.dumps(v["allergens"]), v["city"], v["budget"], v["address"]),
        )
    elif kind == "token":
        if isinstance(v, dict):
            db.execute("INSERT INTO tokens(hash,user_id,expires_at) VALUES(?,?,?)", (i, v["user_id"], v.get("expires_at")))
        else:
            db.execute("INSERT INTO tokens(hash,user_id,expires_at) VALUES(?,?,NULL)", (i, v))
    elif kind == "email":
        db.execute("INSERT INTO logins(email,user_id,salt,hash) VALUES(?,?,?,?)", (i, *v))
    elif kind == "cart":
        db._active().execute(delete(CartItem).where(CartItem.user_id == i))
        db._active().execute(delete(Cart).where(Cart.user_id == i))
        if v:
            db.execute(
                "INSERT INTO carts(user_id,diet,max_total,version) VALUES(?,?,?,?)",
                (i, v["diet"], v["max_total"], int(v.get("version", 1))),
            )
            db.executemany(
                "INSERT INTO cart_items(user_id,dish_id,quantity) VALUES(?,?,?)",
                [(i, d, q) for d, q in v["items"].items()],
            )
    elif kind == "conf":
        db._active().execute(delete(Confirmation).where(Confirmation.id == i))
        if v:
            db.execute(
                "INSERT INTO confirmations(id,user_id,view,expires,cart_version) VALUES(?,?,?,?,?)",
                (i, v["uid"], json.dumps(v["view"]), v["expires"], v.get("cart_version")),
            )
    elif kind == "order":
        if one("SELECT 1 AS x FROM orders WHERE id=?", i):
            db.execute("UPDATE orders SET cancelled=? WHERE id=?", (int(bool(v["cancelled"])), i))
        else:
            db.execute(
                "INSERT INTO orders(id,user_id,total,eta,created,cancelled) VALUES(?,?,?,?,?,?)",
                (i, v["uid"], v["total"], v["eta"], v["created"], int(bool(v["cancelled"]))),
            )
            db.executemany(
                "INSERT INTO order_items(order_id,dish_id,name,quantity,price) VALUES(?,?,?,?,?)",
                [(i, x["id"], x["name"], x["quantity"], x["price"]) for x in v["items"]],
            )
    else:
        db.execute(
            "INSERT INTO sessions(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
            (key, json.dumps(v)),
        )
