"""Lendit AI service: FastAPI wrapper around two LangGraph graphs."""

from __future__ import annotations

import base64
import io
import uuid
from contextlib import AsyncExitStack, asynccontextmanager

from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from langchain_core.messages import HumanMessage
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import Command
from PIL import Image
from pydantic import BaseModel

from .config import settings
from .data import TOKEN_KEY, current_user, rate_limit
from .graphs import concierge as concierge_graph
from .graphs import listing as listing_graph

G: dict = {}

MAX_PHOTO_BYTES = 8_000_000
MAX_PIXELS = 40_000_000  # ~40 MP; bigger "images" are decompression bombs, not phone photos
Image.MAX_IMAGE_PIXELS = MAX_PIXELS


@asynccontextmanager
async def lifespan(_: FastAPI):
    async with AsyncExitStack() as stack:
        if settings().database_url:
            from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver

            saver = await stack.enter_async_context(AsyncPostgresSaver.from_conn_string(settings().database_url))
            await saver.setup()  # creates checkpoint tables once
        else:
            saver = InMemorySaver()
        G["listing"] = listing_graph.build(saver)
        G["concierge"] = concierge_graph.build(saver)
        yield


app = FastAPI(title="Lendit AI", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings().cors_origins.split(",") if o.strip()],
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)


def _need_groq():
    if not settings().groq_api_key:
        raise HTTPException(503, "GROQ_API_KEY is not set on the AI service")


def _to_data_url(raw: bytes) -> str:
    """Downscale before sending to the model: cheaper, faster, and under Groq's image size limit."""
    try:
        im = Image.open(io.BytesIO(raw))
        if im.width * im.height > MAX_PIXELS:
            raise HTTPException(400, "Photo resolution is too large")
        im.draft("RGB", (768, 768))  # JPEG: decode at reduced size, saves memory
        im = im.convert("RGB")
    except HTTPException:
        raise
    except Exception as e:  # noqa: BLE001  (includes DecompressionBombError)
        raise HTTPException(400, "One of the files isn't an image") from e
    im.thumbnail((768, 768))
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=80)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()


def _cfg(thread_id: str, token: str) -> dict:
    return {"configurable": {"thread_id": thread_id, TOKEN_KEY: token}}


def _owns(thread_id: str, user: dict) -> None:
    if not thread_id.startswith(user["id"] + ":"):
        raise HTTPException(404, "Thread not found")


@app.get("/health")
def health():
    s = settings()
    return {"ok": True, "groq": bool(s.groq_api_key), "supabase": s.supabase_on, "persistent_threads": bool(s.database_url)}


# ---------------------------------------------------------------- listing assistant
@app.post("/listing/draft")
async def listing_draft(photos: list[UploadFile] = File(...), hint: str = Form(""), user: dict = Depends(current_user)):
    _need_groq()
    rate_limit(user["id"])
    if not 1 <= len(photos) <= 3:
        raise HTTPException(400, "Send 1 to 3 photos")
    images = []
    for p in photos:
        raw = await p.read(MAX_PHOTO_BYTES + 1)  # never pull more than the limit into memory
        if len(raw) > MAX_PHOTO_BYTES:
            raise HTTPException(400, "Max 8MB per photo")
        images.append(_to_data_url(raw))

    thread_id = f"{user['id']}:{uuid.uuid4()}"
    cfg = _cfg(thread_id, user["token"])
    await G["listing"].ainvoke({"images": images, "hint": hint[:120]}, cfg)
    snap = await G["listing"].aget_state(cfg)
    if snap.values.get("rejected"):
        raise HTTPException(422, snap.values["rejected"])
    if not snap.next:  # should be paused at human_review
        raise HTTPException(500, "Graph didn't pause for review")
    return {"thread_id": thread_id, "draft": snap.values["draft"]}


@app.post("/listing/{thread_id}/approve")
async def listing_approve(thread_id: str, edits: dict, user: dict = Depends(current_user)):
    _owns(thread_id, user)
    cfg = _cfg(thread_id, user["token"])
    snap = await G["listing"].aget_state(cfg)
    if "human_review" not in (snap.next or ()):
        raise HTTPException(409, "This draft was already finished")
    out = await G["listing"].ainvoke(Command(resume=edits), cfg)
    return {"listing": out["final"], "warnings": out.get("warnings", [])}


# ---------------------------------------------------------------- concierge
class Ask(BaseModel):
    message: str
    thread_id: str | None = None


@app.post("/concierge")
async def concierge(body: Ask, user: dict = Depends(current_user)):
    _need_groq()
    rate_limit(user["id"])
    msg = body.message.strip()[:500]
    if not msg:
        raise HTTPException(400, "Empty message")
    thread_id = body.thread_id or f"{user['id']}:{uuid.uuid4()}"
    _owns(thread_id, user)
    out = await G["concierge"].ainvoke({"messages": [HumanMessage(msg)]}, _cfg(thread_id, user["token"]))
    reply = out["messages"][-1].content
    return {"thread_id": thread_id, "reply": reply, "item_ids": concierge_graph.mentioned_items(out["messages"], reply)}
