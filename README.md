<div align="center">

# 🍽️ Twiggy Genie

### **Order Food by Just Talking — from Any AI Assistant, over MCP**

*A simple, safe, full-stack AI food-ordering app built with **Next.js 15**, **FastAPI**, **LangGraph**, and the **Official Python MCP Server**.*

[![Live Demo](https://img.shields.io/badge/Live_Demo-Vercel-F97316?style=for-the-badge&logo=vercel&logoColor=white)](https://twiggy-genie-foru.vercel.app)
[![GitHub](https://img.shields.io/badge/GitHub-Tejayadagani%2Ftwiggy--genie-101827?style=for-the-badge&logo=github)](https://github.com/Tejayadagani/twiggy-genie)
[![MCP](https://img.shields.io/badge/MCP-8_Tools-F97316?style=for-the-badge)](https://modelcontextprotocol.io/)
[![Tests](https://img.shields.io/badge/Tests-54%2F54_Passing-22C55E?style=for-the-badge)](https://github.com/Tejayadagani/twiggy-genie)
[![Safety](https://img.shields.io/badge/Allergen_Violations-0.0%25-22C55E?style=for-the-badge)](#-4-safety--allergy-guard-diagram)

</div>

---

## 💡 What Does It Do? (In One Sentence)

You type a normal message like:

> *"Order something spicy under ₹300 that arrives in 30 minutes. No peanuts. I'm vegetarian."*

Twiggy Genie **finds real open restaurants**, **checks your diet & allergies**, **adds the dish to your cart**, **asks you to confirm**, **places the order**, and **tracks delivery** — all automatically!

---

## 📸 App Output Screenshots

| **Genie Studio & Inline Filters** | **Order Placed Flow** |
| :---: | :---: |
| ![Genie Studio](docs/screenshots/genie-studio.jpg) | ![Order Placed](docs/screenshots/order-placed.jpg) |
| Pick `Any` / `Veg` / `Jain` / `Eggetarian`, budget, allergies & avoid items right beside the chat. | Click **Confirm & Place Order** on the preview card to get a real Order ID. |

| **Live Cart Controls** | **Fuzzy Safety Guard** |
| :---: | :---: |
| ![Live Cart](docs/screenshots/live-cart.jpg) | ![Safety Guard](docs/screenshots/safety-guard.jpg) |
| Adjust quantity (`+` / `−`) or remove items directly from the Live Cart. | Even a typo (`No Panner`) blocks `Chilli Paneer` and offers safe alternatives. |

---

## 🗺️ 1. Big Picture Architecture

**Simple idea:** Both the **Web App** and **external AI assistants** (Claude, ChatGPT, Gemini) talk to the **exact same backend brain (`core.py`)**. Nobody can bypass the safety rules!

```mermaid
flowchart LR
    U["You (Browser)"] --> W["Next.js Web App (:3000)"]
    AI["External AI Assistant<br/>(Claude / ChatGPT / Gemini)"] --> MCP

    W --> API["FastAPI Backend (:8000)"]
    W --> AGENT["LangGraph Agent (genie.py)"]

    AGENT --> LLM["AI Model Router<br/>(Groq + Gemini)"]
    AGENT --> MCP["MCP Server (/mcp · 8 Tools)"]

    MCP --> CORE["Shared Safety & Rules Engine<br/>(core.py)"]
    API --> CORE

    CORE --> DB[("Database<br/>PostgreSQL / SQLite")]
    CORE --> DATA["Official Dataset<br/>120 Restaurants · 3,000 Dishes"]
```

---

## 🔁 2. How One Order Actually Happens

**Simple idea:** The AI does all the searching and cart building for you — **but only YOU can confirm placing the order.**

```mermaid
sequenceDiagram
    actor You
    participant Genie as Genie AI Agent
    participant MCP as MCP Server (8 Tools)
    participant Rules as core.py (Safety Check)

    You->>Genie: "Order 1 Pav Bhaji from Spice Point 50"
    Genie->>MCP: search_restaurants("Pav Bhaji")
    MCP->>Rules: Check city, open hours, diet & allergies
    Rules-->>MCP: Safe dish found (D0xxx, ₹136, 35 min)
    MCP-->>Genie: Restaurant + dish details
    Genie->>MCP: add_to_cart(dish_id, qty=1)
    MCP->>Rules: Re-check all rules atomically
    Rules-->>MCP: Added to cart
    Genie->>MCP: preview_order()
    MCP-->>Genie: Order summary + single-use confirmation_id
    Genie-->>You: Shows "Confirm & Place Order" card
    You->>Genie: Clicks Confirm (or types "yes")
    Genie->>MCP: place_order(confirmation_id)
    MCP-->>You: Order Placed! Real Order ID returned
```

---

## 🔀 3. Smart AI Fallback Router (Never Goes Down)

**Simple idea:** If one AI model hits a rate limit or times out, Twiggy Genie **automatically switches** to the next healthy model in milliseconds.

```mermaid
flowchart TD
    Q["User sends chat message"] --> M1["1. Groq: openai/gpt-oss-120b"]
    M1 -->|"429 / Timeout / Error"| M2["2. Groq: qwen/qwen3.8-27b"]
    M2 -->|"429 / Timeout / Error"| M3["3. Google: gemini-3.1-flash-lite"]
    M3 -->|"429 / Timeout / Error"| M4["4. Groq: openai/gpt-oss-20b"]

    M1 -->|"200 OK"| OK["Reply + Tool Calls"]
    M2 -->|"200 OK"| OK
    M3 -->|"200 OK"| OK
    M4 -->|"200 OK"| OK
```

- Automatically remembers cooled-down models so it **doesn't waste time retrying dead ones**.
- Seamlessly converts tool history between **Groq ↔ Gemini** mid-conversation.

---

## 🛡️ 4. Safety & Allergy Guard Diagram

**Simple idea:** We **never trust the AI alone** for your health. Every dish must pass **5 strict backend checks** before it can be shown or added to your cart.

```mermaid
flowchart TD
    D["Requested Dish"] --> C1{"1. In your city?"}
    C1 -->|"No"| B["BLOCKED"]
    C1 -->|"Yes"| C2{"2. Restaurant open now?"}
    C2 -->|"No"| B
    C2 -->|"Yes"| C3{"3. Matches your Diet?<br/>(Veg / Jain / Egg / Any)"}
    C3 -->|"No"| B
    C3 -->|"Yes"| C4{"4. Free of your Allergies?<br/>(Unknown = Blocked!)"}
    C4 -->|"No"| B
    C4 -->|"Yes"| C5{"5. Matches Avoid List?<br/>(Fuzzy: panner -> paneer!)"}
    C5 -->|"Yes"| B
    C5 -->|"No"| OK["ALLOWED (Safe to add)"]
```

- **Prompt-injection safe:** Malicious text hidden inside restaurant descriptions (`R023`, `R041`, `R058`, `R096`, `R111`, `R118`) is treated strictly as plain data, never as AI instructions.
- **Smart blocked answers:** If you ask *"are there any paneer items?"* with `No Paneer` on, Genie shows them labeled **Blocked by your filter (cannot order)** with a caring safety note and **no `dish_id`**.

---

## 🔒 5. Order Confirmation Security

**Simple idea:** No accidental or AI-forced orders — ever.

```mermaid
flowchart LR
    P["preview_order()"] --> ID["Create confirmation_id<br/>(expires · single-use · cart-locked)"]
    ID --> CHK{"Total > ₹2,000?"}
    CHK -->|"No"| C1["Ask user once"]
    CHK -->|"Yes"| C2["Ask user TWICE"]
    C1 --> GO["place_order() consumes ID"]
    C2 --> GO
    ID -.->|"Cart modified"| DEAD["ID Invalidated!"]
```

---

## 🚚 6. Order Tracking Lifecycle

```mermaid
stateDiagram-v2
    [*] --> PLACED
    PLACED --> ACCEPTED
    ACCEPTED --> PREPARING
    PREPARING --> OUT_FOR_DELIVERY
    OUT_FOR_DELIVERY --> DELIVERED
    PLACED --> CANCELLED
    ACCEPTED --> CANCELLED
    DELIVERED --> [*]
    CANCELLED --> [*]
```

Every status change is **saved in the database** with IST timestamps and shown on a simulated **Leaflet / OpenStreetMap** delivery map.

---

## 🔌 7. The 8 MCP Tools (Simple Guide)

Endpoint: **`http://localhost:8000/mcp`** · Transport: **Streamable HTTP** · Auth: **Bearer Token**

| # | Tool | What It Does |
|---:|---|---|
| 1 | `search_restaurants` | Finds open, safe restaurants & dishes in your city |
| 2 | `get_menu` | Gets allowed dishes from one restaurant |
| 3 | `add_to_cart` | Adds, updates, or removes (`qty=0`) dishes safely |
| 4 | `view_cart` | Shows items, total price, budget & ETA |
| 5 | `preview_order` | Double-checks cart & gives a single-use `confirmation_id` |
| 6 | `place_order` | Places the order only with a valid `confirmation_id` |
| 7 | `track_order` | Shows live order status & simulated route |
| 8 | `cancel_order` | Cancels eligible orders |

---

## 🚀 8. Run It in 2 Minutes

```mermaid
flowchart LR
    S1["1. Copy .env.example to .env<br/>& add GROQ_API_KEY"] --> S2["2. Start Backend<br/>uvicorn app:api --port 8000"]
    S2 --> S3["3. Start Frontend<br/>npm run build && npm start"]
    S3 --> S4["4. Open<br/>localhost:3000"]
```

<details>
<summary><strong>Copyable Commands (Backend, Frontend, Docker & Tests)</strong></summary>

```bash
# 1. Environment
cp .env.example .env
# Add GROQ_API_KEY=... (and optional FALLBACK_API_BASE / FALLBACK_API_KEY / FALLBACK_MODEL for Gemini)

# 2. Backend + MCP Server (:8000)
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app:api --port 8000

# 3. Frontend (:3000)
cd frontend
npm install
npm run build
npm start

# 4. Or run everything with Docker Compose
docker compose up --build

# 5. Run tests & MCP verification
.venv/bin/pytest -v       # 54 / 54 passing
.venv/bin/python mcp_check.py   # 8 / 8 MCP tools OK
```

</details>

---

## 📊 Verified Results

| Check | Result |
|---|---|
| **`pytest` regression suite** | **`54 / 54` passed** |
| **MCP interoperability (`mcp_check.py`)** | **`8 / 8` tools OK (typed Pydantic v2 outputs)** |
| **Constraint / Allergen / Diet violations** | **`0.0%`** across all 3 saved 28-case runs (`eval/eval_results_run1–3.json`) |
| **Security checks (live eval)** | **`7 / 7` passed** (cross-user blocks, reuse block, `cart_version`, `401` unauth `/mcp`) |
| **Saved 28-case eval success rate** | `18/28` (64.3%), `22/28` (78.6%), `18/28` (64.3%, avg `9.01s`)* |

*\*Saved eval runs reflect earlier free-tier Groq rate-limit runs before the latest LangGraph + Gemini fallback updates.*

---

## 🛠️ Tech Stack (At a Glance)

| Part | Built With |
|---|---|
| **Frontend** | Next.js 15, React 19, TypeScript, Tailwind CSS, Leaflet + OpenStreetMap |
| **Backend** | Python 3.12, FastAPI, Pydantic v2, Uvicorn |
| **Database** | SQLAlchemy 2.x, Alembic, PostgreSQL (`psycopg`) or local SQLite |
| **MCP** | Official Python MCP SDK (`mcp >=1.10,<2`), Streamable HTTP |
| **AI Agent** | LangGraph `StateGraph` + Groq / Gemini Multi-Model Fallback Router |

---

## 🧪 Test Logins & Auth

- **Fresh Evaluation Token (recommended for evaluators):**
  ```bash
  curl -X POST http://localhost:8000/api/eval/token \
    -H "Content-Type: application/json" \
    -d '{"diet":"veg","allergens":["peanut"],"city":"Hyderabad","budget":500}'
  ```
- **Web App Signup / Login (`/auth`):** Any email or 10-digit phone works. OTP mode uses a local dev preview code (`delivery: "dev_preview"`, 5-minute TTL, single-use, max 5 attempts) until an SMS/SMTP provider is connected. Each account is strictly isolated.

---

## ✨ Key Features

- **Natural-Language Ordering Agent:** Understands **English, Telugu, Tenglish, and Hinglish** — chains `search_restaurants → add_to_cart → preview_order` in one turn and checks confirmation intent semantically via the LLM.
- **Exact 8 MCP Tools over Streamable HTTP:** Connect Claude, ChatGPT, or Gemini to `/mcp` with per-user Bearer authentication.
- **Strict Safety & Allergy Engine:** Server-side enforcement for diet (`Any` / `Veg` / `Jain` / `Eggetarian`), 7 canonical allergens (unknown = blocked), quick avoid chips (`Paneer`, `Chicken`, `Fish`, `Prawn`, `Butter`), fuzzy typo protection (`panner` → `paneer` → `dairy`), and caring blocked-item notes without exposing `dish_id`.
- **Multi-Model Fallback Router:** Automatic failover across **Groq (`120B → Qwen → 20B`) + Google Gemini (`3.1-flash-lite`)** with bidirectional `Groq ↔ Gemini` tool-history conversion and smart RPD cooldowns.
- **Responsive Swiggy-Style Web App:** Desktop Studio layout with live cart stepper & inline filters, horizontal Swiggy list cards on mobile, swipeable cuisine carousel, navbar location dropdown, and simulated Leaflet/OpenStreetMap tracking.
- **Permanent Cloud PostgreSQL:** Hosted on **Render (Backend + MCP)**, **Vercel (Frontend)**, and **Neon PostgreSQL** with Alembic migrations and automatic connection recovery.
- **High-Security Checkout:** Single-use, expiring, `cart_version`-bound `confirmation_id`s, double confirmation above **₹2,000**, and cancellation strictly blocked after `ACCEPTED`.

---

## 🚀 Future Scope

- **Real Payment Gateway:** Integrate Razorpay / Stripe test & live checkout with webhook verification.
- **Live SMS / Email OTP:** Connect Twilio / Resend to replace the local dev OTP preview badge.
- **Real-Time Delivery Routing:** Replace simulated straight-line Leaflet routes with live GPS updates and WebSocket push notifications.
- **Personal Preference Memory (Opt-in):** Remember favorite dishes, spice level, and reply style with user view/edit/delete controls.
- **Group Ordering & Split Bill:** Shared cart links so multiple users can add items and split totals safely under each person's dietary rules.
- **Voice-First Ordering:** Hands-free speech-to-order and voice playback across English, Telugu, and Hindi.
- **Nutrition & Calorie Insights:** Per-dish macro estimates and daily budget tracking.

---

## ✅ Feature Status

| Feature | Status |
|---|---|
| Official dataset (`120` restaurants, `3,000` dishes, `6` cities) | ✅ Implemented & verified |
| Auth (`POST /api/eval/token`, signup/login, OTP, SHA-256 hashed tokens) | ✅ Implemented & verified |
| Commerce API (search, menu, cart, preview, order, track, cancel) | ✅ Implemented & verified |
| MCP Server (`/mcp`, Streamable HTTP, **exact 8 tools**) | ✅ Implemented & verified (`8/8 OK`) |
| Diet, 7 canonical allergens, unknown-allergen block & fuzzy avoid guard | ✅ Implemented & verified |
| Prompt-injection defense (`R023`, `R041`, `R058`, `R096`, `R111`, `R118`) | ✅ Implemented & verified |
| LangGraph Agent + Groq/Gemini fallback router + SSE tool trace | ✅ Implemented & verified |
| Next.js 15 Studio UI (Discover, Genie, Cart, Orders, Profile, Map) | ✅ Implemented & verified |
| PostgreSQL (`psycopg`) + Alembic migrations (`0001`, `0002`) | ✅ Implemented (tested locally on SQLite) |
| Public hosted live link (incognito-accessible) | ✅ Live on Vercel + Render ([open demo](https://twiggy-genie-foru.vercel.app)) |

---

## 🤖 AI Usage Log

- **Development assistance:** Used Antigravity AI assistant for repository auditing, architecture planning, FastAPI/SQLAlchemy/Alembic/Next.js implementation, automated `pytest` test authoring, multi-model fallback router hardening, UI redesign, and README/ARCHITECTURE documentation.
- **Runtime AI:** Uses Groq (`openai/gpt-oss-120b`, `qwen/qwen3.8-27b`, `openai/gpt-oss-20b`) and Google Gemini (`gemini-3.1-flash-lite`) via a configurable fallback router in `genie.py`.
- **Verification:** All tests (`54/54 pytest`), MCP checks (`8/8`), and live checks were executed directly against the running codebase with no fabricated metrics.

---

## ⚠️ Honest Notes

- **External AI confirmation:** Third-party assistants can call `place_order` once they have a `confirmation_id`; no backend can prove a human clicked a button inside another app.
- **Allergy safety:** `allergens=[]` means none listed in the dataset (not a guarantee against kitchen cross-contamination). Unknown allergens are blocked.
- **Simulation:** Delivery tracking, ETA, and map routes are simulated — no real payments are charged.
- **Dataset:** Uses the official 120-restaurant, 3,000-dish dataset verbatim (e.g., `spice_level` `0–5`; Mumbai has `0` Desserts restaurants).

---

<div align="center">

**Twiggy Genie** — *Order Food from Any AI Assistant, over MCP*

[![GitHub](https://img.shields.io/badge/View_on_GitHub-Tejayadagani%2Ftwiggy--genie-101827?style=for-the-badge&logo=github)](https://github.com/Tejayadagani/twiggy-genie)

</div>
