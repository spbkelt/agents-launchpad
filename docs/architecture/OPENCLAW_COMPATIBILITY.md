# OpenClaw Plugin Compatibility

> What OpenClaw Launchpad does vs what OpenClaw handles natively.

---

## The Boundary

OpenClaw Launchpad is a **fleet control plane**. It sits above individual
OpenClaw agent instances and manages them as a coordinated fleet. It does
NOT replace or duplicate the agent runtime — each agent container runs
OpenClaw natively with all its built-in tools, plugins, skills, and hooks.

```
┌───────────────────────────────────────────────┐
│         LAUNCHPAD (Fleet Control Plane)        │
│                                                │
│  Provisioning · Dashboard · Fleet Config       │
│  Health Monitoring · Workspace Coordination    │
│  Feedback/Rating · Deployment Profiles         │
└───────────────────┬───────────────────────────┘
                    │ provisions & monitors
    ┌───────────────┼──────────────────┐
    ▼               ▼                  ▼
┌────────┐    ┌────────┐         ┌────────┐
│OpenClaw│    │OpenClaw│   ...   │OpenClaw│
│Agent 1 │    │Agent 2 │         │Agent N │
│        │    │        │         │        │
│ tools  │    │ tools  │         │ tools  │
│ skills │    │ skills │         │ skills │
│ plugins│    │ plugins│         │ plugins│
│ cron   │    │ cron   │         │ cron   │
│ memory │    │ memory │         │ memory │
│ hooks  │    │ hooks  │         │ hooks  │
└────────┘    └────────┘         └────────┘
```

---

## Feature-by-Feature Audit

### ✅ Features We DON'T Duplicate (OpenClaw handles natively)

| Feature | OpenClaw Native | Our Role |
|---------|----------------|----------|
| **Cron scheduling** | `openclaw cron add`, exponential retry, `--at` one-shot | None — delegated entirely to OpenClaw CLI |
| **Skills / ClawHub** | SKILL.md, `clawhub install`, versioned registry | None — agents install skills via ClawHub |
| **Hooks / Standing Orders** | HOOK.md, hooks.json, webhooks, Gmail PubSub, polls | None — agents use hooks natively |
| **Browser / Web tools** | Browser tool, Chrome extension, Firecrawl, web_search | None — agents use built-in tools |
| **Exec / code execution** | exec tool, apply_patch, elevated mode | None — agents use built-in tools |
| **PDF / image / media** | PDF tool, image_generate, media understanding | None — agents use built-in tools |
| **Channels** | WhatsApp, Telegram, Discord, Slack, etc. | None — agents connect channels natively |
| **ACP agents** | Codex, Claude Code, Gemini CLI via ACP runtime | None — agents use ACP natively |

### ✅ Features That Are UNIQUE to Launchpad

| Feature | What It Does | Why OpenClaw Doesn't Have It |
|---------|-------------|------------------------------|
| **Fleet provisioning** | Generates docker-compose per agent, lifecycle management (start/stop/restart/destroy) | OpenClaw is a single Gateway — it doesn't orchestrate container fleets |
| **Dashboard UI** | Web interface for fleet management, agent deploy, config editing, health view | OpenClaw is CLI/chat-only — no web dashboard |
| **Feedback/rating** | Rate agent outputs, store ratings + comments, retrieve for context | No built-in output quality tracking |
| **Fleet health monitoring** | Prometheus + Grafana + Uptime Kuma across all agents | OpenClaw has per-instance health, not fleet-wide |
| **Deployment profiles** | Docker Compose, Helm, ECS, EKS, bare metal | OpenClaw doesn't ship multi-cloud deployment adapters |

### ⚠️ Features With OVERLAP — How We Handle Them

These are areas where OpenClaw has native capabilities but Launchpad adds a fleet-level coordination layer on top. We do NOT replace the native feature — we provide the **fleet management wrapper**.

#### 1. Sub-Agent Hierarchy

| | OpenClaw Native | Launchpad |
|-|----------------|-----------|
| **What** | `sessions_spawn`, `/subagents spawn`, thread-bound sessions | `parent_id` FK in Agent model, `/agents/tree` endpoint |
| **Scope** | Runtime — one agent spawns sub-agents within its Gateway session | Fleet config — defines which agents are children of which orchestrator |
| **Boundary** | OpenClaw handles the actual sub-agent spawning at runtime | Launchpad defines the fleet topology (who reports to whom). Each agent still uses `sessions_spawn` natively to create sub-agent runs. |

**We configure the hierarchy. OpenClaw executes the sub-agent runs.**

#### 2. Agent-to-Agent Messaging

| | OpenClaw Native | Launchpad |
|-|----------------|-----------|
| **What** | `agent_send` tool, `sessions_send`, `agentToAgent` config | Redis pub/sub MessageBus |
| **Scope** | Within one Gateway — agents message each other via session tools | Across containers — fleet-level event bus for coordination |
| **Boundary** | OpenClaw handles intra-Gateway agent messaging | Launchpad provides cross-container events (agent.provisioned, agent.started) and task queue for fleet coordination. Individual agent chat uses OpenClaw's native tools. |

**OpenClaw agents talk to each other natively. Launchpad adds fleet-level events and task routing.**

#### 3. Memory (Vector DB)

| | OpenClaw Native | Launchpad |
|-|----------------|-----------|
| **What** | `memory-lancedb` plugin, auto-recall/capture, plugin slot | Qdrant service, per-agent collections, shared fleet collection |
| **Scope** | Per-agent — each agent has its own LanceDB memory | Fleet-wide — shared memory pool across agents (opt-in) |
| **Boundary** | Each agent uses memory-lancedb natively for its own recall/capture. Launchpad provides the infrastructure (Qdrant container) and adds a shared collection that multiple agents can query. |

**Agents use their native memory plugin. Launchpad adds cross-agent shared memory.**

#### 4. LLM Provider / Model Config

| | OpenClaw Native | Launchpad |
|-|----------------|-----------|
| **What** | 30+ provider plugins, `model` field in agent config, `/model` command | `llm_provider` + `llm_model` fields per agent in dashboard |
| **Scope** | Per-agent runtime — each agent reads its provider config | Fleet config — dashboard shows/sets model per agent |
| **Boundary** | Launchpad writes the model config (to agent.md or env vars). The OpenClaw agent reads it and uses its native provider plugin to make API calls. Launchpad never calls an LLM directly. |

**Launchpad configures which model each agent uses. OpenClaw's provider plugins make the actual API calls.**

#### 5. Sandboxing

| | OpenClaw Native | Launchpad |
|-|----------------|-----------|
| **What** | Sandbox mode (off/non-main/all), per-agent sandbox config, Docker containers | Per-agent Docker container isolation |
| **Scope** | Within-agent — OpenClaw sandboxes exec/tool runs | Between-agents — Launchpad isolates agents from each other |
| **Boundary** | OpenClaw sandboxes tools within an agent. Launchpad isolates agents from each other via separate containers + network namespaces. These are complementary, not competing. |

**OpenClaw sandboxes tools inside an agent. Launchpad isolates agents from each other.**

---

## What Launchpad Actually Manages

To be precise, here's what the Launchpad control plane API does — and
what it delegates to OpenClaw:

| API Endpoint | What Launchpad Does | What OpenClaw Does |
|-------------|--------------------|--------------------|
| `POST /agents` | Creates DB record, generates docker-compose, starts container | Agent boots, reads soul.md/agent.md, connects to model provider |
| `POST /agents/{id}/action` | Sends docker compose start/stop/restart | Agent lifecycle managed by Docker |
| `PUT /agents/{id}/config` | Writes soul.md/agent.md to disk | Agent reads updated config on next prompt cycle |
| `POST /agents/{id}/message` | Publishes to Redis bus (fleet events) | Agent can subscribe via custom skill/hook |
| `POST /agents/{id}/feedback` | Stores rating in PostgreSQL | Not used by OpenClaw directly (future: inject as context) |
| `GET /agents/tree` | Returns hierarchy from DB | N/A — fleet-level metadata |
| `GET /agents/{id}/outputs` | Lists files in workspace folder | Agent writes to the folder natively |
| `GET /agents/{id}/memory` | Returns Qdrant collection stats | Agent uses memory-lancedb for its own recall |

---

## Plugins We Explicitly Do NOT Duplicate

| OpenClaw Plugin/Tool | Why We Don't Touch It |
|---------------------|----------------------|
| `anthropic`, `openai`, `google` plugins | Agents call LLM APIs directly via their native plugins |
| `memory-lancedb` | Each agent handles its own memory; we add shared infra |
| `agent_send` / `sessions_spawn` | Agents coordinate natively; we define the fleet topology |
| `exec`, `browser`, `web_search` | Built-in tools — agents use them as-is |
| `cron` jobs | Handled by `openclaw cron add` — we removed our scheduler |
| ClawHub skills | Agents install skills via `clawhub` CLI |
| Hooks / webhooks / polls | Agents configure these natively |
| Sandboxing | OpenClaw sandboxes within an agent; we isolate between agents |
| Channels (WhatsApp, Telegram, etc.) | Agent-level concern — not fleet management |
| ACP agents (Codex, Claude Code) | Runtime feature — agents use natively |

---

## Summary

**Launchpad = Fleet Control Plane.** It provisions, configures, monitors,
and coordinates a fleet of OpenClaw agents. It never duplicates what
OpenClaw does inside each agent.

Think of it like Kubernetes vs your application: Kubernetes doesn't
rewrite your app's HTTP router or database queries. It provisions pods,
manages health, and coordinates deployments. That's what Launchpad does
for OpenClaw agents.
