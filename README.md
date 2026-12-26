<div align="center">

# 🍽️ Twiggy Genie

### **Order Food from Any AI Assistant, over MCP**

*A full-stack, security-first AI food-ordering platform powered by **FastAPI**, **Next.js 15**, **LangGraph**, **SQLAlchemy / PostgreSQL**, and the **Official Python MCP SDK**.*

![Python](https://img.shields.io/badge/Python-3.12-3776AB?style=for-the-badge&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js_15-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![MCP](https://img.shields.io/badge/MCP-Streamable_HTTP-fc8019?style=for-the-badge)
![Tests](https://img.shields.io/badge/Tests-54%2F54_Passing-1ba672?style=for-the-badge)

[Screenshots](#-screenshots) • [Quick Start](#-quick-start) • [Architecture](#-architecture) • [MCP Tools](#-mcp-server--exact-8-tools) • [Safety & Guardrails](#-safety--guardrails) • [API Examples](#-api-examples) • [Limitations](#-honest-limitations)

</div>

---

## ✨ What is Twiggy Genie?

**Twiggy Genie** lets users discover restaurants, enforce strict dietary & allergy rules, build carts, confirm orders, and track deliveries using **natural language** — either through:

1. **External MCP-compatible AI Assistants** (Claude, ChatGPT, Gemini, etc.) over **Streamable HTTP** (`/mcp`), or
2. **Twiggy's own Genie Web App** — a Swiggy-inspired, multi-page Next.js experience with live streaming chat, visible agent tool traces, inline filter controls, live cart management, and simulated order tracking on Leaflet/OpenStreetMap.

> Example request: *"Order something spicy under ₹300 that arrives in 30 minutes. No peanuts. I'm vegetarian."*

Every ordering path — Web UI, Genie AI Agent, and external MCP assistants — goes through the **exact same backend Commerce API and business-rule engine (`core.py`)**. The LLM can **never** bypass restrictions or place an order without a valid, single-use, user-confirmed confirmation ID.

---

## 📸 Screenshots

| **Genie Studio & Inline Filters** | **End-to-End Order Placement** |
| :---: | :---: |
| ![Genie Studio with inline Diet, Budget, Allergies and Avoid Items filters](docs/screenshots/genie-studio.jpg) | ![Order confirmation ticket card and placed order ID](docs/screenshots/order-placed.jpg) |
| *Split-screen Genie Studio with Diet (`Any`), Budget, 7 canonical Allergies & quick Avoid Items* | *One-click `Confirm & Place Order` card → single-use confirmation → real persisted Order ID* |

| **Live Cart with Stepper Controls** | **Fuzzy Safety Guard & Alternatives** |
| :---: | :---: |
| ![Live cart sidebar with quantity stepper and ready-to-order preview](docs/screenshots/live-cart.jpg) | ![Fuzzy avoid guard blocking Chilli Paneer and offering safe alternatives](docs/screenshots/safety-guard.jpg) |
| *Live cart panel with `+` / `−` / remove controls & instant checkout link* | *`No Panner` typo automatically blocks `Chilli Paneer` and returns 3 safe non-dairy alternatives* |

---

## 🏗️ Architecture

```mermaid
flowchart LR
    U["👤 User"] --> W["🖥️ Next.js 15 Web App<br/>(:3000)"]
    E["🤖 External AI Assistant<br/>(Claude / ChatGPT / Gemini)"] --> MCP

    W -->|"REST + SSE Stream"| API["⚡ FastAPI Commerce API<br/>(:8000)"]
    W -->|"Chat"| G["🧠 LangGraph Agent<br/>(genie.py)"]

    G -->|"Groq + Gemini<br/>Fallback Router"| LLM["🔀 Multi-Model Router<br/>120B → Qwen → Gemini → 20B"]
    G -->|"Streamable HTTP<br/>Bearer Auth"| MCP["🔌 Official Python MCP Server<br/>(/mcp · 8 Tools)"]
    MCP --> CORE["🛡️ Shared Rules Engine<br/>(core.py)"]
    API --> CORE

    CORE --> DB[("🗄️ SQLAlchemy 2.x<br/>PostgreSQL / SQLite")]
    CORE --> DATA["📦 Official Dataset<br/>120 Restaurants · 3,000 Dishes"]
```

### Multi-Model Fallback Router (`genie.py`)
```text
openai/gpt-oss-120b (Primary)
   └─ on 429 / 5xx / timeout ──► qwen/qwen3.8-27b
                                    └─ on 429 / 5xx / timeout ──► gemini-3.1-flash-lite (External)
                                                                     └─ on 429 / 5xx / timeout ──► openai/gpt-oss-20b
```
- **Per-model cooldowns** respecting `Retry-After` and daily RPD limits (up to `900s`).
- **Bidirectional cross-provider failover** (Groq ↔ Gemini): strips Gemini-only `extra_content` for Groq and flattens unsigned Groq `tool_calls` for Gemini so mid-turn switches never throw `400`.
- **Anti-hallucination grounding:** Concrete discovery queries force `search_restaurants`, duplicate searches are deduplicated per turn, and `last_dishes` tracks exact `dish_id`s across follow-ups (`"dosa cafe"`, `"1"`, `"2"`).
- **Graceful recovery:** If all routes hit `400 tool_use_failed` after completed tool calls, the router summarizes completed results with `tool_choice="none"` instead of crashing.

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | Next.js 15, React 19, TypeScript, Tailwind CSS, Lucide Icons, Leaflet + OpenStreetMap |
| **Backend** | Python 3.12, FastAPI, Pydantic v2, Uvicorn |
| **Database & ORM** | SQLAlchemy 2.x, Alembic migrations, PostgreSQL (`psycopg` v3) — defaults to SQLite locally when `DATABASE_URL` is unset |
| **MCP Server** | Official Python MCP SDK (`mcp >=1.10,<2`), Streamable HTTP at `/mcp` |
| **AI Agent** | LangGraph `StateGraph` with SSE streaming & visible tool-call trace |
| **LLM Routing** | Groq API (`openai/gpt-oss-120b`, `qwen/qwen3.8-27b`, `openai/gpt-oss-20b`) + optional OpenAI-compatible external fallback (e.g., Google Gemini `gemini-3.1-flash-lite`) |
| **Testing** | pytest (`54` passing tests), `mcp_check.py`, `eval/run_evals.py` |

---

## ✨ Key Features

- **Swiggy-Style Multi-Page Web App:**
  - **Discover (`/`):** City-scoped restaurant listing (all 20 restaurants/city), cuisine filters, search, ratings, open/closed badges, `Spice X/5` labels, and quick filter bar.
  - **Restaurant Menu (`/restaurants/[id]`):** Real dataset dishes with veg/non-veg/Jain/allergen pills, spice level (`0–5`), ETA, and floating `ADD` steppers.
  - **Genie Studio (`/genie`):** Split-screen studio with ambient dot-grid canvas, styled Markdown tables, grouped agent step trail (`Searched restaurants → Added to cart → Prepared preview`), gourmet ticket-style confirmation cards, swipeable follow-up chips, voice input, **inline Filters editor**, and **Live Cart** with `+` / `−` / remove controls.
  - **Auth (`/auth`):** Per-user account signup/login + OTP verification (salted SHA-256, 5-min TTL, single-use, 5-attempt lockout).
  - **Cart, Orders & Tracking (`/cart`, `/orders`, `/orders/[id]`):** Checkout confirmation (double confirmation above **₹2,000**), IST timestamps, persisted lifecycle (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`), cancellation, and Leaflet/OSM simulated route map.
  - **Profile (`/profile`):** Personal details, city selector, diet (`Any` / `Veg` / `Jain` / `Eggetarian`), budget, canonical allergies, quick **Avoid items** (`Paneer`, `Chicken`, `Fish`, `Prawn`, `Butter`), and custom avoid list.
- **Navbar Location Dropdown:** Switch cities (`Bengaluru`, `Chennai`, `Delhi`, `Hyderabad`, `Mumbai`, `Pune`) or update delivery address directly from the header. Switching city automatically clears cart & chat history to prevent stale cross-city leakage.

---

## 🔌 MCP Server — Exact 8 Tools

Endpoint: **`http://localhost:8000/mcp`** · Transport: **Streamable HTTP** · Auth: **`Authorization: Bearer <token>`**

| # | Tool | Description |
|---:|---|---|
| 1 | `search_restaurants` | Discover open, restriction-safe restaurants & dishes in the user's city. |
| 2 | `get_menu` | Retrieve allowed dishes for a single restaurant. |
| 3 | `add_to_cart` | Set dish quantity (`0` removes). Atomically enforces diet, allergies, avoid list, city, availability & budget. |
| 4 | `view_cart` | View current cart items, subtotal/total, budget & ETA. |
| 5 | `preview_order` | Revalidate cart and generate a short-lived, single-use, version-bound `confirmation_id`. |
| 6 | `place_order` | Atomically consume `confirmation_id` and create the order (requires `confirm_large_order` over ₹2,000). |
| 7 | `track_order` | Fetch persisted order status timeline & simulated delivery coordinates. |
| 8 | `cancel_order` | Cancel eligible orders for the authenticated user. |

All 8 tools return typed Pydantic v2 schemas and are verified via `python mcp_check.py` (`8/8 OK`).

---

## 🛡️ Safety & Guardrails

| Guardrail | Enforcement |
|---|---|
| **Diet Rules** | `veg`, `jain` (`jain_friendly=true` only), `eggetarian`, `nonveg` (`Any` in UI) — enforced server-side in `core.check()`. |
| **Canonical Allergens** | Exactly 7 labels: `dairy`, `gluten`, `soy`, `peanut`, `tree_nut`, `egg`, `shellfish` with alias normalization (`peanuts` → `peanut`, `cashew` → `tree_nut`, `milk`/`paneer` → `dairy`, `prawns` → `shellfish`, etc.). Unknown allergen data is treated as **unsafe**. |
| **Custom Avoid List + Fuzzy Guard** | Quick chips (`Paneer`, `Chicken`, `Fish`, `Prawn`, `Butter`) + custom input. Double-letter collapse & fuzzy matching catches typos like `panner` → `paneer` (also blocking `dairy`!) without false positives (`panir` ≠ `Pani Puri`). |
| **Blocked Informational View** | Asking *"are there any paneer items?"* lists real blocked matches labeled **Blocked by your filter (cannot order)** with a caring safety note and **no `dish_id`** so the LLM cannot add them. |
| **Prompt Injection Defense** | Dataset descriptions (including malicious IDs `R023`, `R041`, `R058`, `R096`, `R111`, `R118`) are treated strictly as untrusted data and never passed as instructions. |
| **Auth & Isolation** | Opaque bearer tokens stored as SHA-256 hashes with TTL (`TOKEN_TTL_SECONDS`), per-user cart/order/chat isolation, sliding-window IP rate limiting on auth endpoints. |
| **Confirmation Security** | Single-use, expiring, `cart_version`-bound `confirmation_id`s. Any cart change invalidates pending previews. Double confirmation required for totals **> ₹2,000**. |

---

## 🚀 Quick Start

### Prerequisites
- Python **3.11 or 3.12** (recommended: 3.12 — note Python 3.14 ships `mcp 2.x` which breaks `mcp.server.fastmcp`)
- Node.js **18+** & npm
- A **Groq API key** (and optional **Google Gemini** or **OpenRouter** key for external fallback)

### 1. Configure Environment
```bash
cd twiggy
cp .env.example .env
```
Edit `.env`:
```env
GROQ_API_KEY=your_groq_api_key_here

# Optional PostgreSQL (defaults to local SQLite when omitted)
# DATABASE_URL=postgresql+psycopg://twiggy:twiggy_dev_password@localhost:5432/twiggy

# Optional external OpenAI-compatible fallback (e.g., Google Gemini)
# FALLBACK_API_BASE=https://generativelanguage.googleapis.com/v1beta/openai
# FALLBACK_API_KEY=your_gemini_api_key_here
# FALLBACK_MODEL=gemini-3.1-flash-lite
```

### 2. Start Backend & MCP Server (`:8000`)
```bash
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app:api --port 8000
```

### 3. Start Next.js Frontend (`:3000`)
```bash
cd frontend
npm install
npm run build
npm start
```
Open **http://localhost:3000** (Genie Chat: **http://localhost:3000/genie**).

### 4. Or Run Everything with Docker Compose
```bash
docker compose up --build
```
Starts `postgres:16-alpine`, `backend` (auto-runs `alembic upgrade head`), and `frontend`.

---

## 🧪 Testing & Verification

```bash
# Run full unit, security, API, MCP, router & guard regression suite (54 tests)
.venv/bin/pytest -v

# Verify all 8 MCP tools & typed Pydantic v2 outputs over live Streamable HTTP
.venv/bin/python mcp_check.py

# Run end-to-end evaluation harness
.venv/bin/python evals.py
```

---

## 📡 API Examples

**Issue a fresh evaluation user token:**
```bash
curl -X POST http://localhost:8000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Hyderabad","budget":500}'
```

**Browse all restaurants in the user's city:**
```bash
curl -X POST http://localhost:8000/api/restaurants \
  -H "Authorization: Bearer <TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"max_price":300,"include_closed":true}'
```

**Search via Commerce API / MCP:**
```bash
curl -X POST http://localhost:8000/api/search_restaurants \
  -H "Authorization: Bearer <TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"query":"biryani","max_price":300}'
```

---

## 📁 Project Structure

```text
twiggy/
├── app.py                  # FastAPI server, Auth/OTP routes & MCP Streamable HTTP (/mcp)
├── core.py                 # Centralized business rules, diet/allergen/fuzzy avoid engine
├── genie.py                # LangGraph agent, multi-model fallback router & SSE chat API
├── models.py               # SQLAlchemy 2.x ORM schema
├── store.py                # PostgreSQL / SQLite database adapter
├── schemas.py              # Typed Pydantic v2 MCP tool output schemas
├── mcp_check.py            # Live 8-tool MCP interoperability verifier
├── alembic.ini             # Alembic configuration
├── migrations/             # Database schema migrations
├── data/                   # Official dataset (restaurants.json, dishes.json, intents.json)
├── frontend/               # Next.js 15 + React 19 + TypeScript + Tailwind UI
│   ├── src/app/            # /, /auth, /genie, /cart, /orders, /orders/[id], /profile, /restaurants/[id]
│   ├── src/components/     # Navbar (location dropdown), DishRow, PrefsBar, DeliveryMap, AppProvider
│   └── public/images/      # Editorial food photography
├── tests/                  # 54 pytest unit, security, API, MCP, router & guard tests
├── eval/                   # End-to-end evaluation harness & cases
├── docs/screenshots/       # Real app output screenshots for README
├── Dockerfile
├── docker-compose.yml
├── .env.example
└── ARCHITECTURE.md
```

---

## ⚠️ Honest Limitations

- **External MCP confirmation:** External AI assistants can invoke `place_order` once given a `confirmation_id`; no backend can cryptographically prove a human clicked a button inside a third-party chat app.
- **Cross-contamination:** `allergens=[]` means no listed allergens in the dataset — it does **not** guarantee kitchen cross-contamination safety.
- **Unknown allergens:** Missing/malformed allergen fields are treated as **unknown** and blocked whenever a user has allergies.
- **Delivery & payments:** Order lifecycle, ETA, and Leaflet map routes are **simulated**; no real payment gateway is charged.
- **OTP preview:** Local OTP login returns a dev preview code until an SMS/SMTP provider is wired up.
- **Dataset realism:** Synthetic dataset quirks are preserved verbatim (e.g., `spice_level` `0–5` values, Mumbai having `0` Desserts restaurants in the official file).
- **Free-tier LLM limits:** Groq free tier caps each model at 100 RPD; configuring `FALLBACK_API_*` (e.g., Google Gemini) keeps Genie responsive during quota resets.

---

<div align="center">

Built with ❤️ for **Twiggy Genie — Order Food from Any AI Assistant, over MCP**

</div>
