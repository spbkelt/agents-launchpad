"""
Pydantic Schemas — Agent-centric API contracts.
────────────────────────────────────────────────
NOTE: Cron scheduling is handled by OpenClaw CLI natively.
      LLM providers are direct (openai, anthropic, google) — no gateway by default.
"""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field


# ── Auth ─────────────────────────────────────────────────

class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = ""


class UserResponse(BaseModel):
    id: UUID
    email: str
    full_name: str
    is_active: bool
    is_admin: bool
    created_at: datetime
    model_config = {"from_attributes": True}


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


# ── Agent ────────────────────────────────────────────────

class AgentCreate(BaseModel):
    name: str = Field(min_length=2, max_length=128)
    slug: str = Field(min_length=2, max_length=64, pattern=r"^[a-z0-9][a-z0-9\-]*[a-z0-9]$")
    description: str = ""
    role: str = Field(default="specialist", pattern=r"^(orchestrator|specialist|executor)$")
    tags: list[str] = []
    parent_id: UUID | None = None

    # Config
    soul_md: str = ""
    agent_md: str = ""

    # LLM (direct provider — no gateway)
    llm_provider: str = Field(default="anthropic", pattern=r"^(openai|anthropic|google)$")
    llm_model: str = "claude-sonnet-4-20250514"

    # Runtime
    agent_image: str = "agents-gateway:local"
    cpu_limit: str = "1.0"
    mem_limit: str = "512m"
    env_vars: dict = {}
    tools: list[str] = []

    # Memory
    memory_enabled: bool = True
    shared_memory: bool = False


class AgentResponse(BaseModel):
    id: UUID
    owner_id: UUID
    name: str
    slug: str
    description: str
    role: str
    tags: list[str]
    parent_id: UUID | None
    status: str
    agent_image: str
    cpu_limit: str
    mem_limit: str
    endpoint_url: str | None
    output_path: str | None

    # Config
    soul_md: str
    agent_md: str

    # LLM
    llm_provider: str
    llm_model: str

    # Memory
    memory_enabled: bool
    shared_memory: bool
    memory_collection: str | None

    # Meta
    tools: list[str]
    token_usage: int
    created_at: datetime
    updated_at: datetime
    model_config = {"from_attributes": True}


class AgentUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    role: str | None = None
    tags: list[str] | None = None
    parent_id: UUID | None = None
    soul_md: str | None = None
    agent_md: str | None = None
    llm_provider: str | None = None
    llm_model: str | None = None
    cpu_limit: str | None = None
    mem_limit: str | None = None
    env_vars: dict | None = None
    tools: list[str] | None = None
    memory_enabled: bool | None = None
    shared_memory: bool | None = None


class AgentActionRequest(BaseModel):
    action: str = Field(pattern=r"^(start|stop|restart|destroy)$")


class AgentConfigUpdate(BaseModel):
    """Update soul.md and/or agent.md only."""
    soul_md: str | None = None
    agent_md: str | None = None


# ── Agent Communication ──────────────────────────────────

class AgentMessage(BaseModel):
    from_agent: str
    to_agent: str
    task: str
    payload: dict = {}
    priority: int = 0


class AgentMessageResponse(BaseModel):
    delivered: bool
    channel: str
    timestamp: datetime


# ── Feedback ─────────────────────────────────────────────

class FeedbackCreate(BaseModel):
    rating: int = Field(ge=-1, le=5)
    comment: str = ""
    task_description: str = ""
    output_snapshot: str = ""


class FeedbackResponse(BaseModel):
    id: int
    agent_id: UUID
    rating: int
    comment: str
    task_description: str
    created_at: datetime
    model_config = {"from_attributes": True}


# ── System Settings ──────────────────────────────────────

class SystemSettingsResponse(BaseModel):
    shared_memory_enabled: bool
    default_llm_provider: str
    default_llm_model: str
    llm_gateway_enabled: bool
    workspace_root: str
    max_agents: int
    model_config = {"from_attributes": True}


class SystemSettingsUpdate(BaseModel):
    shared_memory_enabled: bool | None = None
    default_llm_provider: str | None = None
    default_llm_model: str | None = None
    anthropic_api_key: str | None = None
    openai_api_key: str | None = None
    google_api_key: str | None = None
    llm_gateway_enabled: bool | None = None
    llm_gateway_provider: str | None = None
    llm_gateway_api_key: str | None = None
    max_agents: int | None = None


# ── API Key ──────────────────────────────────────────────

class APIKeyCreate(BaseModel):
    label: str = "default"


class APIKeyResponse(BaseModel):
    id: UUID
    label: str
    key_prefix: str
    is_active: bool
    created_at: datetime
    model_config = {"from_attributes": True}


class APIKeyCreatedResponse(APIKeyResponse):
    raw_key: str


# ── Audit Log ────────────────────────────────────────────

class AuditLogResponse(BaseModel):
    id: int
    agent_id: UUID
    action: str
    detail: str
    performed_by: UUID | None
    created_at: datetime
    model_config = {"from_attributes": True}


# ── Health ───────────────────────────────────────────────

class HealthResponse(BaseModel):
    status: str = "ok"
    version: str
    db_connected: bool
    redis_connected: bool = False
    qdrant_connected: bool = False
    agents_running: int = 0
