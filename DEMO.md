# Agents Launchpad — Demo Walkthrough

## Prerequisites

- Docker Desktop running
- An LLM API key (Anthropic recommended)

## Setup (3 minutes)

```bash
git clone <repo-url>
cd agents-launchpad
make setup
make setup-anthropic     # Paste your key when prompted
```

## Demo: Micro SaaS Discovery Pipeline

This demo runs the full discovery-to-MVP pipeline: 10 agents research trending pain points, score demand, generate a ranked spreadsheet, and build the selected idea.

### Step 1: Deploy

Open http://agents-launchpad.local:3000 and login (`admin@agents.dev` / `agents2026`).

Click **Deploy Gateway** → select **Micro SaaS Discovery** → click **Deploy Gateway (10 agents)**.

### Step 2: Chat

Click the **Chat** button on the Gateway card. This opens the OpenClaw Control UI.

Type your goal:

> Find an idea demanded by users on Reddit and Hacker News and give me a product as a micro SaaS solution based on featured ideas requested by many people, users of marketplaces for Shopify, WooCommerce plugins and give me a list to productize

### Step 3: Watch the Pipeline

The Product Manager orchestrates everything:

1. **Research phase** — 3 trend scanners search Reddit, HN, GitHub in parallel
2. **Analysis phase** — Demand Analyst scores each finding (0-100)
3. **Synthesis phase** — Idea Synthesizer produces a ranked spreadsheet

### Step 4: Human-in-the-Loop Gate

The PM presents a numbered table in chat:

```
📋 Discovery complete! Here are the top ideas:

| # | Product        | Score  | One-liner                                    |
|---|----------------|--------|----------------------------------------------|
| 1 | ShopSecure Pro | 85/100 | AI-powered fraud detection for Shopify        |
| 2 | ReviewBot      | 74/100 | Auto-respond to negative reviews              |
| 3 | BundleGenius   | 71/100 | Smart product bundling by purchase data       |

Which idea should I build? Reply with the number.
```

Reply with `1` (or whichever idea you prefer).

### Step 5: Build Phase

The PM delegates to:
- **Architect** — designs 12-factor compliant system, writes docker-compose.yml
- **Builders (×2)** — implement frontend + backend code
- **Reporter** — compiles the final discovery report

### Step 6: Download Results

Go back to Launchpad → click the Gateway → **Outputs** tab.

You'll see a timestamped directory with:
- `ideas-spreadsheet.csv` — ranked opportunities
- `shopSecure-pro-technical-spec.md` — 40K word architecture
- `shopSecure-pro-mvp/` — functional codebase (backend + frontend + Docker)
- `FINAL_REPORT.md` — strategic summary

Click **↓ Download .zip** to get everything.

Alternative download methods:
```bash
# Direct from container
docker cp openclaw-gw-microsaas-discovery:/workspace/microsaas-discovery/shared/outputs/ ./outputs/

# Or via API
TOKEN=$(curl -s -X POST http://localhost:8000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@agents.dev","password":"agents2026"}' | jq -r '.access_token')
GW_ID=$(curl -s http://localhost:8000/api/v1/gateways \
  -H "Authorization: Bearer $TOKEN" | jq -r '.[0].id')
curl -o outputs.zip "http://localhost:8000/api/v1/gateways/$GW_ID/download?path=outputs&token=$TOKEN"
```

### Step 7: Run the MVP

```bash
cd outputs/shopSecure-pro-mvp/
docker compose up
# Open http://localhost:3000
```

## Other Presets

### Dev Team
```
"Build a pet clinic appointment booking app with microservices"
```
Produces: research brief, architecture spec, tested code, deployment guide.

### YouTube Creator
```
"Create a content calendar for an AI tools review channel"
```
Produces: trend reports, video scripts with B-roll markers, thumbnail briefs, publishing schedule.
