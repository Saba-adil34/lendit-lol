"""Talks to Supabase *as the signed-in user* (their JWT), so RLS still applies.
No service-role key lives in this service."""

from __future__ import annotations

import time
from collections import defaultdict, deque

import httpx
from fastapi import Header, HTTPException

from .config import settings

CATEGORIES = {1: "tools", 2: "outdoor", 3: "electronics", 4: "events"}
SLUG_TO_ID = {v: k for k, v in CATEGORIES.items()}

# Config key for the user's JWT. LangGraph copies plain string `configurable` values into
# checkpoint metadata (persisted in Postgres); keys starting with "__" are skipped.
TOKEN_KEY = "__lendit_token"

# Same 40 demo items as web/src/lib/demo.ts (ids match), used when Supabase isn't configured.
_NAMES = {
    1: ["Cordless drill", "Extension ladder", "Tile cutter", "Pressure washer", "Angle grinder", "Power generator", "Circular saw", "Wet vacuum", "Paint sprayer", "Jigsaw"],
    2: ["Four-person tent", "Sleeping bag", "Camp stove", "Cooler box", "Hiking pack", "Gazebo", "Hammock", "Lantern set", "Kayak paddle", "Fire pit"],
    3: ["DSLR kit", "Projector", "Bluetooth speaker", "Drone", "Tripod", "Ring light", "Action cam", "Mixer deck", "Gimbal", "Mic set"],
    4: ["Folding table set", "Chair pack", "Steam cleaner", "Party tent", "Popcorn machine", "String lights", "Karaoke set", "Carpet cleaner", "Fog machine", "Buffet warmers"],
}
_AREAS = ["F-7", "G-11", "DHA", "Bahria"]
DEMO_ITEMS = [
    {
        "id": f"demo-{(c - 1) * 10 + i}", "category_id": c, "title": t,
        "price_per_day": 300 + ((i * 7 + (c - 1) * 3) % 9) * 120,
        "deposit": 1500 + ((i * 5 + (c - 1)) % 6) * 800,
        "area": _AREAS[(i + c - 1) % 4],
    }
    for c, names in _NAMES.items()
    for i, t in enumerate(names)
]


async def current_user(authorization: str = Header(default="")) -> dict:
    """FastAPI dependency: validates the Supabase access token and returns {id, token}."""
    s = settings()
    token = authorization.removeprefix("Bearer ").strip()
    if not token:
        raise HTTPException(401, "Missing token")
    if not s.supabase_on:
        if s.allow_demo_auth and token == "demo":
            return {"id": "demo", "token": token}
        if s.allow_demo_auth:
            raise HTTPException(401, "Invalid or expired session")
        raise HTTPException(500, "Supabase not configured")
    async with httpx.AsyncClient(timeout=8) as c:
        r = await c.get(f"{s.supabase_url}/auth/v1/user", headers={"apikey": s.supabase_anon_key, "Authorization": f"Bearer {token}"})
    if r.status_code != 200:
        raise HTTPException(401, "Invalid or expired session")
    uid = (r.json() or {}).get("id")
    if not uid:
        raise HTTPException(401, "Invalid or expired session")
    return {"id": uid, "token": token}


_hits: dict[str, deque] = defaultdict(deque)


def rate_limit(user_id: str) -> None:
    """Tiny per-user limiter so nobody burns your Groq quota. Swap for Redis if you scale."""
    q, now = _hits[user_id], time.time()
    while q and now - q[0] > 60:
        q.popleft()
    if len(q) >= settings().requests_per_minute:
        raise HTTPException(429, "Slow down a little and try again in a minute")
    q.append(now)


async def search_items(token: str, q: str | None = None, category_id: int | None = None, limit: int = 20) -> list[dict]:
    s = settings()
    if not s.supabase_on:
        ql = (q or "").lower()
        hits = [i for i in DEMO_ITEMS if (not category_id or i["category_id"] == category_id) and (not ql or any(w in i["title"].lower() for w in ql.split()))]
        return hits[:limit]
    headers = {"apikey": s.supabase_anon_key, "Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    async with httpx.AsyncClient(timeout=8) as c:
        r = await c.post(f"{s.supabase_url}/rest/v1/rpc/search_items", headers=headers, json={"p_category": category_id, "p_q": q, "p_limit": limit})
    r.raise_for_status()
    return [
        {k: row[k] for k in ("id", "category_id", "title", "price_per_day", "deposit", "area")}
        for row in r.json()
    ]
