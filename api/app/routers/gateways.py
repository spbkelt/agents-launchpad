"""
Gateway Router — Deploy and manage OpenClaw Gateway containers.
───────────────────────────────────────────────────────────────
Each Gateway runs one OpenClaw process with multiple agents inside.
"""

import json
import logging
import os
from datetime import datetime
from pathlib import Path
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import Agent, AuditLog, Gateway, GatewayStatus
from app.services.provisioning import GatewayProvisioningService

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/gateways", tags=["gateways"], redirect_slashes=False)
provisioner = GatewayProvisioningService()


# ── Schemas ──────────────────────────────────────────────

class AgentSpec(BaseModel):
    name: str
    slug: str = Field(pattern=r"^[a-z0-9][a-z0-9\-]*[a-z0-9]$")
    role: str = Field(default="specialist", pattern=r"^(orchestrator|specialist|executor)$")
    description: str = ""
    tags: list[str] = []
    soul_md: str = ""
    agent_md: str = ""
    llm_provider: str = Field(default="anthropic", pattern=r"^(openai|anthropic|google)$")
    llm_model: str = "claude-sonnet-4-20250514"
    parent_slug: str | None = None


class GatewayCreate(BaseModel):
    name: str = Field(min_length=2, max_length=128)
    slug: str = Field(min_length=2, max_length=64, pattern=r"^[a-z0-9][a-z0-9\-]*[a-z0-9]$")
    description: str = ""
    preset: str | None = None
    cpu_limit: str = "2.0"
    mem_limit: str = "1024m"
    env_vars: dict = {}
    agents: list[AgentSpec]


class GatewayAction(BaseModel):
    action: str = Field(pattern=r"^(start|stop|restart|destroy)$")


class GatewayResponse(BaseModel):
    id: UUID
    owner_id: UUID
    name: str
    slug: str
    description: str
    preset: str | None
    status: str
    endpoint_url: str | None
    host_port: int | None
    cpu_limit: str
    mem_limit: str
    agents: list[dict]
    created_at: str
    updated_at: str

    model_config = {"from_attributes": True}


def _gw_to_response(gw: Gateway) -> dict:
    return {
        "id": str(gw.id),
        "owner_id": str(gw.owner_id),
        "name": gw.name,
        "slug": gw.slug,
        "description": gw.description,
        "preset": gw.preset,
        "status": gw.status,
        "endpoint_url": gw.endpoint_url,
        "host_port": gw.host_port,
        "cpu_limit": gw.cpu_limit,
        "mem_limit": gw.mem_limit,
        "agents": [
            {
                "id": str(a.id),
                "name": a.name,
                "slug": a.slug,
                "role": a.role,
                "description": a.description,
                "tags": a.tags or [],
                "llm_provider": a.llm_provider,
                "llm_model": a.llm_model,
                "soul_md": a.soul_md,
                "agent_md": a.agent_md,
            }
            for a in (gw.agents or [])
        ],
        "created_at": gw.created_at.isoformat() if gw.created_at else "",
        "updated_at": gw.updated_at.isoformat() if gw.updated_at else "",
    }


# ── Endpoints ────────────────────────────────────────────

@router.get("")
async def list_gateways(
    current: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Gateway)
        .where(Gateway.owner_id == UUID(current["user_id"]))
        .options(selectinload(Gateway.agents))
    )
    gateways = result.scalars().all()
    return [_gw_to_response(gw) for gw in gateways]


@router.post("", status_code=201)
async def deploy_gateway(
    body: GatewayCreate,
    current: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    user_id = current["user_id"]

    # Check slug uniqueness
    existing = await db.execute(select(Gateway).where(Gateway.slug == body.slug))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail=f"Gateway '{body.slug}' already exists")

    # Validate LLM providers — all agents must use a configured provider
    from app.core.config import get_settings as _get_settings
    _settings = _get_settings()
    configured = set(_settings.configured_providers)
    if not configured:
        raise HTTPException(
            status_code=400,
            detail=(
                "No LLM API keys configured. "
                "Add ANTHROPIC_API_KEY, OPENAI_API_KEY, or GOOGLE_API_KEY to .env and restart."
            ),
        )
    for spec in body.agents:
        if spec.llm_provider not in configured:
            raise HTTPException(
                status_code=400,
                detail=f"Agent '{spec.name}' uses provider '{spec.llm_provider}' but no API key is configured for it. "
                       f"Configured providers: {', '.join(configured)}",
            )

    # Assign port
    from sqlalchemy import func as sa_func
    count = await db.execute(select(sa_func.count()).select_from(Gateway))
    host_port = 18800 + (count.scalar() or 0)

    # Create Gateway record
    gw = Gateway(
        owner_id=UUID(user_id),
        name=body.name,
        slug=body.slug,
        description=body.description,
        preset=body.preset,
        status=GatewayStatus.PROVISIONING,
        host_port=host_port,
        cpu_limit=body.cpu_limit,
        mem_limit=body.mem_limit,
        env_vars=body.env_vars,
    )
    db.add(gw)
    await db.flush()
    await db.refresh(gw)

    # Create Agent records (metadata — not containers)
    agent_id_map = {}
    for spec in body.agents:
        agent = Agent(
            gateway_id=gw.id,
            name=spec.name,
            slug=spec.slug,
            role=spec.role,
            description=spec.description,
            tags=spec.tags,
            soul_md=spec.soul_md,
            agent_md=spec.agent_md,
            llm_provider=spec.llm_provider,
            llm_model=spec.llm_model,
        )
        db.add(agent)
        await db.flush()
        await db.refresh(agent)
        agent_id_map[spec.slug] = agent

    # Set parent_id for child agents
    for spec in body.agents:
        if spec.parent_slug and spec.parent_slug in agent_id_map:
            agent_id_map[spec.slug].parent_id = agent_id_map[spec.parent_slug].id

    # Provision the Gateway container
    agent_configs = [
        {
            "slug": spec.slug,
            "name": spec.name,
            "role": spec.role,
            "soul_md": spec.soul_md,
            "agent_md": spec.agent_md,
            "llm_provider": spec.llm_provider,
            "llm_model": spec.llm_model,
        }
        for spec in body.agents
    ]

    result = await provisioner.provision(
        gateway_slug=body.slug,
        agents=agent_configs,
        cpu=body.cpu_limit,
        mem=body.mem_limit,
        host_port=host_port,
        env_vars=body.env_vars,
    )

    gw.status = GatewayStatus.RUNNING if result["ok"] else GatewayStatus.ERROR
    gw.endpoint_url = result.get("url")
    gw.container_id = result.get("container_id")
    gw.gateway_token = result.get("gateway_token")

    # Audit
    db.add(AuditLog(
        agent_id=list(agent_id_map.values())[0].id if agent_id_map else None,
        action="gateway.provisioned",
        detail=json.dumps({"gateway": body.slug, "agents": [s.slug for s in body.agents], "ok": result["ok"]}),
        performed_by=UUID(user_id),
    ))

    await db.commit()

    # Reload with agents
    result_gw = await db.execute(
        select(Gateway).where(Gateway.id == gw.id).options(selectinload(Gateway.agents))
    )
    return _gw_to_response(result_gw.scalar_one())


@router.get("/{gateway_id}")
async def get_gateway(
    gateway_id: UUID,
    current: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Gateway).where(Gateway.id == gateway_id).options(selectinload(Gateway.agents))
    )
    gw = result.scalar_one_or_none()
    if not gw:
        raise HTTPException(status_code=404, detail="Gateway not found")
    return _gw_to_response(gw)


@router.post("/{gateway_id}/action")
async def gateway_action(
    gateway_id: UUID,
    body: GatewayAction,
    current: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Gateway).where(Gateway.id == gateway_id))
    gw = result.scalar_one_or_none()
    if not gw:
        raise HTTPException(status_code=404, detail="Gateway not found")

    actions = {
        "start": provisioner.start,
        "stop": provisioner.stop,
        "restart": provisioner.restart,
        "destroy": provisioner.destroy,
    }
    action_result = await actions[body.action](gw.slug)

    if body.action == "destroy":
        await db.delete(gw)
        await db.commit()
        return {"ok": True, "status": "destroyed"}

    status_map = {"start": GatewayStatus.RUNNING, "stop": GatewayStatus.STOPPED, "restart": GatewayStatus.RUNNING}
    gw.status = status_map.get(body.action, gw.status) if action_result["ok"] else GatewayStatus.ERROR
    await db.commit()
    return {"ok": action_result["ok"], "status": gw.status}


@router.get("/{gateway_id}/logs")
async def gateway_logs(
    gateway_id: UUID,
    lines: int = 100,
    current: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Gateway).where(Gateway.id == gateway_id))
    gw = result.scalar_one_or_none()
    if not gw:
        raise HTTPException(status_code=404, detail="Gateway not found")
    logs = await provisioner.logs(gw.slug, lines=lines)
    return {"logs": logs}


# ── Workspace & Artifacts ────────────────────────────────

WORKSPACE_ROOT = Path(os.getenv("WORKSPACE_ROOT", "/var/lib/openclaw/workspace"))


def _shared_base(gw_slug: str) -> Path:
    """Shared workspace root — the only directory exposed to the API."""
    return WORKSPACE_ROOT / gw_slug / "shared"


@router.get("/{gateway_id}/workspace")
async def browse_workspace(
    gateway_id: UUID,
    path: str = "",
    current: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Browse the Gateway's shared workspace. Only shared/ is accessible."""
    result = await db.execute(select(Gateway).where(Gateway.id == gateway_id))
    gw = result.scalar_one_or_none()
    if not gw:
        raise HTTPException(status_code=404, detail="Gateway not found")

    base = _shared_base(gw.slug)
    base.mkdir(parents=True, exist_ok=True)
    target = (base / path).resolve()

    # Security: prevent path traversal outside shared/
    if not str(target).startswith(str(base.resolve())):
        raise HTTPException(status_code=403, detail="Access restricted to shared workspace")

    if not target.exists():
        return {"path": path, "entries": [], "exists": False}

    if target.is_file():
        try:
            content = target.read_text(errors="replace")[:500_000]
            return {
                "path": path,
                "type": "file",
                "name": target.name,
                "size": target.stat().st_size,
                "content": content,
                "modified": datetime.fromtimestamp(target.stat().st_mtime).isoformat(),
            }
        except Exception as e:
            return {"path": path, "type": "file", "error": str(e)}

    # Directory listing
    entries = []
    try:
        for item in sorted(target.iterdir()):
            rel = str(item.relative_to(base))
            entry = {
                "name": item.name,
                "path": rel,
                "type": "dir" if item.is_dir() else "file",
                "modified": datetime.fromtimestamp(item.stat().st_mtime).isoformat(),
            }
            if item.is_file():
                entry["size"] = item.stat().st_size
                entry["ext"] = item.suffix.lstrip(".")
            elif item.is_dir():
                # Count files in directory for summary
                try:
                    entry["file_count"] = sum(1 for _ in item.rglob("*") if _.is_file())
                except Exception:
                    entry["file_count"] = 0
            entries.append(entry)
    except PermissionError:
        pass

    return {"path": path, "type": "dir", "entries": entries}


@router.get("/{gateway_id}/artifacts")
async def list_artifacts(
    gateway_id: UUID,
    current: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List output artifacts — timestamped directories in shared/outputs/."""
    result = await db.execute(select(Gateway).where(Gateway.id == gateway_id))
    gw = result.scalar_one_or_none()
    if not gw:
        raise HTTPException(status_code=404, detail="Gateway not found")

    outputs_dir = _shared_base(gw.slug) / "outputs"
    outputs_dir.mkdir(parents=True, exist_ok=True)

    artifacts = []
    for item in sorted(outputs_dir.iterdir(), reverse=True):
        if item.is_dir():
            file_count = sum(1 for f in item.rglob("*") if f.is_file())
            total_size = sum(f.stat().st_size for f in item.rglob("*") if f.is_file())
            artifacts.append({
                "name": item.name,
                "path": f"outputs/{item.name}",
                "file_count": file_count,
                "total_size": total_size,
                "modified": datetime.fromtimestamp(item.stat().st_mtime).isoformat(),
            })
        elif item.is_file():
            artifacts.append({
                "name": item.name,
                "path": f"outputs/{item.name}",
                "file_count": 1,
                "total_size": item.stat().st_size,
                "modified": datetime.fromtimestamp(item.stat().st_mtime).isoformat(),
            })

    return {"artifacts": artifacts, "count": len(artifacts)}


@router.get("/{gateway_id}/download")
async def download_artifact(
    gateway_id: UUID,
    path: str = "outputs",
    token: str = "",
    db: AsyncSession = Depends(get_db),
):
    """Download a workspace path as a zip file. Accepts token as query param for browser downloads."""
    import tempfile
    import zipfile

    # Verify token (query param for browser direct links)
    if not token:
        raise HTTPException(status_code=401, detail="Token required")
    from app.core.security import decode_access_token
    try:
        decode_access_token(token)
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid token")

    result = await db.execute(select(Gateway).where(Gateway.id == gateway_id))
    gw = result.scalar_one_or_none()
    if not gw:
        raise HTTPException(status_code=404, detail="Gateway not found")

    base = _shared_base(gw.slug)
    target = (base / path).resolve()

    if not str(target).startswith(str(base.resolve())):
        raise HTTPException(status_code=403, detail="Access restricted to shared workspace")

    if not target.exists():
        raise HTTPException(status_code=404, detail="Path not found")

    # Generate zip filename with timestamp
    ts = datetime.now().strftime("%Y%m%d-%H%M%S")
    artifact_name = target.name if target.is_dir() else target.stem
    zip_name = f"{gw.slug}_{artifact_name}_{ts}.zip"

    # Create temp zip
    tmp = tempfile.NamedTemporaryFile(delete=False, suffix=".zip")
    with zipfile.ZipFile(tmp.name, "w", zipfile.ZIP_DEFLATED) as zf:
        if target.is_file():
            zf.write(target, target.name)
        else:
            for file_path in target.rglob("*"):
                if file_path.is_file():
                    arcname = str(file_path.relative_to(target))
                    zf.write(file_path, arcname)

    return FileResponse(
        tmp.name,
        media_type="application/zip",
        filename=zip_name,
        headers={"Content-Disposition": f'attachment; filename="{zip_name}"'},
    )
