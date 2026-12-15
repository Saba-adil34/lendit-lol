"""
RENTAL CONCIERGE: a tool-calling agent loop, built by hand so you can see the parts.

    START → agent ──(tool calls?)──→ tools ──→ agent … ──(no tool calls)──→ END

Concepts:
  • MessagesState     state is a growing list of messages (add_messages reducer)
  • bind_tools        the model decides when to call search_items / quote
  • ToolNode          runs whatever tools the model asked for
  • tools_condition   the prebuilt router: tools if the last AI message has tool calls, else END
  • thread memory     same thread_id → the conversation continues ("cheaper ones?")
"""

from __future__ import annotations

import json

from langchain_core.messages import SystemMessage
from langchain_core.runnables import RunnableConfig
from langchain_core.tools import tool
from langgraph.graph import START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition

from ..config import settings
from ..data import CATEGORIES, SLUG_TO_ID, TOKEN_KEY, search_items

SYSTEM = (
    "You are Lendit's rental concierge in Islamabad, Pakistan. Help people find items to RENT for a plan "
    "(a trip, an event, a home job). Always use search_items to find real listings, never invent items. "
    "Use quote to calculate totals. Prices are PKR per day; a 10% service fee and a refundable deposit apply. "
    "Reply in 2-6 short lines: suggested items with price/day and area, then the total if useful. "
    "Mention item titles exactly as returned. If nothing fits, say so and suggest listing a request."
)


@tool
async def search_items_tool(query: str = "", category: str = "", max_price_per_day: int = 0, config: RunnableConfig = None) -> str:  # type: ignore[assignment]
    """Search live Lendit listings.
    query: one keyword like 'tent' or 'drill' (empty for all).
    category: one of tools, outdoor, electronics, events (or empty).
    max_price_per_day: optional budget cap in PKR (0 = no cap)."""
    token = (config or {}).get("configurable", {}).get(TOKEN_KEY, "")
    rows = await search_items(token, q=query or None, category_id=SLUG_TO_ID.get(category), limit=15)
    if max_price_per_day:
        rows = [r for r in rows if r["price_per_day"] <= max_price_per_day]
    return json.dumps([{**r, "category": CATEGORIES[r["category_id"]]} for r in rows[:10]])


@tool
def quote(price_per_day: int, deposit: int, days: int) -> str:
    """Total cost of one rental: rent + 10% fee + refundable deposit."""
    days = max(1, min(int(days), 30))
    rent = price_per_day * days
    fee = round(rent * 0.1)
    return json.dumps({"rent": rent, "fee": fee, "deposit": deposit, "total": rent + fee + deposit})


TOOLS = [search_items_tool, quote]


async def agent(state: MessagesState) -> dict:
    from langchain_groq import ChatGroq

    llm = ChatGroq(model=settings().groq_chat_model, api_key=settings().groq_api_key, temperature=0.3).bind_tools(TOOLS)
    history = state["messages"][-20:]  # keep the context window small
    return {"messages": [await llm.ainvoke([SystemMessage(SYSTEM), *history])]}


def build(checkpointer):
    g = StateGraph(MessagesState)
    g.add_node("agent", agent)
    g.add_node("tools", ToolNode(TOOLS))
    g.add_edge(START, "agent")
    g.add_conditional_edges("agent", tools_condition)  # → "tools" or END
    g.add_edge("tools", "agent")
    return g.compile(checkpointer=checkpointer)


def mentioned_items(messages: list, reply: str) -> list[str]:
    """Ids of searched items whose title appears in the final reply → the UI highlights them."""
    seen: dict[str, str] = {}
    for m in messages:
        if getattr(m, "type", "") == "tool" and getattr(m, "name", "") == "search_items_tool":
            try:
                for r in json.loads(m.content):
                    seen[r["title"].lower()] = str(r["id"])
            except (ValueError, KeyError, TypeError):
                pass
    low = reply.lower()
    return [i for t, i in seen.items() if t in low]
