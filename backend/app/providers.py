"""LLM provider abstraction.

A single OpenAI-compatible client covers OpenAI / DeepSeek / Tongyi / Kimi.
A MockProvider produces deterministic, offline-friendly output so the whole
app is runnable and testable without any API key.
"""

from __future__ import annotations

import textwrap

import httpx

from .config import Settings
from .schemas import ChatMessage


class ProviderError(RuntimeError):
    pass


class BaseProvider:
    name = "base"

    async def complete(self, messages: list[ChatMessage], *, action: str | None = None) -> str:
        raise NotImplementedError


class OpenAICompatibleProvider(BaseProvider):
    """Works with any OpenAI-compatible /chat/completions endpoint."""

    def __init__(self, settings: Settings):
        self.name = settings.provider
        self._settings = settings

    async def complete(self, messages: list[ChatMessage], *, action: str | None = None) -> str:
        url = self._settings.base_url.rstrip("/") + "/chat/completions"
        payload = {
            "model": self._settings.model,
            "messages": [m.model_dump() for m in messages],
            "temperature": self._settings.temperature,
        }
        headers = {"Authorization": f"Bearer {self._settings.api_key}"}
        try:
            async with httpx.AsyncClient(timeout=self._settings.request_timeout) as client:
                resp = await client.post(url, json=payload, headers=headers)
                resp.raise_for_status()
                data = resp.json()
        except httpx.HTTPStatusError as exc:
            raise ProviderError(
                f"上游模型返回错误 {exc.response.status_code}: {exc.response.text[:200]}"
            ) from exc
        except httpx.HTTPError as exc:
            raise ProviderError(f"调用模型失败: {exc}") from exc

        try:
            return data["choices"][0]["message"]["content"].strip()
        except (KeyError, IndexError, TypeError) as exc:
            raise ProviderError(f"模型响应格式异常: {data}") from exc


class MockProvider(BaseProvider):
    """Deterministic stand-in used when no API key is configured.

    It returns plausible, action-aware text so the UI and end-to-end flow can
    be demonstrated without any external service.
    """

    name = "mock"

    async def complete(self, messages: list[ChatMessage], *, action: str | None = None) -> str:
        user_text = next(
            (m.content for m in reversed(messages) if m.role == "user"), ""
        ).strip()
        snippet = textwrap.shorten(user_text, width=80, placeholder="…")

        if action == "polish":
            return f"【润色示例】{user_text}(已优化用词与语句衔接)"
        if action == "rewrite":
            return f"【改写示例】换一种说法:{user_text}"
        if action == "translate":
            return f"[Mock translation] {user_text}"
        if action == "summarize":
            return "【总结示例】\n- 核心观点一\n- 核心观点二\n- 关键结论"
        if action == "continue":
            return f"{user_text} ……(续写示例)接下来,内容顺着上文自然展开。"
        if action == "proofread":
            return f"修正后:\n{user_text}\n\n改动说明:\n- 示例:统一了标点\n- 示例:修正了一处错别字"
        if action == "excel_formula":
            return "```\n=SUMIF(A:A, \"条件\", B:B)\n```\n说明:按条件对 B 列求和(mock 示例)。"
        if action == "ppt_outline":
            return (
                f"# {snippet or '主题'}\n\n"
                "1. 标题页\n2. 目录\n3. 背景与现状\n   - 要点 A\n   - 要点 B\n"
                "4. 核心方案\n   - 要点 A\n   - 要点 B\n5. 总结与展望\n（mock 示例大纲）"
            )
        if action is None:  # chat
            return f"(mock 回复)你说的是:「{snippet}」。配置真实模型后这里会返回 AI 的回答。"
        return f"(mock) {snippet}"


def get_provider(settings: Settings) -> BaseProvider:
    if settings.provider == "mock":
        return MockProvider()
    return OpenAICompatibleProvider(settings)
