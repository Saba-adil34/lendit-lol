from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    groq_api_key: str = ""
    # Check https://console.groq.com/docs/models — swap these if Groq retires them.
    groq_vision_model: str = "meta-llama/llama-4-scout-17b-16e-instruct"
    groq_chat_model: str = "llama-3.3-70b-versatile"

    supabase_url: str = ""
    supabase_anon_key: str = ""
    # Optional: Postgres connection string (Supabase → Connect → Session pooler).
    # Set it and graph state survives restarts; leave empty to keep it in memory.
    database_url: str = ""

    cors_origins: str = "http://localhost:5173,http://localhost:4173"
    # Local dev only: accept the token "demo" when Supabase isn't configured.
    # Off by default so a deploy that forgets SUPABASE_URL fails closed instead of open.
    allow_demo_auth: bool = False
    requests_per_minute: int = 12

    @property
    def supabase_on(self) -> bool:
        return bool(self.supabase_url and self.supabase_anon_key)


@lru_cache
def settings() -> Settings:
    return Settings()
