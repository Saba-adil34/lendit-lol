"""
LISTING ASSISTANT: your first LangGraph.

    START → analyze_photos ─┬─(allowed)──→ find_comparables → suggest_price → human_review ⏸ → validate → END
                            └─(blocked)──→ reject → END

Concepts this file teaches:
  • State           a TypedDict every node reads from and returns partial updates to
  • Nodes           plain (async) functions; some call an LLM, some are pure Python
  • Conditional edge route_after_analyze() picks the next node from state
  • interrupt()     pauses the run and hands the draft to a human; the API resumes it
                    later with Command(resume=edits) on the same thread_id
  • Checkpointer    stores state between the two HTTP calls (memory or Postgres)
  • RunnableConfig  per-run secrets (the user's JWT) travel in config, NOT in state,
                    so they never get written to the checkpoint store
"""

from __future__ import annotations

import statistics
from typing import Literal, TypedDict

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_core.runnables import RunnableConfig
from langgraph.graph import END, START, StateGraph
from langgraph.types import interrupt
from pydantic import BaseModel, Field

from ..config import settings
from ..data import CATEGORIES, SLUG_TO_ID, TOKEN_KEY, search_items


# ---------------------------------------------------------------- state
class ListingState(TypedDict, total=False):
    images: list[str]        # data: URLs, already resized
    hint: str                # whatever the owner typed in the title box
    vision: dict             # what the model saw
    comparables: list[dict]  # similar live listings
    draft: dict              # what we propose
    final: dict              # after the human edits + validation
    warnings: list[str]
    rejected: str


# ---------------------------------------------------------------- LLM output schema
class VisionResult(BaseModel):
    title: str = Field(description="Short marketplace title, 2-5 words, e.g. 'Bosch cordless drill'")
    category: Literal["tools", "outdoor", "electronics", "events"]
    condition: Literal["like new", "good", "fair", "worn"]
    description: str = Field(description="2-3 friendly sentences: what it is, what's included, condition. No prices.")
    est_new_price_pkr: int = Field(description="Rough price to buy this new in Pakistan, in PKR")
    allowed: bool = Field(description="False if the item is a weapon, drug, alcohol, medicine, a live animal, or anything illegal to rent in Pakistan")
    block_reason: str = Field(default="", description="Why it is not allowed, empty if allowed")


SYSTEM = (
    "You help people list items on Lendit, a peer-to-peer rental marketplace in Islamabad, Pakistan. "
    "Look at the photos and describe the item honestly. Never invent brand names you cannot see. "
    "Prices are in Pakistani rupees."
)


def vision_model(images: list[str], hint: str) -> VisionResult:
    """Isolated so tests can swap it for a fake (see tests/test_listing.py)."""
    from langchain_groq import ChatGroq

    llm = ChatGroq(model=settings().groq_vision_model, api_key=settings().groq_api_key, temperature=0.2)
    content: list = [{"type": "text", "text": f"Owner's hint: {hint or '(none)'}. Describe the item for a rental listing."}]
    content += [{"type": "image_url", "image_url": {"url": u}} for u in images[:3]]
    return llm.with_structured_output(VisionResult).invoke([SystemMessage(SYSTEM), HumanMessage(content=content)])


# ---------------------------------------------------------------- nodes
def analyze_photos(state: ListingState) -> ListingState:
    v = vision_model(state["images"], state.get("hint", ""))
    # Images are big; drop them from state once used so the checkpoint stays small.
    return {"vision": v.model_dump(), "images": []}


def route_after_analyze(state: ListingState) -> Literal["find_comparables", "reject"]:
    return "find_comparables" if state["vision"]["allowed"] else "reject"


def reject(state: ListingState) -> ListingState:
    return {"rejected": state["vision"].get("block_reason") or "This item can’t be listed on Lendit."}


async def find_comparables(state: ListingState, config: RunnableConfig) -> ListingState:
    token = config["configurable"].get(TOKEN_KEY, "")
    v = state["vision"]
    cat = SLUG_TO_ID[v["category"]]
    keyword = v["title"].split()[-1]  # "Bosch cordless drill" → "drill"
    rows = await search_items(token, q=keyword, category_id=cat, limit=20)
    if len(rows) < 3:  # not enough exact matches → fall back to the whole category
        rows = await search_items(token, category_id=cat, limit=40)
    return {"comparables": rows}


def suggest_price(state: ListingState) -> ListingState:
    """Pure Python on purpose: deterministic money maths, explainable, testable."""
    v, comps = state["vision"], state.get("comparables", [])
    new_price = max(1000, v["est_new_price_pkr"])
    wear = {"like new": 1.0, "good": 0.85, "fair": 0.7, "worn": 0.55}[v["condition"]]
    by_value = new_price * 0.03 * wear  # ~3% of new value per day
    if comps:
        med = statistics.median(c["price_per_day"] for c in comps)
        price = 0.5 * med + 0.5 * by_value
        why = f"Based on {len(comps)} similar listings (median Rs {round(med):,}/day) and an estimated new price of Rs {new_price:,}."
    else:
        price = by_value
        why = f"No similar listings yet, so priced at about 3% of the estimated new price (Rs {new_price:,})."
    price = int(round(max(100, min(price, 20000)) / 10) * 10)
    deposit = int(round(new_price * 0.25 / 100) * 100)  # 25% of value, her design said 20–30%
    deposit = min(max(deposit, price), DEPOSIT_MAX)
    return {
        "draft": {
            "title": v["title"], "category": v["category"], "description": v["description"],
            "condition": v["condition"], "price_per_day": price, "deposit": deposit,
            "reasoning": why,
        }
    }


EDITABLE = {"title", "description", "category", "price_per_day", "deposit", "area"}
# Same bounds as the items table checks in supabase/migrations.
PRICE_MIN, PRICE_MAX, DEPOSIT_MAX = 50, 500_000, 5_000_000


def _int(value, fallback: int, lo: int, hi: int) -> int:
    try:
        n = int(float(value))
    except (TypeError, ValueError, OverflowError):
        n = fallback
    return max(lo, min(n, hi))


def human_review(state: ListingState) -> ListingState:
    # ⏸ Execution stops here. The value passed to interrupt() is surfaced to the API caller.
    # When the API calls graph.invoke(Command(resume=edits)), interrupt() returns `edits`.
    edits = interrupt({"draft": state["draft"]})
    draft = state["draft"]
    clean = {k: v for k, v in (edits if isinstance(edits, dict) else {}).items() if k in EDITABLE}
    # a bad number in the edits keeps the suggested value instead of crashing validate
    for k, hi in (("price_per_day", PRICE_MAX), ("deposit", DEPOSIT_MAX)):
        if k in clean:
            clean[k] = _int(clean[k], int(draft[k]), 0 if k == "deposit" else PRICE_MIN, hi)
    return {"draft": {**state["draft"], **clean}}


def validate(state: ListingState) -> ListingState:
    d, comps, warn = dict(state["draft"]), state.get("comparables", []), []
    d["title"] = " ".join(str(d.get("title") or "").split())[:80]
    d["description"] = str(d.get("description") or "").strip()[:2000]
    if "area" in d:
        d["area"] = " ".join(str(d["area"] or "").split())[:60]
    d["price_per_day"] = _int(d.get("price_per_day"), PRICE_MIN, PRICE_MIN, PRICE_MAX)
    d["deposit"] = _int(d.get("deposit"), 0, 0, DEPOSIT_MAX)
    if not isinstance(d.get("category"), str) or d["category"] not in SLUG_TO_ID:
        d["category"] = state["vision"]["category"]
    if len(d["title"]) < 3:
        warn.append("Title is very short.")
    if comps:
        med = statistics.median(c["price_per_day"] for c in comps)
        if d["price_per_day"] > med * 3:
            warn.append(f"Price is over 3× similar items (median Rs {round(med):,}/day). Renters may skip it.")
        if d["price_per_day"] < med * 0.3:
            warn.append(f"Price is far below similar items (median Rs {round(med):,}/day).")
    if d["deposit"] < d["price_per_day"]:
        warn.append("Deposit is lower than one day’s rent. Owners usually ask 20–30% of the item’s value.")
    if len(d["description"]) < 20:
        warn.append("Add a little more description: condition, what’s included, pickup notes.")
    return {"final": d, "warnings": warn}


# ---------------------------------------------------------------- graph
def build(checkpointer):
    g = StateGraph(ListingState)
    g.add_node("analyze_photos", analyze_photos)
    g.add_node("reject", reject)
    g.add_node("find_comparables", find_comparables)
    g.add_node("suggest_price", suggest_price)
    g.add_node("human_review", human_review)
    g.add_node("validate", validate)

    g.add_edge(START, "analyze_photos")
    g.add_conditional_edges("analyze_photos", route_after_analyze)
    g.add_edge("reject", END)
    g.add_edge("find_comparables", "suggest_price")
    g.add_edge("suggest_price", "human_review")
    g.add_edge("human_review", "validate")
    g.add_edge("validate", END)
    return g.compile(checkpointer=checkpointer)


__all__ = ["build", "ListingState", "VisionResult", "CATEGORIES"]
