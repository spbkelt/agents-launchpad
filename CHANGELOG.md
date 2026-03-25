# Changelog

All notable changes documented here. Format based on [Keep a Changelog](https://keepachangelog.com/).

## [0.1.0] — 2026-03-25

### Added
- 3 production pipeline presets: Micro SaaS Discovery, Dev Team, YouTube Creator
- Cost-optimized model selection: Haiku for budget roles, Sonnet for quality roles
- Cross-provider fallback chains (Anthropic → OpenAI → Google, tier-matched)
- LLM API key management: .env → API → Gateway containers (keys never in DB or frontend)
- Per-provider Makefile commands: `make setup-anthropic`, `make setup-openai`, `make setup-google`
- `make providers` shows configured providers with pricing info
- `make test-providers` verifies API keys with real test calls
- `make status` shows services + providers + gateways
- Pipeline stages with +/- horizontal scaling controls per role
- Human-in-the-loop gate in Micro SaaS preset (operator picks from spreadsheet)
- Workspace browser restricted to shared/outputs only
- Artifact listing with file count, size, modification date
- Zip download from dashboard with token auth (browser-compatible)
- OpenClaw config: hot-reload, safeguard compaction, memory flush, local memory search
- Model allowlist with aliases in openclaw.json
- File ownership: `os.chown(1000, 1000)` at creation time, containers never need root
- Detailed SOUL.md and AGENTS.md per agent role with domain-specific instructions
- Gateway detail view with 4 tabs: Agents, Outputs, Browse, Logs
- Dashboard shows LLM provider status with configuration hints
- Server-side provider validation (rejects deploys with unconfigured providers)
- Frontend provider validation (disables deploy if no keys configured)

### Architecture
- Gateway-centric: one Docker container = one OpenClaw process = multiple agents
- 2-service Docker Compose: API (FastAPI + SQLite) + Frontend (Next.js 14)
- Docker SDK for Gateway provisioning (not docker compose subprocess)
- Workspace Docker volume shared between API and Gateway containers
- macOS compatible: no volume mounts for frontend (prevents ERRNO -35 deadlock)

### Removed
- PostgreSQL, Redis, Qdrant, Prometheus, Grafana, Uptime Kuma (all deferred to v0.2+)
- Starter Fleet and Content Pipeline presets (consolidated into 3 focused presets)
- Old agents.py router (replaced by gateways.py)
- message_bus.py and memory.py services (no consumers)

### Fixed
- EACCES permission denied on workspace files (chown at creation, not runtime)
- ERRNO -35 macOS Docker Desktop volume mount deadlock (no dev target mounts)
- OpenClaw config validation errors (removed invalid `pricing` and `commands` keys)
- Frontend infinite restart loop (removed node_modules volume mount)
- Gateway auth: dangerouslyDisableDeviceAuth + allowedOrigins per port
