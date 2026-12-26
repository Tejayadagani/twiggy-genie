# Twiggy Genie — Architecture

## 1. System Diagram

```mermaid
flowchart LR
    U["User (Browser)"] --> W["Next.js 15 Frontend (:3000)"]
    EXT["External AI Assistants<br/>(Claude / ChatGPT / Gemini)"] -->|"Bearer Auth<br/>Streamable HTTP"| MCP

    W -->|"REST + SSE"| API["FastAPI Commerce API (:8000)"]
    W -->|"Chat"| G["LangGraph Agent (genie.py)"]

    G -->|"Fallback Router"| LLM["Groq + Gemini<br/>(120B → Qwen → Gemini → 20B)"]
    G -->|"Streamable HTTP<br/>Bearer Auth"| MCP["Official Python MCP Server<br/>(/mcp · Exact 8 Tools)"]

    MCP --> CORE["Shared Rules Engine (core.py)"]
    API --> CORE

    CORE --> STORE["SQLAlchemy 2.x (store.py / models.py)"]
    STORE --> DB[("PostgreSQL / SQLite")]
    CORE --> DATA["Official Dataset (data/)<br/>120 Restaurants · 3,000 Dishes"]
```

## 2. Data Model (`models.py` + `migrations/`)

| Table | Purpose | Key Columns & Constraints |
|---|---|---|
| `users` | Authenticated user profiles | `id` (PK), `diet` (`CHECK`), `city`, `budget`, `address`, `allergens` (JSON) |
| `tokens` | Opaque bearer tokens (hashed only) | `token_hash` (PK, SHA-256), `user_id` (FK → `users.id`), `expires_at` |
| `logins` | Email/phone credential accounts | `email` (PK), `user_id` (FK → `users.id`), `pw_hash` (salted hash) |
| `otp_codes` | One-time login codes (`0002_otp_codes`) | `identifier`, `code_hash` (salted SHA-256), `expires_at`, `attempts` (max 5), `used` |
| `carts` | Active cart state per user | `user_id` (PK/FK), `diet`, `max_total`, `version` (invalidates old previews) |
| `cart_items` | Dishes inside a cart | `user_id` + `dish_id` (PK), `quantity` (`CHECK > 0`) |
| `confirmations` | Single-use checkout previews | `id` (PK), `user_id` (FK), `cart_version`, `total`, `expires_at` (5 min), `used` |
| `orders` | Placed orders & lifecycle | `id` (PK), `user_id` (FK), `restaurant_id`, `status`, `total`, `created_at` |
| `order_items` | Snapshot of ordered dishes | `order_id` (FK → `orders.id`), `dish_id`, `name`, `price`, `quantity` |
| `sessions` | Persisted chat, city lock, avoid list & profile metadata | `key` (PK), `value` (JSON) — e.g. `chat:{uid}`, `chat_city:{uid}`, `last_dishes:{uid}`, `avoid:{uid}` |

## 3. Core Flows & Security Decisions

- **Single source of truth (`core.py`):** REST, Next.js UI, Genie agent, and all 8 MCP tools call the exact same `core.check()` / `core.add_to_cart()` / `core.preview_order()` / `core.place_order()` logic.
- **Confirmation safety:** `preview_order` creates a random single-use `confirmation_id` valid for 5 minutes, tied to `user_id` and exact `cart_version`. Any cart change invalidates pending previews. Orders **> ₹2,000** require a second confirmation.
- **Genie separation:** `place_order` and `confirmation_id` are stripped from the LLM tool list; only the deterministic backend confirmation branch executes `place_order` after explicit user `"yes"` / button click.
- **Prompt-injection defense:** Restaurant descriptions (including `R023`, `R041`, `R058`, `R096`, `R111`, `R118`) are never returned by any tool or injected into prompts.
- **City & follow-up isolation:** `chat_city:{uid}` discards stale chat history when a user switches cities; `last_dishes:{uid}` stores exact `dish_id`s for follow-up selections (`"dosa cafe"`, `"1"`).
- **Fuzzy safety guard:** Custom avoid terms (`avoid:{uid}`) use double-letter collapse + similarity matching (`panner` → `paneer` → `dairy`) with false-positive guards (`panir` ≠ `Pani Puri`).
- **Status simulator:** Order status (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`) is persisted and derived deterministically from database timestamps (`created_at`).

## 4. Trade-Offs

| Decision | Trade-Off & Rationale |
|---|---|
| **SQLAlchemy 2.x (PostgreSQL / SQLite)** | Runs zero-config locally with SQLite (WAL + foreign keys) and switches cleanly to PostgreSQL via `DATABASE_URL` in production/Docker with Alembic migrations. |
| **LangGraph `StateGraph` + Multi-Model Router** | Slight extra complexity over a raw loop, in exchange for clear SSE streaming, `tool_choice` grounding retries, and automatic failover across Groq & Gemini (`120B → Qwen → Gemini → 20B`). |
| **City-center ETA & simulated Leaflet route** | Avoids paid routing API keys while remaining transparent (`simulated: true`) and never inventing restaurant coordinates. |
| **Exact 8 MCP tools** | Strictly matches the official assignment contract; web-only directory browsing lives on REST `POST /api/restaurants`. |
| **External assistant limitation** | Third-party MCP clients can call `place_order` once holding a `confirmation_id`; no backend can cryptographically prove a human clicked a button inside another app. |
