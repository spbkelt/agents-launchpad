"""
Domain Models — Gateway-centric multi-agent orchestration.
─────────────────────────────────────────────────────────────────
Architecture (aligned with OpenClaw native design):
  Gateway  = ONE Docker container = ONE OpenClaw process = MULTIPLE agents
  Agent    = config inside a Gateway (soul.md, agent.md, model, role)

  User    1─┤ owns   ├─N  Gateway
  Gateway 1─┤ hosts  ├─N  Agent
  Agent   1─┤ parent ├─N  Agent       (orchestrator → specialists → executors)
  Agent   1─┤ logs   ├─N  AuditLog
  Agent   1─┤ rates  ├─N  Feedback
  User    1─┤ owns   ├─N  APIKey

Scaling model:
  v0.1 — One Gateway per fleet preset
  v0.2 — Multiple Gateways for workload isolation
  v1.0 — Multi-tenant: each customer owns Gateways
"""

import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    JSON,
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import DeclarativeBase, relationship


class Base(DeclarativeBase):
    pass


class TimestampMixin:
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )


# ── User (single owner) ─────────────────────────────────

class User(TimestampMixin, Base):
    __tablename__ = "users"

    id = Column(Uuid, primary_key=True, default=uuid.uuid4)
    email = Column(String(255), unique=True, nullable=False, index=True)
    hashed_password = Column(String(255), nullable=False)
    full_name = Column(String(255), default="")
    is_active = Column(Boolean, default=True)
    is_admin = Column(Boolean, default=True)

    gateways = relationship("Gateway", back_populates="owner", cascade="all, delete-orphan")
    api_keys = relationship("APIKey", back_populates="owner", cascade="all, delete-orphan")


# ── Gateway (one OpenClaw container with multiple agents) ─

class GatewayStatus:
    PROVISIONING = "provisioning"
    RUNNING = "running"
    STOPPED = "stopped"
    ERROR = "error"


class Gateway(TimestampMixin, Base):
    __tablename__ = "gateways"
    __table_args__ = (
        UniqueConstraint("slug", name="uq_gateway_slug"),
    )

    id = Column(Uuid, primary_key=True, default=uuid.uuid4)
    owner_id = Column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)

    name = Column(String(128), nullable=False)
    slug = Column(String(64), nullable=False, index=True)
    description = Column(Text, default="")
    preset = Column(String(64), nullable=True)        # "starter-fleet", "content-pipeline", etc.

    # Runtime
    status = Column(String(20), default=GatewayStatus.PROVISIONING)
    container_id = Column(String(128), nullable=True)
    endpoint_url = Column(String(512), nullable=True)  # http://localhost:18800/#token=...
    host_port = Column(Integer, nullable=True)
    gateway_token = Column(String(128), nullable=True)

    # Resources
    cpu_limit = Column(String(10), default="2.0")
    mem_limit = Column(String(10), default="1024m")
    env_vars = Column(JSON, default=dict)

    # Relationships
    owner = relationship("User", back_populates="gateways")
    agents = relationship("Agent", back_populates="gateway", cascade="all, delete-orphan")


# ── Agent (config inside a Gateway) ──────────────────────

class AgentRole:
    ORCHESTRATOR = "orchestrator"
    SPECIALIST = "specialist"
    EXECUTOR = "executor"


class Agent(TimestampMixin, Base):
    __tablename__ = "agents"
    __table_args__ = (
        UniqueConstraint("gateway_id", "slug", name="uq_agent_gateway_slug"),
    )

    id = Column(Uuid, primary_key=True, default=uuid.uuid4)
    gateway_id = Column(Uuid, ForeignKey("gateways.id", ondelete="CASCADE"), nullable=False)

    # Identity
    name = Column(String(128), nullable=False)
    slug = Column(String(64), nullable=False, index=True)
    description = Column(Text, default="")
    role = Column(String(20), default=AgentRole.SPECIALIST)
    tags = Column(JSON, default=list)

    # Hierarchy (orchestrator → specialists → executors)
    parent_id = Column(Uuid, ForeignKey("agents.id", ondelete="SET NULL"), nullable=True)
    children = relationship("Agent", backref="parent", remote_side=[id], cascade="all")

    # Configuration (soul.md + agent.md — written to OpenClaw workspace)
    soul_md = Column(Text, default="")
    agent_md = Column(Text, default="")

    # LLM Provider (per-agent override, Gateway has default)
    llm_provider = Column(String(32), default="anthropic")
    llm_model = Column(String(128), default="claude-sonnet-4-20250514")

    # Memory
    memory_enabled = Column(Boolean, default=True)
    shared_memory = Column(Boolean, default=False)

    # Extra
    tools = Column(JSON, default=list)
    token_usage = Column(Integer, default=0)

    # Relationships
    gateway = relationship("Gateway", back_populates="agents")
    audit_logs = relationship("AuditLog", back_populates="agent", cascade="all, delete-orphan")
    feedback = relationship("Feedback", back_populates="agent", cascade="all, delete-orphan")


# ── Feedback ─────────────────────────────────────────────

class Feedback(TimestampMixin, Base):
    __tablename__ = "feedback"

    id = Column(Integer, primary_key=True, autoincrement=True)
    agent_id = Column(Uuid, ForeignKey("agents.id", ondelete="CASCADE"), nullable=False)
    rating = Column(Integer, nullable=False)
    comment = Column(Text, default="")
    task_description = Column(Text, default="")
    output_snapshot = Column(Text, default="")

    agent = relationship("Agent", back_populates="feedback")


# ── API Key ──────────────────────────────────────────────

class APIKey(TimestampMixin, Base):
    __tablename__ = "api_keys"

    id = Column(Uuid, primary_key=True, default=uuid.uuid4)
    owner_id = Column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    key_hash = Column(String(255), nullable=False, unique=True)
    label = Column(String(128), default="default")
    is_active = Column(Boolean, default=True)
    last_used_at = Column(DateTime(timezone=True), nullable=True)

    owner = relationship("User", back_populates="api_keys")


# ── Audit Log ────────────────────────────────────────────

class AuditLog(TimestampMixin, Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    agent_id = Column(Uuid, ForeignKey("agents.id", ondelete="CASCADE"), nullable=False)
    action = Column(String(64), nullable=False)
    detail = Column(Text, default="")
    performed_by = Column(Uuid, nullable=True)

    agent = relationship("Agent", back_populates="audit_logs")


# ── System Settings (singleton) ──────────────────────────

class SystemSettings(TimestampMixin, Base):
    __tablename__ = "system_settings"

    id = Column(Integer, primary_key=True, default=1)

    # Memory
    shared_memory_enabled = Column(Boolean, default=False)

    # LLM provider API keys (direct — no gateway)
    default_llm_provider = Column(String(32), default="anthropic")
    default_llm_model = Column(String(128), default="claude-sonnet-4-20250514")
    anthropic_api_key = Column(String(255), nullable=True)
    openai_api_key = Column(String(255), nullable=True)
    google_api_key = Column(String(255), nullable=True)

    # LLM gateway (disabled by default — future extension)
    llm_gateway_enabled = Column(Boolean, default=False)
    llm_gateway_provider = Column(String(64), nullable=True)   # "openrouter" | "llmgateway" | etc
    llm_gateway_api_key = Column(String(255), nullable=True)

    # Platform
    workspace_root = Column(String(255), default="/var/lib/openclaw/workspace")
    max_agents = Column(Integer, default=50)
