"""Pydantic request/response models for the API."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

Action = Literal[
    "polish",
    "rewrite",
    "translate",
    "summarize",
    "continue",
    "proofread",
    "excel_formula",
    "ppt_outline",
]


class ProcessRequest(BaseModel):
    action: Action
    text: str = Field(..., min_length=1)
    # Free-form options, e.g. {"target_lang": "English", "tone": "正式"}.
    options: dict[str, str] = Field(default_factory=dict)


class ProcessResponse(BaseModel):
    action: Action
    result: str
    provider: str
    model: str


class ChatMessage(BaseModel):
    role: Literal["system", "user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    messages: list[ChatMessage] = Field(..., min_length=1)


class ChatResponse(BaseModel):
    reply: str
    provider: str
    model: str


class ConfigResponse(BaseModel):
    provider: str
    model: str
    is_mock: bool
    actions: list[str]
