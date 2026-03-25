<p align="center">
  <img src="docs/images/logo.png" alt="Agents Launchpad" width="600">
</p>

<p align="center">
  <strong>Multi-agent orchestration platform built on <a href="https://docs.openclaw.ai">OpenClaw</a></strong><br>
  Deploy coordinated AI agent teams that research, build, and deliver — from a single dashboard.
</p>

---

## What It Does

Pick a pipeline preset, configure your LLM key, deploy. 10 agents run a full pipeline autonomously.

**Example:** *"Find Shopify plugin ideas"* → 3 trend scanners research Reddit/HN/GitHub → demand analyst scores findings → idea synthesizer produces a ranked spreadsheet → **you pick the winner** → architect + 2 builders create a functional MVP → reporter compiles everything → **download as .zip**.

<p align="center">
  <img src="docs/images/architecture.svg" alt="Architecture" width="900">
</p>

## Pipeline Presets

| Preset | Agents | Pipeline |
|--------|--------|----------|
| **Micro SaaS Discovery** | 10 | Scan → Score → Spreadsheet → [Human Gate] → Architect → Build → Report |
| **Dev Team** | 7 | Research → 12-Factor Design → Build → Code Review → Deploy + Health Checks |
| **YouTube Creator** | 6 | Trends → Script → Thumbnails → Publishing Schedule |

> Each stage has +/- scaling controls. Orchestrator is always 1; specialists scale 1-5.

## Cost-Optimized Models

| Role | Anthropic | OpenAI | Google |
|------|-----------|--------|--------|
| Orchestrator, Builder, QA | Sonnet $3/$15 | GPT-5 $1.25/$10 | Gemini Pro $1.25/$10 |
| Scanner, Publisher, Reporter | Haiku $1/$5 | GPT-4.1 Mini $0.15/$0.60 | Flash $0.15/$0.60 |

Cross-provider fallback: if Anthropic hits limits → OpenAI → Google (same quality tier).

## Quick Start

```bash
git clone <repo-url> && cd agents-launchpad
make setup                # Build everything, prompt for API key
make setup-anthropic      # Or: make setup-openai / make setup-google
```

Open **http://agents-launchpad.local:3000** · Login: `admin@agents.dev` / `agents2026`

## Architecture

See **[docs/architecture/ARCHITECTURE.md](docs/architecture/ARCHITECTURE.md)** for the full technical design.

```
┌─── Control Plane ──────────────────────────────┐
│  Dashboard :3000   API :8000   SQLite           │
└──────────────────┬─────────────────────────────┘
                   │ Docker SDK
       ┌───────────┼───────────┐
       ▼           ▼           ▼
  [Gateway 1]  [Gateway 2]  [Gateway 3]
  microsaas    dev-team      youtube
  10 agents    7 agents      6 agents
```

**Stack:** FastAPI + SQLite + Next.js 14 + Docker SDK · 2 services only

## Commands

| Command | Description |
|---------|-------------|
| `make setup` | First-time setup |
| `make setup-anthropic` | Add Anthropic key |
| `make setup-openai` | Add OpenAI key |
| `make setup-google` | Add Google key |
| `make providers` | Show configured providers |
| `make test-providers` | Verify keys work |
| `make status` | Services + providers + gateways |
| `make dev` | Start services |
| `make rebuild-api` | Rebuild API |
| `make rebuild-frontend` | Rebuild frontend |
| `make clean` | Destroy everything |

## Roadmap

See **[docs/ROADMAP.md](docs/ROADMAP.md)** for v0.2 → v1.0 plans.

## License

This project is licensed under the Business Source License 1.1 (BSL).

- Free for personal and non-commercial use
- Commercial and production use requires a paid license

See LICENSE.md for full details.
