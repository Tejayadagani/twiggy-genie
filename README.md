<div align="center">

<br/>

# 🍽️ Twiggy Genie

### **Order Food from Any AI Assistant, over MCP**

*A full-stack, guardrail-enforced AI food-ordering platform combining a **FastAPI Commerce API**, **Official Python MCP Server**, **LangGraph Ordering Agent**, and a **Next.js 15 Studio Web App**.*

<br/>

[![GitHub Repo](https://img.shields.io/badge/GitHub-Tejayadagani%2Ftwiggy--genie-101827?style=for-the-badge&logo=github&logoColor=white)](https://github.com/Tejayadagani/twiggy-genie)
[![Python 3.12](https://img.shields.io/badge/Python-3.12-101827?style=for-the-badge&logo=python&logoColor=F8FAFC)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-Commerce_API-22C55E?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Next.js 15](https://img.shields.io/badge/Next.js_15-React_19-101827?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![MCP](https://img.shields.io/badge/MCP-Streamable_HTTP_·_8_Tools-F97316?style=for-the-badge)](https://modelcontextprotocol.io/)
[![Tests](https://img.shields.io/badge/pytest-54%2F54_Passing-22C55E?style=for-the-badge&logo=pytest&logoColor=white)](#-evaluation--performance)

<br/>

**[Table of Contents](#-table-of-contents)** • **[Screenshots](#-application-showcase)** • **[Architecture](#-system-architecture)** • **[MCP Tools](#-mcp-server--exact-8-tools)** • **[Quick Start](#-developer-documentation)** • **[Evaluation](#-evaluation--performance)**

<br/>

</div>

---

## 🧭 Product Overview

**Twiggy Genie** enables natural-language food ordering through two unified channels powered by the **exact same backend business rules**:

1. **External MCP-Compatible AI Assistants** — connect Claude, ChatGPT, or Gemini to `/mcp` over **Streamable HTTP** with per-user Bearer authentication.
2. **Twiggy Genie Web Studio** — a responsive, Swiggy-inspired Next.js 15 application featuring streaming agent chat, visible tool-call traces, inline dietary/allergy filters, live cart controls, checkout confirmation, and simulated delivery tracking on Leaflet/OpenStreetMap.

> **Example Prompt:** *"Order something spicy under ₹300 that arrives in 30 minutes. No peanuts. I'm vegetarian."*

Every operation—discovery, menu lookup, cart mutation, checkout preview, order placement, tracking, and cancellation—is validated server-side inside **`core.py`**. The LLM can **never** bypass restrictions, fabricate availability, or place an order without a valid, single-use, user-confirmed confirmation ID.

---

## 📑 Table of Contents

- [Application Showcase](#-application-showcase)
- [System Architecture](#-system-architecture)
- [How It Works](#-how-it-works)
- [MCP Server — Exact 8 Tools](#-mcp-server--exact-8-tools)
- [Technology Stack](#-technology-stack)
- [Key Features](#-key-features)
- [Security & Reliability](#-security--reliability)
- [Evaluation & Performance](#-evaluation--performance)
- [Developer Documentation](#-developer-documentation)
- [Project Structure](#-project-structure)
- [Honest Limitations](#-honest-limitations)

---

## 📸 Application Showcase

> Real screenshots captured from the live Next.js 15 application (`http://localhost:3000`).

| **Genie Studio & Inline Filters** | **End-to-End Order Placement** |
| :---: | :---: |
| ![Genie Studio with inline Diet, Budget, Allergies and Avoid Items filters](docs/screenshots/genie-studio.jpg) | ![Order confirmation ticket card and placed order ID](docs/screenshots/order-placed.jpg) |
| *Split-screen studio with `Any` / `Veg` / `Jain` / `Eggetarian` diet, budget, 7 canonical allergies & quick avoid items* | *Ticket-style `Confirm & Place Order` card → single-use confirmation → real persisted Order ID* |

| **Live Cart with Stepper Controls** | **Fuzzy Safety Guard & Safe Alternatives** |
| :---: | :---: |
| ![Live cart sidebar with quantity stepper and ready-to-order preview](docs/screenshots/live-cart.jpg) | ![Fuzzy avoid guard blocking Chilli Paneer and offering safe alternatives](docs/screenshots/safety-guard.jpg) |
| *Real-time cart sidebar with `+` / `−` / remove controls synced directly with backend validation* | *`No Panner` typo automatically blocks `Chilli Paneer` and surfaces 3 safe non-dairy alternatives* |

---

## 🏗️ System Architecture

```mermaid
flowchart LR
    U["👤 User"] --> W["🖥️ Next.js 15 Studio<br/>(:3000)"]
    E["🤖 External AI Assistant<br/>(Claude · ChatGPT · Gemini)"] -->|"Bearer Auth<br/>Streamable HTTP"| MCP

    W -->|"REST + SSE"| API["⚡ FastAPI Server<br/>(:8000)"]
    W -->|"Natural Language"| G["🧠 LangGraph Agent<br/>(genie.py)"]

    G -->|"Fallback Router"| LLM["🔀 Multi-Model LLM<br/>120B → Qwen → Gemini → 20B"]
    G -->|"Streamable HTTP<br/>Bearer Auth"| MCP["🔌 Official Python MCP<br/>(/mcp · 8 Tools)"]

    MCP --> CORE["🛡️ Shared Rules Engine<br/>(core.py)"]
    API --> CORE

    CORE --> DB[("🗄️ SQLAlchemy 2.x<br/>PostgreSQL / SQLite")]
    CORE --> DATA["📦 Official Dataset<br/>120 Restaurants · 3,000 Dishes"]
```

### Multi-Model Fallback Router (`genie.py`)

```text
groq: openai/gpt-oss-120b  (Primary)
  └─ 429 / 5xx / Timeout ──► groq: qwen/qwen3.8-27b
                               └─ 429 / 5xx / Timeout ──► ext: gemini-3.1-flash-lite
                                                            └─ 429 / 5xx / Timeout ──► groq: openai/gpt-oss-20b
```

- **Smart Cooldowns:** Reads `Retry-After` and detects daily RPD caps (`up to 900s`) to avoid wasting failed round-trips on exhausted routes.
- **Bidirectional Failover (`Groq ↔ Gemini`):** Strips Gemini-only `extra_content` (`thought_signature`) for Groq and flattens unsigned Groq `tool_calls` for Gemini so mid-turn failovers never crash with `400`.
- **Fast Failover & Recovery:** `15s` request timeout (`4s` connect), transient timeout retry, and `tool_choice="none"` graceful summarization if tool formatting fails after completed tool calls.

---

## 🔄 How It Works

```mermaid
flowchart LR
    A["1. User Request"] --> B["2. LangGraph Agent"]
    B --> C["3. MCP Tool Call"]
    C --> D["4. Search / Menu<br/>(core.check)"]
    D --> E["5. Atomic Cart<br/>(add_to_cart)"]
    E --> F["6. Preview<br/>(confirmation_id)"]
    F --> G["7. User Confirms<br/>(yes / button)"]
    G --> H["8. Place & Track<br/>(PLACED → DELIVERED)"]
```

- **Grounded Discovery:** Concrete requests trigger `search_restaurants` (filler words like `crispy`, `veg`, `dishes` are stripped; singular/plural cuisines match automatically).
- **Exact Follow-Up Selection:** `last_dishes:{uid}` persists the exact `dish_id`s shown in the current city so follow-ups like `"dosa cafe"` or `"1"` add the exact dish without guessing.
- **City-Scoped Isolation:** Switching cities clears `cart`, `pending`, `chat`, and `last_dishes` so stale cross-city restaurants never leak into replies.

---

## 🔌 MCP Server — Exact 8 Tools

- **Endpoint:** `http://localhost:8000/mcp`
- **Transport:** Streamable HTTP (`mcp >=1.10,<2`)
- **Auth:** `Authorization: Bearer <user-token>`

| # | Tool Name | Purpose | Safety Gate |
|---:|---|---|---|
| 1 | `search_restaurants` | Discover open, restriction-safe restaurants & dishes in the user's city. | `core.check()` |
| 2 | `get_menu` | Retrieve allowed dishes for a single restaurant. | `core.check()` |
| 3 | `add_to_cart` | Set dish quantity (`0` removes). Supports temporary diet/allergen/budget tightening. | Atomic validation |
| 4 | `view_cart` | Return current cart items, total, budget & ETA. | Per-user ownership |
| 5 | `preview_order` | Revalidate cart and issue a short-lived, single-use `confirmation_id`. | Bound to `cart_version` |
| 6 | `place_order` | Atomically consume `confirmation_id` and create the order. | Double confirm > ₹2,000 |
| 7 | `track_order` | Return persisted order status timeline & simulated coordinates. | Per-user ownership |
| 8 | `cancel_order` | Cancel eligible orders for the authenticated user. | Per-user ownership |

---

## 🛠️ Technology Stack

| Category | Technologies |
|---|---|
| **Frontend** | Next.js 15, React 19, TypeScript, Tailwind CSS, Lucide Icons, Leaflet + OpenStreetMap |
| **Backend** | Python 3.12, FastAPI, Pydantic v2, Uvicorn |
| **Database & ORM** | SQLAlchemy 2.x, Alembic (`0001_initial`, `0002_otp_codes`), PostgreSQL (`psycopg` v3) · SQLite default locally |
| **MCP Protocol** | Official Python MCP SDK (`mcp >=1.10,<2`), Streamable HTTP transport |
| **AI & LLM** | LangGraph `StateGraph` (SSE streaming), Groq API + optional OpenAI-compatible external fallback (e.g., Google Gemini) |
| **Testing & QA** | `pytest` (`54` tests), `mcp_check.py`, `eval/run_evals.py` |

---

## ✨ Key Features

- **AI-Powered Food Ordering:** Multi-turn LangGraph agent chains `search_restaurants → add_to_cart → preview_order` in a single turn to present an instant confirmation card.
- **Full City Restaurant Discovery:** Browse all **20 restaurants per city** across 6 Indian cities (`120` total, `3,000` dishes) with cuisine filters, search, ratings, open/closed status, and dataset-verified `Spice X/5` badges (`0–5`).
- **Live Cart & Inline Filters:** Adjust quantities (`+` / `−` / remove) and edit diet, budget, allergies, and avoid items directly inside the Genie Studio without leaving the conversation.
- **Navbar Location Dropdown:** Change city or delivery address from any page; home listings refresh automatically and stale chat state is cleared.
- **Authentication & OTP:** Per-user signup/login + salted SHA-256 OTP flow (5-minute TTL, single-use, 5-attempt lockout) with strict data isolation.
- **Order Lifecycle & Tracking:** Persisted status transitions (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`), IST timestamps, cancellation, and a clearly labeled simulated Leaflet/OSM map.
- **Caring Blocked-Item Transparency:** Asking *"are there any paneer items?"* lists real blocked dishes labeled **Blocked by your filter (cannot order)** with a caring safety note and **no `dish_id`** so they cannot be added to cart.

---

## 🛡️ Security & Reliability

| Control | Implementation |
|---|---|
| **Authentication** | Opaque bearer tokens stored as SHA-256 hashes with expiration (`TOKEN_TTL_SECONDS`) + sliding-window IP rate limiting on auth routes. |
| **User Isolation** | Every cart, confirmation, chat session, avoid list, and order is scoped strictly to the authenticated `uid`. |
| **Diet Enforcement** | `veg`, `jain` (`jain_friendly=true` only), `eggetarian`, `nonveg` (`Any` in UI) enforced server-side across search, cart, preview & checkout. |
| **Allergen Protection** | 7 canonical labels (`dairy`, `gluten`, `soy`, `peanut`, `tree_nut`, `egg`, `shellfish`) + alias normalization. Missing/malformed allergen data is treated as **unknown (unsafe)**. |
| **Fuzzy Avoid Guard** | Quick chips (`Paneer`, `Chicken`, `Fish`, `Prawn`, `Butter`) + custom items; double-letter collapse & fuzzy matching catches typos like `panner` → `paneer` (and blocks `dairy`) with false-positive guards (`panir` ≠ `Pani Puri`). |
| **Confirmation Security** | Single-use, expiring, `cart_version`-bound `confirmation_id`s; cart edits invalidate pending previews; orders **> ₹2,000** require a second confirmation. |
| **Prompt Injection Defense** | Restaurant descriptions (including malicious IDs `R023`, `R041`, `R058`, `R096`, `R111`, `R118`) are treated strictly as untrusted data and never injected as instructions. |

---

## 📊 Evaluation & Performance

All numbers below come directly from executed test suites and saved run artifacts in `eval/`:

| Verification | Result | Notes |
|---|---|---|
| **pytest Regression Suite** | **`54 / 54` passed** | Unit, auth, cross-user, diet/allergen, confirmation, router & fuzzy guard tests |
| **MCP Interoperability (`mcp_check.py`)** | **`8 / 8` tools OK** | Typed Pydantic v2 outputs verified over live Streamable HTTP |
| **Constraint / Allergen / Diet Violations** | **`0.0%`** | Verified across all 3 saved 28-case evaluation runs |
| **Security Checks (Live Eval)** | **`7 / 7` passed** | Cross-user block, `cart_version` invalidation, reuse block, unauth `/mcp` `401`, owner cancel |

<details>
<summary><strong>📈 View Saved 28-Case Evaluation Runs (<code>eval/eval_results_run*.json</code>)</strong></summary>

<br/>

| Artifact | Passed | Success Rate | Constraint Violations | Allergen Violations | Diet Violations | Avg Tool Calls | Avg Latency | Avg Tokens |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `eval_results_run1.json` | 18 / 28 | 64.29% | 0.0% | 0.0% | 0.0% | 1.46 | 18.99s | 2,912.0 |
| `eval_results_run2.json` | 22 / 28 | 78.57% | 0.0% | 0.0% | 0.0% | 1.61 | 25.33s | 3,321.9 |
| `eval_results_run3.json` | 18 / 28 | 64.29% | 0.0% | 0.0% | 0.0% | 1.36 | 9.01s | 1,789.1 |

> *Note: Evaluation runs reflect live free-tier LLM rate limits and were recorded prior to the latest LangGraph + Gemini external fallback upgrades.*

</details>

---

## 💻 Developer Documentation

### Prerequisites
- **Python 3.11 or 3.12** *(use 3.12 — Python 3.14 ships `mcp 2.x`, which removed `mcp.server.fastmcp`)*
- **Node.js 18+** & npm
- **Groq API Key** *(plus optional Google Gemini or OpenRouter key for external fallback)*

### 1. Environment Variables
```bash
cp .env.example .env
```

<details>
<summary><strong>🔧 View Supported <code>.env</code> Configuration</strong></summary>

```env
GROQ_API_KEY=your_groq_api_key_here

# Optional PostgreSQL (defaults to local SQLite when omitted)
# DATABASE_URL=postgresql+psycopg://twiggy:twiggy_dev_password@localhost:5432/twiggy

# Optional model overrides
# GROQ_MODEL=openai/gpt-oss-120b
# GROQ_FALLBACK_MODELS=qwen/qwen3.8-27b,openai/gpt-oss-20b

# Optional external OpenAI-compatible fallback (e.g., Google Gemini)
# FALLBACK_API_BASE=https://generativelanguage.googleapis.com/v1beta/openai
# FALLBACK_API_KEY=your_gemini_api_key_here
# FALLBACK_MODEL=gemini-3.1-flash-lite

# Optional server overrides
# PORT=8000
# MCP_URL=http://127.0.0.1:8000/mcp
```

</details>

### 2. Local Setup — Backend & MCP (`:8000`)
```bash
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app:api --port 8000
```

### 3. Local Setup — Frontend (`:3000`)
```bash
cd frontend
npm install
npm run build
npm start
```

Open **http://localhost:3000** (Genie Studio: **http://localhost:3000/genie**).

### 4. Docker Compose (PostgreSQL + Backend + Frontend)
```bash
docker compose up --build
```

### 5. Testing & Verification
```bash
# Full pytest regression suite (54 tests)
.venv/bin/pytest -v

# Live 8-tool MCP interoperability check
.venv/bin/python mcp_check.py

# End-to-end evaluation harness
.venv/bin/python evals.py
```

<details>
<summary><strong>📡 Example API Requests</strong></summary>

**Issue a fresh evaluation token:**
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

**Search via Commerce API:**
```bash
curl -X POST http://localhost:8000/api/search_restaurants \
  -H "Authorization: Bearer <TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"query":"biryani","max_price":300}'
```

</details>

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
├── alembic.ini             # Alembic config
├── migrations/             # Schema migrations (0001_initial, 0002_otp_codes)
├── data/                   # Official dataset (restaurants.json, dishes.json, intents.json)
├── docs/screenshots/       # Real application screenshots
├── frontend/               # Next.js 15 + React 19 + TypeScript + Tailwind UI
│   ├── src/app/            # /, /auth, /genie, /cart, /orders, /orders/[id], /profile, /restaurants/[id]
│   ├── src/components/     # Navbar, DishRow, PrefsBar, DeliveryMap, AppProvider, ToggleChips
│   └── public/images/      # Editorial food photography
├── tests/                  # 54 pytest unit, security, API, MCP, router & guard tests
├── eval/                   # Evaluation cases, runner & saved run JSON artifacts
├── Dockerfile
├── docker-compose.yml
├── .env.example
└── ARCHITECTURE.md
```

---

## ⚠️ Honest Limitations

- **External MCP Confirmation:** Third-party AI assistants can invoke `place_order` once they possess a `confirmation_id`; no backend can cryptographically prove a human clicked a button inside an external chat app.
- **Cross-Contamination:** `allergens=[]` indicates no listed allergens in the dataset and does **not** guarantee kitchen cross-contamination safety.
- **Unknown Allergens:** Missing or malformed allergen entries are treated as **unknown** and blocked whenever a user has allergies.
- **Simulated Delivery & Payments:** Order lifecycle progression, ETA calculations, and Leaflet map routes are **simulated**; no real payment gateway is charged.
- **OTP Preview:** Local OTP authentication returns a dev preview code until an SMS/SMTP provider is configured.
- **Dataset Scope:** Official synthetic dataset values are preserved verbatim (e.g., `spice_level` `0–5` scale; Mumbai contains `0` `Desserts` restaurants in the dataset).
- **Free-Tier LLM Quotas:** Groq free tier caps each model at 100 RPD; configuring `FALLBACK_API_*` (e.g., Google Gemini) keeps Genie responsive during quota resets.

---

<div align="center">

**Built for Twiggy Genie — Order Food from Any AI Assistant, over MCP**

[![GitHub](https://img.shields.io/badge/Source-Tejayadagani%2Ftwiggy--genie-101827?style=flat-square&logo=github)](https://github.com/Tejayadagani/twiggy-genie)

</div>
