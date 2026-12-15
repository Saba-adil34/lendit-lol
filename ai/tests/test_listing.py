"""Offline tests: the LLM is replaced with a fake, everything else is real LangGraph.
Run:  pytest -q"""
import io
import json

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app import main
from app.config import settings
from app.graphs import concierge, listing


def fake_vision(images, hint):
    return listing.VisionResult(
        title="Bosch cordless drill", category="tools", condition="good",
        description="18V cordless drill with two batteries and a charger. Works perfectly.",
        est_new_price_pkr=25000, allowed=True,
    )


@pytest.fixture
def client(monkeypatch):
    settings.cache_clear()
    monkeypatch.setenv("GROQ_API_KEY", "test")
    monkeypatch.setenv("SUPABASE_URL", "")
    monkeypatch.setenv("ALLOW_DEMO_AUTH", "true")
    monkeypatch.setattr(listing, "vision_model", fake_vision)
    with TestClient(main.app) as c:
        yield c
    settings.cache_clear()


def jpeg():
    b = io.BytesIO()
    Image.new("RGB", (1200, 900), "green").save(b, "JPEG")
    return b.getvalue()


H = {"Authorization": "Bearer demo"}


def test_draft_pauses_then_resumes(client):
    r = client.post("/listing/draft", headers=H, files=[("photos", ("a.jpg", jpeg(), "image/jpeg"))], data={"hint": "drill"})
    assert r.status_code == 200, r.text
    body = r.json()
    d = body["draft"]
    assert d["category"] == "tools" and d["price_per_day"] >= 100 and d["deposit"] >= d["price_per_day"]
    assert "similar listings" in d["reasoning"]

    # human edits → resume past interrupt() → validate node
    r2 = client.post(f"/listing/{body['thread_id']}/approve", headers=H, json={"price_per_day": 99999, "title": "My drill"})
    assert r2.status_code == 200, r2.text
    out = r2.json()
    assert out["listing"]["title"] == "My drill"
    assert any("3×" in w for w in out["warnings"])

    # a finished thread can't be resumed twice
    assert client.post(f"/listing/{body['thread_id']}/approve", headers=H, json={}).status_code == 409


def test_blocked_item_takes_reject_branch(client, monkeypatch):
    def bad(images, hint):
        v = fake_vision(images, hint)
        return v.model_copy(update={"allowed": False, "block_reason": "Weapons can't be rented."})
    monkeypatch.setattr(listing, "vision_model", bad)
    r = client.post("/listing/draft", headers=H, files=[("photos", ("a.jpg", jpeg(), "image/jpeg"))])
    assert r.status_code == 422 and "Weapons" in r.text


def test_bad_edits_do_not_crash(client):
    r = client.post("/listing/draft", headers=H, files=[("photos", ("a.jpg", jpeg(), "image/jpeg"))])
    tid = r.json()["thread_id"]
    r2 = client.post(f"/listing/{tid}/approve", headers=H, json={"price_per_day": "abc", "deposit": 10**12, "category": ["x"]})
    assert r2.status_code == 200, r2.text
    out = r2.json()["listing"]
    assert out["price_per_day"] == r.json()["draft"]["price_per_day"]
    assert out["deposit"] == 5_000_000 and out["category"] == "tools"


def test_token_not_persisted_in_checkpoints(client):
    r = client.post("/listing/draft", headers=H, files=[("photos", ("a.jpg", jpeg(), "image/jpeg"))])
    snap = main.G["listing"].get_state({"configurable": {"thread_id": r.json()["thread_id"]}})
    assert "demo" not in [str(v) for v in snap.metadata.values()]


def test_only_demo_token_accepted_in_demo_mode(client):
    assert client.post("/concierge", headers={"Authorization": "Bearer anything"}, json={"message": "hi"}).status_code == 401


def test_demo_auth_off_by_default(monkeypatch):
    settings.cache_clear()
    monkeypatch.delenv("ALLOW_DEMO_AUTH", raising=False)
    try:
        assert settings().allow_demo_auth is False
    finally:
        settings.cache_clear()


def test_other_users_cannot_touch_thread(client):
    assert client.post("/listing/someoneelse:123/approve", headers=H, json={}).status_code == 404


@pytest.mark.anyio
async def test_concierge_tools():
    rows = json.loads(await concierge.search_items_tool.ainvoke({"query": "tent", "category": "outdoor"}))
    assert any(r["title"] == "Four-person tent" for r in rows)
    q = json.loads(concierge.quote.invoke({"price_per_day": 540, "deposit": 3100, "days": 3}))
    assert q == {"rent": 1620, "fee": 162, "deposit": 3100, "total": 4882}


def test_concierge_graph_compiles():
    from langgraph.checkpoint.memory import InMemorySaver
    g = concierge.build(InMemorySaver())
    assert set(g.get_graph().nodes) >= {"agent", "tools"}


@pytest.fixture
def anyio_backend():
    return "asyncio"
