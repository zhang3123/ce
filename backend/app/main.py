"""FastAPI application exposing the assistant API and serving the task pane."""

from __future__ import annotations

import os
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .config import get_settings
from .prompts import build_messages
from .providers import ProviderError, get_provider
from .schemas import (
    ChatRequest,
    ChatResponse,
    ConfigResponse,
    ProcessRequest,
    ProcessResponse,
)

app = FastAPI(title="AI Office Assistant", version="0.1.0")

# Allow the task pane (served from any Office host origin) to call the API.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

FRONTEND_DIR = Path(
    os.environ.get("FRONTEND_DIR", Path(__file__).resolve().parents[2] / "frontend")
)

ACTIONS = [
    "polish",
    "rewrite",
    "translate",
    "summarize",
    "continue",
    "proofread",
    "excel_formula",
    "ppt_outline",
]


@app.get("/api/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/config", response_model=ConfigResponse)
async def config() -> ConfigResponse:
    settings = get_settings()
    return ConfigResponse(
        provider=settings.provider,
        model=settings.model,
        is_mock=settings.provider == "mock",
        actions=ACTIONS,
    )


@app.post("/api/process", response_model=ProcessResponse)
async def process(req: ProcessRequest) -> ProcessResponse:
    settings = get_settings()
    provider = get_provider(settings)
    messages = build_messages(req.action, req.text, req.options)
    try:
        result = await provider.complete(messages, action=req.action)
    except ProviderError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return ProcessResponse(
        action=req.action,
        result=result,
        provider=settings.provider,
        model=settings.model,
    )


@app.post("/api/chat", response_model=ChatResponse)
async def chat(req: ChatRequest) -> ChatResponse:
    settings = get_settings()
    provider = get_provider(settings)
    try:
        reply = await provider.complete(req.messages, action=None)
    except ProviderError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return ChatResponse(reply=reply, provider=settings.provider, model=settings.model)


# --- Static frontend (task pane + standalone demo) ---------------------------
if FRONTEND_DIR.is_dir():

    @app.get("/")
    async def index() -> FileResponse:
        return FileResponse(FRONTEND_DIR / "taskpane.html")

    app.mount("/", StaticFiles(directory=str(FRONTEND_DIR)), name="frontend")
