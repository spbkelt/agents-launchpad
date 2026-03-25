# Agents Launchpad — Architecture

<p align="center">
  <img src="../images/architecture.svg" alt="System Architecture" width="900">
</p>

## Design Principles

1. **Align with OpenClaw natively.** One Gateway = one process = multiple agents communicating via `sessions_spawn`.
2. **Cost-optimized by default.** Budget models for volume work, quality models for judgment — 22-52% savings.
3. **Cross-provider resilience.** Anthropic → OpenAI → Google fallback, tier-matched.
4. **Minimal infrastructure.** SQLite + Docker SDK. No backing services in v0.1.
5. **Secure by design.** Keys in env vars only. Files chown'd at creation. Containers never root.

## System Components

| Component | Technology | Purpose |
|-----------|-----------|---------|
| Dashboard | Next.js 14 + Tailwind | Preset deployment, workspace browser, downloads |
| API | FastAPI + SQLAlchemy | Auth, gateway lifecycle, workspace endpoints |
| Database | SQLite (aiosqlite) | Gateways, agents, users, audit log |
| Provisioning | Docker SDK for Python | Create/start/stop/destroy Gateway containers |
| Gateway | OpenClaw (node:24) | Multi-agent runtime with native communications |

## Pipeline Presets

### Micro SaaS Discovery (10 agents, default)

<p align="center">
  <img src="../images/microsaas-pipeline.svg" alt="Micro SaaS Pipeline" width="800">
</p>

```
PM (orchestrator, Sonnet)
├── Trend Scanner ×3 (Haiku) — Reddit, HN, GitHub in parallel
├── Demand Analyst (Sonnet) — scores 0-100
├── Idea Synthesizer (Sonnet) — produces CSV spreadsheet
│   └── ⏸️ HUMAN GATE: operator picks from numbered list
├── Architect (Sonnet) — 12-factor design + docker-compose
├── Builder ×2 (Sonnet) — frontend + backend implementation
└── Reporter (Haiku) — final discovery report
```

### Dev Team (7 agents)

```
Tech Lead (orchestrator, Sonnet)
├── Researcher (Haiku) — best practices, framework comparison
├── Architect (Sonnet) — 12-factor system design
├── Builder ×2 (Sonnet) — implementation with tests
├── Code Reviewer (Sonnet) — quality score + 12-factor compliance
└── Deployer (Haiku) — Docker deploy + health checks + runbook
```

### YouTube Creator (6 agents)

```
Producer (orchestrator, Sonnet)
├── Trend Scout ×2 (Haiku) — YouTube search, competitor analysis
├── Script Writer (Sonnet) — retention-optimized with B-roll markers
├── Creative Director (Sonnet) — thumbnail briefs, teasers, logo
└── Publisher (Haiku) — scheduling + upload checklist
```

## Data Flows

### LLM API Keys
```
.env → docker-compose.yml → API container env
  → config.py (configured_providers property)
    → GET /settings (provider names, no secrets)
      → Frontend deploy modal (shows available providers)
        → POST /gateways (server validates provider has key)
          → provisioning.py (injects key as Gateway container env var)
            → OpenClaw reads env → agents work
```

### Cross-Provider Fallback
```
Primary: anthropic/claude-sonnet → 429 rate limit
  → fallback[0]: openai/gpt-5 → works → pipeline continues
    → If also fails → fallback[1]: google/gemini-2.5-pro
```

| Primary | Fallback 1 | Fallback 2 | Tier |
|---------|-----------|-----------|------|
| Sonnet $3/$15 | GPT-5 $1.25/$10 | Gemini Pro $1.25/$10 | Quality |
| Haiku $1/$5 | GPT-4.1 Mini $0.15/$0.60 | Flash $0.15/$0.60 | Budget |

### Workspace & Outputs
```
API creates dirs (chown UID 1000) → Gateway mounts shared volume
  → Agents write to /workspace/{slug}/shared/outputs/
    → API reads same volume → /artifacts + /download endpoints
      → Dashboard Outputs tab → Download .zip
```

## Generated openclaw.json

```json
{
  "gateway": {
    "reload": { "mode": "hybrid", "debounceMs": 300 },
    "auth": { "mode": "token", "token": "<random>" }
  },
  "agents": {
    "defaults": {
      "model": { "primary": "anthropic/claude-sonnet-4-20250514", "fallbacks": ["openai/gpt-5"] },
      "models": { "anthropic/claude-sonnet-4-20250514": { "alias": "Sonnet" } },
      "compaction": { "mode": "safeguard", "memoryFlush": { "enabled": true } },
      "heartbeat": { "every": "0m" },
      "memorySearch": { "provider": "local" }
    }
  }
}
```

## Security

| Layer | Implementation |
|-------|---------------|
| API keys | env vars only — never DB, never frontend, never openclaw.json |
| File ownership | `os.chown(1000, 1000)` at creation — containers never root |
| Gateway auth | Random token + allowedOrigins per port |
| Workspace | API only exposes `shared/` — agent internals hidden |
| Downloads | JWT token required as query param |
| Provider validation | Server rejects deploys with unconfigured providers |
