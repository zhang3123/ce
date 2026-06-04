"""Runtime configuration loaded from environment variables.

The assistant talks to any OpenAI-compatible chat-completions endpoint, so the
same code path works for OpenAI, DeepSeek, Tongyi (Qwen), Kimi (Moonshot), etc.
When no API key is configured the backend falls back to a deterministic mock
provider so the whole app stays runnable and testable offline.
"""

from __future__ import annotations

from pydantic_settings import BaseSettings, SettingsConfigDict

# Known OpenAI-compatible providers and their default base URLs / models.
PROVIDER_PRESETS: dict[str, dict[str, str]] = {
    "openai": {"base_url": "https://api.openai.com/v1", "model": "gpt-4o-mini"},
    "deepseek": {"base_url": "https://api.deepseek.com/v1", "model": "deepseek-chat"},
    "tongyi": {
        "base_url": "https://dashscope.aliyuncs.com/compatible-mode/v1",
        "model": "qwen-plus",
    },
    "kimi": {"base_url": "https://api.moonshot.cn/v1", "model": "moonshot-v1-8k"},
    "mock": {"base_url": "", "model": "mock"},
}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="AI_", env_file=".env", extra="ignore")

    provider: str = "mock"
    api_key: str = ""
    base_url: str = ""
    model: str = ""
    request_timeout: float = 60.0
    temperature: float = 0.7

    def resolved(self) -> "Settings":
        """Fill base_url/model from the provider preset when not explicitly set.

        If a provider other than 'mock' is selected but no API key is present,
        fall back to the mock provider so the service still works.
        """
        provider = self.provider.lower().strip() or "mock"
        if provider not in PROVIDER_PRESETS:
            provider = "openai"
        if provider != "mock" and not self.api_key:
            provider = "mock"

        preset = PROVIDER_PRESETS[provider]
        return self.model_copy(
            update={
                "provider": provider,
                "base_url": self.base_url or preset["base_url"],
                "model": self.model or preset["model"],
            }
        )


def get_settings() -> Settings:
    return Settings().resolved()
