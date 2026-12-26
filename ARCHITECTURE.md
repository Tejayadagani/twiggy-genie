# Architecture
    Browser -> Genie (genie.py) -> MCP /mcp (app.py) -> rules (core.py) -> store.py (SQLite)
    Claude / Cursor ------------> MCP /mcp                    ^
    REST /api/* ----------------------------------------------+
- One service; all rules are in core.py, so no caller can skip them.
- Confirmation: random id, 5 minutes, one use, tied to user and exact cart.
- Genie: the LLM has no place_order tool. Code places the order only after the user says yes (twice above ₹2,000).
- Injection: restaurant descriptions are never returned by any tool.
- Ask or act: the system prompt asks one question for vague requests.
- Simulator: status is computed from order time (30 s per step).
- Trade-offs: a plain tool loop instead of LangGraph; SQLite tables with foreign keys (store.py) instead of Postgres.
- Limits: outside assistants can confirm without asking the user; ETA uses the city centre.
