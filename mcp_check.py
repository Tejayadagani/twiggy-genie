"""Call all eight tools over real MCP: python mcp_check.py (server running)."""
import asyncio, os, httpx
from mcp import ClientSession
from mcp.client.streamable_http import streamablehttp_client
BASE = os.getenv("BASE", "http://localhost:8000")

async def main():
    token = httpx.post(BASE + "/api/eval/token", json={"diet": "veg", "allergens": ["peanut"], "city": "Pune", "budget": 500}).json()["token"]
    async with streamablehttp_client(BASE + "/mcp", headers={"Authorization": "Bearer " + token}) as (r, w, _):
        async with ClientSession(r, w) as s:
            await s.initialize()
            print("typed outputs:", sum(bool(t.outputSchema) for t in (await s.list_tools()).tools))
            async def call(name, **args):
                res = await s.call_tool(name, args)
                out = res.structuredContent
                print(name, "OK" if out and out["ok"] else out or res.content[0].text)
                return out["data"]
            rest = (await call("search_restaurants", max_price=300))["restaurants"][0]
            dish = (await call("get_menu", restaurant_id=rest["id"]))["dishes"][0]
            await call("add_to_cart", dish_id=dish["id"]); await call("view_cart")
            cid = (await call("preview_order"))["confirmation_id"]
            order = (await call("place_order", confirmation_id=cid))["order_id"]
            await call("track_order", order_id=order); await call("cancel_order", order_id=order)
asyncio.run(main())
