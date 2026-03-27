"""
Agents Launchpad — Core Configuration
────────────────────────────────────────
Loads settings from environment via pydantic-settings.

IMPORTANT: For list fields (like ALLOWED_ORIGINS), we use `str` type
and parse manually. pydantic-settings v2 tries to JSON-parse list[str]
fields, which fails on comma-separated env values like:
  ALLOWED_ORIGINS=http://localhost:3000,http://localhost:8000

Solution: store as str, expose a property that splits on comma.
"""

from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
    )

    # ── App ──────────────────────────────────────────────
    APP_NAME: str = "Agents Launchpad"
    APP_VERSION: str = "0.1.0"
    DEBUG: bool = False
    API_PREFIX: str = "/api/v1"

    # Stored as comma-separated string to avoid pydantic-settings JSON parsing issue.
    # Access via settings.cors_origins property.
    # Include .local hosts so dashboards at http://agents-launchpad.local:3000 work when the
    # API is reached at http://localhost:8000 (cross-origin; each host must be listed).
    ALLOWED_ORIGINS: str = (
        "http://localhost:3000,http://localhost:8000,"
        "http://127.0.0.1:3000,http://127.0.0.1:8000,"
        "http://agents-launchpad.local:3000,http://agents-launchpad.local:8000"
    )

    @property
    def cors_origins(self) -> list[str]:
        """Parse ALLOWED_ORIGINS into a list."""
        return [o.strip() for o in self.ALLOWED_ORIGINS.split(",") if o.strip()]

    # ── Auth / JWT ───────────────────────────────────────
    SECRET_KEY: str = "CHANGE-ME-BEFORE-DEPLOY"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60

    # ── Database ─────────────────────────────────────────
    DATABASE_URL: str = "sqlite+aiosqlite:///data/openclaw.db"
    DATABASE_ECHO: bool = False

    # ── Docker / Provisioning ────────────────────────────
    DOCKER_SOCKET: str = "/var/run/docker.sock"
    BASE_DOMAIN: str = "localhost"

    # ── Workspace ───────────────────────────────────────
    WORKSPACE_ROOT: str = "/var/lib/openclaw/workspace"

    # ── LLM API Keys ─────────────────────────────────────
    # Read from .env or environment. Passed to Gateway containers.
    # Only providers with configured keys are available for agent presets.
    ANTHROPIC_API_KEY: str = ""
    OPENAI_API_KEY: str = ""
    GOOGLE_API_KEY: str = ""

    @field_validator("ANTHROPIC_API_KEY", "OPENAI_API_KEY", "GOOGLE_API_KEY", mode="before")
    @classmethod
    def strip_llm_keys(cls, v: object) -> str:
        if v is None:
            return ""
        return str(v).strip()

    @property
    def configured_providers(self) -> list[str]:
        """Return list of providers that have API keys configured."""
        providers = []
        if self.ANTHROPIC_API_KEY:
            providers.append("anthropic")
        if self.OPENAI_API_KEY:
            providers.append("openai")
        if self.GOOGLE_API_KEY:
            providers.append("google")
        return providers

    @property
    def llm_env_vars(self) -> dict[str, str]:
        """Return env vars dict to pass to Gateway containers."""
        env = {}
        if self.ANTHROPIC_API_KEY:
            env["ANTHROPIC_API_KEY"] = self.ANTHROPIC_API_KEY
        if self.OPENAI_API_KEY:
            env["OPENAI_API_KEY"] = self.OPENAI_API_KEY
        if self.GOOGLE_API_KEY:
            env["GOOGLE_API_KEY"] = self.GOOGLE_API_KEY
        return env

    # ── Limits ──────────────────────────────────────────
    MAX_GATEWAYS: int = 20
    DEFAULT_CPU_LIMIT: str = "2.0"
    DEFAULT_MEM_LIMIT: str = "1024m"


@lru_cache
def get_settings() -> Settings:
    return Settings()
