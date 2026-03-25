"""
Gateway Provisioning Service (Docker SDK)
─────────────────────────────────────────
Provisions OpenClaw Gateway containers that host multiple agents.

Architecture (aligned with OpenClaw native multi-agent routing):
  ONE Gateway container = ONE OpenClaw process = MULTIPLE agents inside.
  Agents communicate via sessions_spawn and agent_send natively.
  No Redis bridge needed for intra-gateway communication.

Each Gateway gets:
  - A Docker container running agents-gateway:local
  - A generated openclaw.json with agents.list defining all agents
  - Per-agent workspaces with SOUL.md, AGENTS.md
  - A unique host port (18800+) for the Control UI
  - Access to the shared workspace volume
  - Connectivity to fleet networks (Redis, Qdrant for future use)

Scaling model:
  v0.1  — One Gateway per fleet preset (Starter Fleet = 1 Gateway, 3 agents)
  v0.2  — Multiple Gateways per tenant (content-team, dev-team, research-pool)
  v1.0  — Multi-tenant: each customer gets their own set of Gateways
"""

import json
import logging
import os
import shutil
from pathlib import Path

import docker
from docker.errors import APIError, BuildError, ImageNotFound, NotFound

from app.core.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

WORKSPACE_ROOT = Path(os.getenv("WORKSPACE_ROOT", "/var/lib/openclaw/workspace"))
GATEWAY_DATA_DIR = Path(os.getenv("GATEWAY_DATA_DIR", "/var/lib/openclaw/gateways"))

OPENCLAW_IMAGE = os.getenv("OPENCLAW_IMAGE", "agents-gateway:local")
WORKSPACE_VOL_NAME = os.getenv("WORKSPACE_VOLUME", "agents-launchpad_workspace")

INTERNAL_NETWORK = os.getenv("OPENCLAW_INTERNAL_NETWORK", "agents-launchpad_internal")
PUBLIC_NETWORK = os.getenv("OPENCLAW_PUBLIC_NETWORK", "agents-launchpad_public")


def _get_client() -> docker.DockerClient:
    socket = os.getenv("DOCKER_HOST", "unix:///var/run/docker.sock")
    return docker.DockerClient(base_url=socket, timeout=300)


def _container_name(slug: str) -> str:
    return f"openclaw-gw-{slug}"


def _parse_mem(mem: str) -> int:
    mem = mem.strip().lower()
    if mem.endswith("g"):
        return int(float(mem[:-1]) * 1024 ** 3)
    if mem.endswith("m"):
        return int(float(mem[:-1]) * 1024 ** 2)
    return int(mem)


def _parse_cpu(cpu: str) -> int:
    return int(float(cpu) * 1e9)


def _ensure_image(client: docker.DockerClient) -> str:
    """Build agents-gateway:local if not cached."""
    try:
        client.images.get(OPENCLAW_IMAGE)
        return OPENCLAW_IMAGE
    except ImageNotFound:
        pass

    logger.info("Building OpenClaw Gateway image...")
    import io
    import tarfile

    dockerfile = """\
FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates curl && rm -rf /var/lib/apt/lists/*
RUN npm install -g openclaw@latest
USER node
WORKDIR /home/node
RUN mkdir -p /home/node/.openclaw/workspace /home/node/.openclaw/skills
EXPOSE 18789
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD curl -sf http://localhost:18789/healthz || exit 1
CMD ["openclaw", "gateway"]
"""
    fobj = io.BytesIO()
    tar = tarfile.open(fileobj=fobj, mode='w')
    data = dockerfile.encode()
    info = tarfile.TarInfo(name='Dockerfile')
    info.size = len(data)
    tar.addfile(info, io.BytesIO(data))
    tar.close()
    fobj.seek(0)

    image, _ = client.images.build(fileobj=fobj, custom_context=True, tag=OPENCLAW_IMAGE, rm=True, forcerm=True)
    logger.info("Built %s", OPENCLAW_IMAGE)
    return OPENCLAW_IMAGE


def _build_openclaw_config(
    gateway_slug: str,
    agents: list[dict],
    gateway_token: str,
    host_port: int,
) -> dict:
    """
    Generate openclaw.json following OpenClaw best practices.

    Includes: hot-reload, model pricing for cost tracking, compaction
    with memory flush, usage footer, local memory search, cross-provider
    fallbacks for resilience.
    """
    provider_map = {"anthropic": "anthropic", "openai": "openai", "google": "google"}

    # ── Cross-provider fallback chains ───────────────────
    # If primary model fails (429 rate limit, 402 no credits, 500 outage),
    # OpenClaw tries fallbacks in order. Same quality tier across providers.
    FALLBACK_CHAINS = {
        # Quality tier: Sonnet → GPT-5 → Gemini Pro
        "anthropic/claude-sonnet-4-20250514": ["openai/gpt-5", "google/gemini-2.5-pro"],
        "openai/gpt-5":                       ["anthropic/claude-sonnet-4-20250514", "google/gemini-2.5-pro"],
        "google/gemini-2.5-pro":              ["anthropic/claude-sonnet-4-20250514", "openai/gpt-5"],
        # Budget tier: Haiku → GPT-4.1 Mini → Gemini Flash
        "anthropic/claude-haiku-4-5-20251001": ["openai/gpt-4.1-mini", "google/gemini-2.5-flash"],
        "openai/gpt-4.1-mini":                ["anthropic/claude-haiku-4-5-20251001", "google/gemini-2.5-flash"],
        "google/gemini-2.5-flash":            ["anthropic/claude-haiku-4-5-20251001", "openai/gpt-4.1-mini"],
    }

    # Determine which providers have API keys configured
    configured_providers = set()
    for a in agents:
        p = provider_map.get(a.get("llm_provider", "anthropic"), "anthropic")
        configured_providers.add(p)
    # Also check platform-level config for additional keys
    if settings.ANTHROPIC_API_KEY:
        configured_providers.add("anthropic")
    if settings.OPENAI_API_KEY:
        configured_providers.add("openai")
    if settings.GOOGLE_API_KEY:
        configured_providers.add("google")

    def _get_fallbacks(model_ref: str) -> list[str]:
        """Return fallback models filtered to only configured providers."""
        chain = FALLBACK_CHAINS.get(model_ref, [])
        return [m for m in chain if m.split("/")[0] in configured_providers]

    # ── Build agents.list ────────────────────────────────
    agent_list = []
    default_agent_id = None

    # Model alias map for the allowlist
    MODEL_ALIASES = {
        "anthropic/claude-sonnet-4-20250514": "Sonnet",
        "anthropic/claude-haiku-4-5-20251001": "Haiku",
        "anthropic/claude-opus-4-6": "Opus",
        "openai/gpt-5": "GPT-5",
        "openai/gpt-4.1-mini": "GPT-4.1m",
        "openai/gpt-4o": "GPT-4o",
        "openai/gpt-4o-mini": "GPT-4om",
        "google/gemini-2.5-pro": "Gemini Pro",
        "google/gemini-2.5-flash": "Gemini Flash",
    }
    models_config = {}  # allowlist with aliases

    for a in agents:
        agent_id = a["slug"]
        workspace = f"/workspace/{gateway_slug}/agents/{agent_id}"
        agent_entry = {
            "id": agent_id,
            "workspace": workspace,
        }
        if a.get("role") == "orchestrator":
            agent_entry["default"] = True
            default_agent_id = agent_id

        provider = provider_map.get(a.get("llm_provider", "anthropic"), "anthropic")
        model = a.get("llm_model", "claude-sonnet-4-20250514")
        model_ref = f"{provider}/{model}"

        # Primary model + cross-provider fallbacks
        fallbacks = _get_fallbacks(model_ref)
        agent_entry["model"] = {"primary": model_ref}
        if fallbacks:
            agent_entry["model"]["fallbacks"] = fallbacks

        # Register all models (primary + fallbacks) in allowlist
        for m in [model_ref] + fallbacks:
            if m not in models_config:
                models_config[m] = {"alias": MODEL_ALIASES.get(m, m.split("/")[-1])}

        agent_list.append(agent_entry)

    if not default_agent_id and agent_list:
        agent_list[0]["default"] = True
        default_agent_id = agent_list[0]["id"]

    # Default model (orchestrator's model)
    first = agents[0] if agents else {}
    default_provider = provider_map.get(first.get("llm_provider", "anthropic"), "anthropic")
    default_model = first.get("llm_model", "claude-sonnet-4-20250514")
    default_model_ref = f"{default_provider}/{default_model}"
    default_fallbacks = _get_fallbacks(default_model_ref)

    oc_config = {
        # ── Gateway ──────────────────────────────────────
        "gateway": {
            "mode": "local",
            "bind": "lan",
            "port": 18789,
            "auth": {
                "mode": "token",
                "token": gateway_token,
            },
            # Hot-reload: config changes apply without restart
            "reload": {
                "mode": "hybrid",
                "debounceMs": 300,
            },
            "controlUi": {
                "allowInsecureAuth": True,
                "dangerouslyDisableDeviceAuth": True,
                "allowedOrigins": [
                    f"http://localhost:{host_port}",
                    f"http://127.0.0.1:{host_port}",
                ],
            },
        },

        # ── Agents ───────────────────────────────────────
        "agents": {
            "defaults": {
                "model": {
                    "primary": default_model_ref,
                    **({"fallbacks": default_fallbacks} if default_fallbacks else {}),
                },
                # Model catalog / allowlist with aliases
                "models": models_config,
                "subagents": {
                    "maxConcurrent": 5,
                },
                # Compaction: save memory before auto-compaction
                "compaction": {
                    "mode": "safeguard",
                    "reserveTokensFloor": 24000,
                    "memoryFlush": {
                        "enabled": True,
                        "softThresholdTokens": 6000,
                        "systemPrompt": "Session nearing compaction. Store durable memories now.",
                        "prompt": (
                            "Write any lasting notes to memory/today.md; "
                            "reply with NO_REPLY if nothing to store."
                        ),
                    },
                },
                # Heartbeat: disabled for task-based agents (saves tokens)
                # Enable for always-on agents in future presets
                "heartbeat": {
                    "every": "0m",  # Disabled — task-based, not always-on
                },
                # Bootstrap limits for long SOUL.md / AGENTS.md
                "bootstrapMaxChars": 25000,
                "bootstrapTotalMaxChars": 200000,
                # Memory search: local embeddings (no external API cost)
                "memorySearch": {
                    "provider": "local",
                },
            },
            "list": agent_list,
        },

        # ── Tools ────────────────────────────────────────
        "tools": {
            "profile": "coding",
        },
    }
    return oc_config


def _write_agent_workspaces(gateway_slug: str, agents: list[dict]) -> None:
    """Create per-agent workspace directories with SOUL.md and AGENTS.md.

    All files are chowned to UID 1000 (node user in the Gateway container)
    so the container never needs root access.
    """
    NODE_UID = 1000
    NODE_GID = 1000

    def _mkdir_owned(path: Path) -> None:
        path.mkdir(parents=True, exist_ok=True)
        os.chown(path, NODE_UID, NODE_GID)

    def _write_owned(path: Path, content: str) -> None:
        path.write_text(content)
        os.chown(path, NODE_UID, NODE_GID)

    # Ensure gateway root is owned correctly
    gw_root = WORKSPACE_ROOT / gateway_slug
    _mkdir_owned(gw_root)

    for a in agents:
        agent_ws = gw_root / "agents" / a["slug"]
        _mkdir_owned(gw_root / "agents")
        _mkdir_owned(agent_ws)

        soul_md = a.get("soul_md", "")
        agent_md = a.get("agent_md", "")

        output_instructions = f"""

## Output Rules (Launchpad)
All final deliverables MUST be written to the shared outputs directory:
  /workspace/{gateway_slug}/shared/outputs/

Create a new subdirectory for each task/execution using this naming pattern:
  /workspace/{gateway_slug}/shared/outputs/YYYY-MM-DDTHH-MM-SS_{{short-task-name}}/

Example:
  /workspace/{gateway_slug}/shared/outputs/2026-03-24T18-30-00_pet-clinic/
  /workspace/{gateway_slug}/shared/outputs/2026-03-24T19-00-00_trend-report/

Inside each output directory, organize files logically (e.g. src/, docs/, reports/).
Always include a README.md at the root of each output directory summarizing what was produced.

Your private workspace is for drafts and working files only.
The shared/outputs/ directory is what the user sees in the control plane dashboard.
"""
        full_agent_md = (agent_md + output_instructions) if agent_md else output_instructions

        if soul_md:
            _write_owned(agent_ws / "SOUL.md", soul_md)
        _write_owned(agent_ws / "AGENTS.md", full_agent_md)

        _mkdir_owned(agent_ws / "outputs")
        # OpenClaw needs these dirs writable for sessions, memory, etc.
        _mkdir_owned(agent_ws / "memory")

    # Shared workspace
    shared = gw_root / "shared"
    _mkdir_owned(shared)
    _mkdir_owned(shared / "outputs")
    _mkdir_owned(shared / "assignments")
    _mkdir_owned(shared / "completed")
    _mkdir_owned(shared / "errors")

    # OpenClaw home dir
    oc_home = gw_root / "openclaw-home"
    _mkdir_owned(oc_home)
    _mkdir_owned(oc_home / "workspace")


class GatewayProvisioningService:
    """Provisions OpenClaw Gateway containers with multiple agents inside."""

    async def provision(
        self,
        gateway_slug: str,
        agents: list[dict],
        cpu: str = "2.0",
        mem: str = "1024m",
        host_port: int = 18800,
        env_vars: dict | None = None,
    ) -> dict:
        """
        Create a Gateway container with multiple agents configured inside.

        Args:
            gateway_slug: Unique identifier for this gateway (e.g. "starter-fleet")
            agents: List of agent configs [{slug, name, role, soul_md, agent_md, llm_provider, llm_model}]
            cpu: CPU limit for the gateway container
            mem: Memory limit
            host_port: Host port for the Control UI
            env_vars: Additional env vars (API keys, etc.)
        """
        env_vars = env_vars or {}
        gateway_token = os.urandom(16).hex()

        # ── Write config to workspace volume ─────────────
        gw_dir = GATEWAY_DATA_DIR / gateway_slug
        gw_dir.mkdir(parents=True, exist_ok=True)

        # Generate openclaw.json
        oc_config = _build_openclaw_config(gateway_slug, agents, gateway_token, host_port)

        # Write to workspace volume — chown to node (UID 1000) for Gateway access
        oc_home = WORKSPACE_ROOT / gateway_slug / "openclaw-home"
        oc_home.mkdir(parents=True, exist_ok=True)
        os.chown(oc_home, 1000, 1000)
        config_path = oc_home / "openclaw.json"
        config_path.write_text(json.dumps(oc_config, indent=2))
        os.chown(config_path, 1000, 1000)

        # Write per-agent workspaces
        _write_agent_workspaces(gateway_slug, agents)

        # Save metadata
        (gw_dir / "metadata.json").write_text(json.dumps({
            "slug": gateway_slug,
            "agents": [a["slug"] for a in agents],
            "host_port": host_port,
            "gateway_token": gateway_token,
        }))

        # ── Create container ─────────────────────────────
        try:
            client = _get_client()
            _ensure_image(client)

            # Remove existing
            try:
                old = client.containers.get(_container_name(gateway_slug))
                old.remove(force=True)
            except NotFound:
                pass

            # Startup: copy config, link workspaces, start gateway (runs as node — files already chowned)
            agent_ids = " ".join(a["slug"] for a in agents)
            startup_cmd = (
                f"mkdir -p /home/node/.openclaw && "
                f"cp /workspace/{gateway_slug}/openclaw-home/openclaw.json /home/node/.openclaw/openclaw.json && "
                + " && ".join(
                    f"mkdir -p /home/node/.openclaw/agents/{a['slug']}/agent && "
                    f"ln -sf /workspace/{gateway_slug}/agents/{a['slug']} /home/node/.openclaw/workspace-{a['slug']}"
                    for a in agents
                )
                + f" && echo '[launchpad] Gateway {gateway_slug} starting with agents: {agent_ids}' && "
                f"exec openclaw gateway"
            )

            environment = {
                "AGENTS_GATEWAY_TOKEN": gateway_token,
                "AGENTS_GATEWAY_BIND": "lan",
                "AGENTS_GATEWAY_PORT": "18789",
                "HOME": "/home/node",
                # LLM API keys from platform config (read from .env)
                **settings.llm_env_vars,
                # Additional env vars from gateway deploy request
                **env_vars,
            }

            ports = {"18789/tcp": ("0.0.0.0", host_port)} if host_port > 0 else {}

            container = client.containers.run(
                image=OPENCLAW_IMAGE,
                name=_container_name(gateway_slug),
                command=["sh", "-c", startup_cmd],
                environment=environment,
                volumes={WORKSPACE_VOL_NAME: {"bind": "/workspace", "mode": "rw"}},
                ports=ports,
                labels={
                    "openclaw.gateway.slug": gateway_slug,
                    "openclaw.gateway.agents": ",".join(a["slug"] for a in agents),
                    "openclaw.managed": "true",
                },
                nano_cpus=_parse_cpu(cpu),
                mem_limit=_parse_mem(mem),
                restart_policy={"Name": "unless-stopped"},
                detach=True,
            )

            # Attach to fleet networks
            for net_name in [INTERNAL_NETWORK, PUBLIC_NETWORK]:
                try:
                    client.networks.get(net_name).connect(container)
                except NotFound:
                    logger.warning("Network %s not found", net_name)

            endpoint = f"http://localhost:{host_port}/#token={gateway_token}"
            logger.info(
                "Gateway %s provisioned with %d agents → %s [%s]",
                gateway_slug, len(agents), endpoint, container.short_id,
            )
            return {
                "ok": True,
                "url": endpoint,
                "container_id": container.short_id,
                "gateway_token": gateway_token,
            }

        except (APIError, BuildError) as e:
            logger.error("Docker error provisioning gateway %s: %s", gateway_slug, e)
            return {"ok": False, "error": str(e)}
        except Exception as e:
            logger.error("Unexpected error provisioning gateway %s: %s", gateway_slug, e)
            return {"ok": False, "error": str(e)}

    async def start(self, slug: str) -> dict:
        try:
            client = _get_client()
            client.containers.get(_container_name(slug)).start()
            return {"ok": True}
        except NotFound:
            return {"ok": False, "error": "not found"}
        except APIError as e:
            return {"ok": False, "error": str(e)}

    async def stop(self, slug: str) -> dict:
        try:
            client = _get_client()
            client.containers.get(_container_name(slug)).stop(timeout=10)
            return {"ok": True}
        except NotFound:
            return {"ok": True}
        except APIError as e:
            return {"ok": False, "error": str(e)}

    async def restart(self, slug: str) -> dict:
        try:
            client = _get_client()
            client.containers.get(_container_name(slug)).restart(timeout=10)
            return {"ok": True}
        except NotFound:
            return {"ok": False, "error": "not found"}
        except APIError as e:
            return {"ok": False, "error": str(e)}

    async def destroy(self, slug: str) -> dict:
        try:
            client = _get_client()
            client.containers.get(_container_name(slug)).remove(force=True, v=True)
        except NotFound:
            pass
        except APIError as e:
            logger.warning("Docker error destroying gateway %s: %s", slug, e)

        gw_dir = GATEWAY_DATA_DIR / slug
        if gw_dir.exists():
            shutil.rmtree(gw_dir, ignore_errors=True)

        return {"ok": True}

    async def status(self, slug: str) -> dict:
        try:
            client = _get_client()
            c = client.containers.get(_container_name(slug))
            return {"ok": True, "status": c.status, "container_id": c.short_id}
        except NotFound:
            return {"ok": False, "status": "not_found"}

    async def logs(self, slug: str, lines: int = 100) -> str:
        try:
            client = _get_client()
            c = client.containers.get(_container_name(slug))
            return c.logs(tail=lines, timestamps=True).decode("utf-8", errors="replace")
        except NotFound:
            return f"Gateway {slug} not found"

    async def update_agent_config(
        self, gateway_slug: str, agent_slug: str,
        soul_md: str | None = None, agent_md: str | None = None,
    ) -> dict:
        """Hot-update an agent's workspace files. Gateway reloads on next cycle."""
        agent_ws = WORKSPACE_ROOT / gateway_slug / "agents" / agent_slug
        agent_ws.mkdir(parents=True, exist_ok=True)
        if soul_md is not None:
            (agent_ws / "SOUL.md").write_text(soul_md)
        if agent_md is not None:
            (agent_ws / "AGENTS.md").write_text(agent_md)
        return {"ok": True}
