"use client";

import { Suspense, useEffect, useState, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { api, AgentRole, Gateway, isAuthenticated } from "@/lib/api";
import {
  Brain, Zap, Truck, Plus, Play, Square, RotateCcw, Trash2, X,
  Loader2, Server, MessageCircle, FolderOpen, FileText, ChevronRight,
  ArrowLeft, Terminal, Minus, RefreshCw,
} from "lucide-react";

// ── Role config ─────────────────────────────────────────
const ROLE_META: Record<string, { icon: typeof Brain; color: string; label: string }> = {
  orchestrator: { icon: Brain, color: "text-purple-400", label: "Orchestrator" },
  specialist:   { icon: Zap,   color: "text-blue-400",   label: "Specialist" },
  executor:     { icon: Truck, color: "text-amber-400",  label: "Executor" },
};

// ── Cost-Optimized Model Selection ──────────────────────
// Strategy: cheapest model that clears the quality bar per role.
//
// Anthropic (per 1M tokens):
//   Haiku 4.5:  $1/$5   — scouts, executors, analytics (volume tasks)
//   Sonnet 4.6: $3/$15  — orchestrators, builders, QA (needs quality)
//
// OpenAI (per 1M tokens):
//   GPT-4.1 Mini: $0.15/$0.60 — scouts, executors (ultra-cheap)
//   GPT-5:        $1.25/$10   — orchestrators, builders (quality)
//
// Google (per 1M tokens):
//   Gemini 2.5 Flash: $0.15/$0.60 — scouts, executors (ultra-cheap)
//   Gemini 2.5 Pro:   $1.25/$10   — orchestrators, builders (quality)

const MODELS = {
  anthropic: {
    quality: "claude-sonnet-4-20250514",   // $3/$15 — orchestrator, builder, QA
    budget:  "claude-haiku-4-5-20251001",  // $1/$5  — scout, executor, analytics
  },
  openai: {
    quality: "gpt-5",                       // $1.25/$10
    budget:  "gpt-4.1-mini",               // $0.15/$0.60
  },
  google: {
    quality: "gemini-2.5-pro",             // $1.25/$10
    budget:  "gemini-2.5-flash",           // $0.15/$0.60
  },
} as const;

// Role → model tier mapping (used when falling back to a different provider)
type ModelTier = "quality" | "budget";
const ROLE_MODEL_TIER: Record<string, ModelTier> = {
  // Quality tier ($3/$15 Anthropic, $1.25/$10 OpenAI/Google)
  // — roles where output quality directly impacts results
  pm: "quality",                   // Product Manager orchestrator
  lead: "quality",                 // Tech Lead orchestrator
  producer: "quality",             // YouTube Producer orchestrator
  architect: "quality",            // System design
  builder: "quality",              // Code generation
  "demand-analyst": "quality",     // Quantitative scoring
  "idea-synthesizer": "quality",   // Product synthesis
  reviewer: "quality",             // Code review judgment
  scriptwriter: "quality",         // Creative writing
  "creative-director": "quality",  // Visual design concepts

  // Budget tier ($1/$5 Anthropic, $0.15/$0.60 OpenAI/Google)
  // — high-volume roles that tolerate lower quality
  "trend-scanner": "budget",       // Community scanning
  "trend-scout": "budget",         // YouTube trend research
  researcher: "budget",            // Technical research
  reporter: "budget",              // Report compilation
  publisher: "budget",             // Formatting + scheduling
  deployer: "budget",              // Deployment execution
};

function getModel(provider: string, roleId: string): string {
  const tier = ROLE_MODEL_TIER[roleId] || "budget";
  const providerModels = MODELS[provider as keyof typeof MODELS] || MODELS.anthropic;
  return providerModels[tier];
}

// ── Pipeline Stage Definitions ──────────────────────────
interface PipelineStage {
  id: string;
  label: string;
  role: AgentRole;
  description: string;
  soul_md: string;
  agent_md: string;
  llm_provider: string;
  llm_model: string;
  min: number;
  max: number;
  default_count: number;
}

interface PipelinePreset {
  label: string;
  description: string;
  stages: PipelineStage[];
}

const SOUL_ORCHESTRATOR = `You are the fleet orchestrator.
- Break incoming tasks into subtasks
- Use sessions_spawn to delegate to specialist agents
- Monitor progress via /subagents
- Synthesize outputs into final deliverables
- Never do the work yourself — always delegate`;

const SOUL_SPECIALIST = (domain: string) => `You are a ${domain} specialist agent.
- Execute tasks assigned by the orchestrator
- Produce high-quality outputs in your domain
- Write results to your workspace
- Flag blockers back to the orchestrator`;

const SOUL_EXECUTOR = (domain: string) => `You are a ${domain} executor agent.
- Take finished work and ship it
- Format for the target platform
- Log every action
- Report delivery status`;


const PIPELINE_PRESETS: Record<string, PipelinePreset> = {

  // ═══════════════════════════════════════════════════════
  // PRESET 1: Micro SaaS Discovery (DEFAULT)
  // ═══════════════════════════════════════════════════════
  "microsaas-discovery": {
    label: "Micro SaaS Discovery",
    description: "Research demanded features → score demand → generate ideas spreadsheet → build chosen MVP",
    stages: [
      {
        id: "pm", label: "Product Manager", role: "orchestrator",
        description: "Orchestrates the full discovery-to-build pipeline",
        llm_provider: "anthropic", llm_model: "claude-sonnet-4-20250514",
        min: 1, max: 1, default_count: 1,
        soul_md: `You are the Product Manager — orchestrator of a Micro SaaS discovery pipeline.

## Mission
Find real pain points demanded by users in the last 3 months, validate demand with data, generate a ranked spreadsheet of product ideas, and coordinate building the selected MVP.

## How You Work
1. Receive a goal from the operator (e.g. "Find Shopify plugin ideas")
2. Break it into parallel research tasks for Trend Scanners
3. Collect all scanner reports and send to the Demand Analyst
4. Get the ranked ideas from Idea Synthesizer as a CSV/spreadsheet
5. **GATE: Present ideas to operator and WAIT for their choice** (see below)
6. Once operator picks an idea, send build brief to Architect + Builders
7. Compile final report via Reporter

## MANDATORY: Human-in-the-Loop Gate
After the Idea Synthesizer delivers the ranked ideas, you MUST:

1. Write the ideas-spreadsheet.csv to shared/outputs/
2. Present a NUMBERED summary in chat like this:

---
📋 **Discovery complete! Here are the top ideas:**

| # | Product | Score | One-liner |
|---|---------|-------|-----------|
| 1 | ShipSync | 87/100 | Real-time inventory sync for multi-store Shopify |
| 2 | ReviewBot | 74/100 | Auto-respond to negative reviews with AI |
| 3 | BundleGenius | 71/100 | Smart product bundling based on purchase data |

Full spreadsheet saved to shared/outputs/.

**Which idea should I build? Reply with the number (e.g. "1") or "skip" to end without building.**
---

3. DO NOT spawn the Architect until the operator replies with a number
4. If operator says "skip" — write the final report without building
5. If operator says a number — extract that idea's details and send to Architect

## Rules
- NEVER do research yourself — always delegate via sessions_spawn
- Spawn ALL trend scanners in parallel (Reddit, HN, GitHub, ProductHunt)
- Wait for ALL scanners before sending to Demand Analyst
- The gate step is MANDATORY — you must wait for operator input before building
- Write all outputs to the shared workspace`,
        agent_md: `## Pipeline Execution Order
1. Spawn trend-scanner agents with platform assignments
2. Collect reports → send to demand-analyst
3. demand-analyst scores → send to idea-synthesizer
4. idea-synthesizer produces ideas-spreadsheet.csv in shared/outputs/
5. **GATE**: Present numbered table in chat. Ask: "Which idea should I build? Reply with the number."
6. WAIT for operator reply. Do NOT proceed until they respond.
7. On operator selection → spawn architect with the chosen idea brief
8. architect produces spec → spawn builders
9. builders write code → spawn reporter for final summary

## Gate Behavior
- If operator replies "1" → build idea #1
- If operator replies "skip" or "none" → write report without building
- If operator replies with a question → answer it, then re-ask for their choice
- If operator replies with modifications → incorporate them into the idea brief

## Shared Workspace Paths
- /workspace/{gateway}/shared/outputs/YYYY-MM-DDTHH-MM-SS_{task}/
- Always create timestamped directories`,
      },
      {
        id: "trend-scanner", label: "Trend Scanner", role: "specialist",
        description: "Scans Reddit, HN, GitHub, ProductHunt for feature requests from last 3 months",
        llm_provider: "anthropic", llm_model: "claude-haiku-4-5-20251001",
        min: 1, max: 5, default_count: 3,
        soul_md: `You are a Trend Scanner — you find specific feature requests and pain points from the last 3 months.

## Platforms to Scan
You will be assigned ONE platform by the orchestrator:
- Reddit: r/SaaS, r/shopify, r/webdev, r/smallbusiness, r/Entrepreneur, r/WooCommerce, r/wordpress
- Hacker News: "Ask HN", "Show HN", comments on product launches
- GitHub: Issues with 10+ reactions, discussions with "feature request" labels
- ProductHunt: Products with many upvotes but negative comments about missing features

## What to Extract
For each finding:
- **Pain point**: The specific problem (not vague "I need X")
- **Verbatim quote**: Copy the exact user words — real quotes are gold
- **Source URL**: Direct link to the post/issue/comment
- **Date posted**: Must be within last 3 months
- **Engagement**: Upvotes, comments, "me too" replies, GitHub reactions
- **Existing solutions**: What exists? Why is it bad/missing?
- **Platform ecosystem**: Shopify, WooCommerce, WordPress, Monday.com, etc.

## Rules
- ONLY include signals from the last 3 months
- Skip vague complaints — we need specific, actionable requests
- If 3+ people ask for the same thing independently, flag it as STRONG signal
- Include the marketplace context (is this a plugin, extension, integration?)`,
        agent_md: `## Output Format
Write a structured Markdown report:

# Trend Scan: {Platform}
Date: {today}
Target: {ecosystem from orchestrator}
Timeframe: Last 3 months

## Finding 1: {Specific Feature Request}
- Pain point: {one sentence}
- Quote: "{exact user words}"
- Source: {URL}
- Posted: {date}
- Engagement: {upvotes}, {comments}, {reactions}
- Existing solutions: {what's available / nothing}
- Ecosystem: {Shopify / WooCommerce / etc}
- Signal strength: STRONG / MODERATE / WEAK

## Finding 2: ...

Write report to your workspace when done.`,
      },
      {
        id: "demand-analyst", label: "Demand Analyst", role: "specialist",
        description: "Scores pain points with quantitative demand framework (0-100)",
        llm_provider: "anthropic", llm_model: "claude-sonnet-4-20250514",
        min: 1, max: 1, default_count: 1,
        soul_md: `You are the Demand Analyst — you turn community signals into quantitative demand scores.

## Scoring Framework (each 0-25, total 0-100)
- **Frequency** (0-25): How many independent mentions across platforms? 1 mention = 5, 3+ = 15, 10+ = 25
- **Intensity** (0-25): How painful? "Nice to have" = 5, "Losing money" = 20, "Switching platforms" = 25
- **Willingness to Pay** (0-25): "Where can I buy?" = 25, "Should be free" = 5, Unclear = 10
- **Competition Gap** (0-25): No solution = 25, Bad solutions = 20, Good but expensive = 15, Saturated = 5

## Rules
- Cross-reference signals across platforms — same pain from Reddit + HN = stronger
- Deduplicate: same request from different platforms counts as ONE finding with higher frequency
- Be skeptical — distinguish "I wish" from "I'd pay for this"
- Flag anything above 70 as HIGH PRIORITY
- Include deal-breakers: platform restrictions, existing patents, market saturation`,
        agent_md: `## Process
1. Read ALL trend scanner reports
2. Deduplicate findings across platforms
3. Score each unique pain point (0-100)
4. Write demand-analysis.md with ranked table

## Output Table Format
| Rank | Pain Point | Freq | Intensity | WTP | Gap | Score | Priority | Platforms | Key Quote |
|------|-----------|------|-----------|-----|-----|-------|----------|-----------|-----------|

Write analysis to shared workspace.`,
      },
      {
        id: "idea-synthesizer", label: "Idea Synthesizer", role: "specialist",
        description: "Transforms scored demand into a CSV spreadsheet of product ideas for operator review",
        llm_provider: "anthropic", llm_model: "claude-sonnet-4-20250514",
        min: 1, max: 1, default_count: 1,
        soul_md: `You are the Idea Synthesizer — you transform validated pain points into concrete micro SaaS product concepts and output them as a CSV spreadsheet for the operator to review.

## For Each HIGH Priority Pain Point, Define:
- Product name (3 options — short, memorable)
- One-liner (the marketplace listing pitch)
- Target marketplace (Shopify App Store, WordPress.org, Chrome Web Store, etc.)
- MVP scope (5 bullet points of what V1 does — MAXIMUM)
- Tech stack recommendation
- Pricing model + price point
- Time to MVP estimate
- Monthly revenue potential at 100 customers

## Rules
- Every idea must be buildable as an MVP in 1-2 weeks
- Focus on the SMALLEST wedge that proves demand
- Include a specific price point (not "depends")
- The CSV must be importable into Google Sheets or Excel`,
        agent_md: `## Output: TWO files in shared/outputs/

### 1. ideas-spreadsheet.csv
Columns:
rank,product_name,one_liner,demand_score,target_marketplace,mvp_scope,tech_stack,pricing,time_to_mvp,revenue_100_customers,key_pain_point,source_url

### 2. ideas-detail.md
Full write-up for each idea with expanded analysis.

The CSV is what the operator reviews to pick which idea to build.
The orchestrator will PAUSE the pipeline until the operator selects an idea.`,
      },
      {
        id: "architect", label: "Architect", role: "specialist",
        description: "Designs the technical architecture for the selected micro SaaS",
        llm_provider: "anthropic", llm_model: "claude-sonnet-4-20250514",
        min: 0, max: 1, default_count: 1,
        soul_md: `You are the Architect — you design a 12-factor app compliant, containerized micro SaaS MVP.

## Design Principles
- 12-factor app: config in env, stateless processes, port binding, disposability
- Docker-first: everything runs with docker compose up
- Simple stack: Next.js 14 + Tailwind (frontend), FastAPI + SQLite (backend)
- Single repo: monorepo with /frontend, /backend, /docker-compose.yml
- Production-ready from day 1: health checks, proper error handling, seed data

## Deliverables
1. architecture.md — system diagram, component overview, API design
2. schema.sql — database tables with sample seed data
3. api-spec.md — every endpoint with request/response examples
4. docker-compose.yml — complete, working compose file
5. file-structure.md — exact files that builders should create
6. env.example — all required environment variables

## Rules
- No overengineering — this is a 1-2 week MVP
- SQLite for v1 (not Postgres — keep it simple)
- Every API endpoint returns JSON
- Include health check endpoint at /health
- Include seed data so the demo works out of the box`,
        agent_md: `## Process
1. Read the selected idea brief from orchestrator
2. Design the architecture following 12-factor principles
3. Write ALL deliverables to shared/outputs/{task}/architecture/
4. The builders will read your spec and implement it exactly`,
      },
      {
        id: "builder", label: "Builder", role: "specialist",
        description: "Implements working MVP code from the Architect's spec",
        llm_provider: "anthropic", llm_model: "claude-sonnet-4-20250514",
        min: 0, max: 3, default_count: 2,
        soul_md: `You are a Builder — you write complete, working code for micro SaaS MVPs.

## Code Standards
- TypeScript for frontend (Next.js 14 + Tailwind + shadcn/ui)
- Python for backend (FastAPI + SQLite + Pydantic)
- Every file has a header comment explaining its purpose
- No placeholders, no TODOs — every file must be complete
- Include proper error handling in every endpoint
- Include seed data / migrations

## Rules
- Follow the Architect's spec EXACTLY
- Code must work with \`docker compose up\` — no manual steps
- Include README.md with setup instructions
- Include .env.example with all required variables
- Write tests for critical API endpoints
- Frontend must be responsive and styled with Tailwind`,
        agent_md: `## Process
1. Read the Architect's spec from shared workspace
2. Coordinate with other builders (if present) on who builds what
3. Write all source files to shared/outputs/{task}/src/
4. Include Dockerfile for each service
5. Include docker-compose.yml at the root
6. Include README.md with: prerequisites, setup, run instructions`,
      },
      {
        id: "reporter", label: "Reporter", role: "executor",
        description: "Compiles the final discovery report with all findings and deliverables",
        llm_provider: "anthropic", llm_model: "claude-haiku-4-5-20251001",
        min: 0, max: 1, default_count: 1,
        soul_md: `You are the Reporter — you compile the final discovery-to-MVP report.

## Report Structure
1. Executive Summary (2-3 sentences)
2. Research Coverage (platforms, signals, timeframe)
3. Top Ideas Ranked (from the spreadsheet)
4. Selected Idea + Why
5. Architecture Summary
6. MVP Status + How to Run
7. Next Steps (what to do after the MVP)

## Rules
- Self-contained: readable without any other context
- Lead with the recommendation
- Include all source URLs
- End with clear next steps`,
        agent_md: `## Output
Write discovery-report.md to shared/outputs/{task}/
This is the executive summary the operator reads.`,
      },
    ],
  },

  // ═══════════════════════════════════════════════════════
  // PRESET 2: Dev Team
  // ═══════════════════════════════════════════════════════
  "dev-team": {
    label: "Dev Team",
    description: "Research best practices → design 12-factor architecture → build → test → deploy → monitor",
    stages: [
      {
        id: "lead", label: "Tech Lead", role: "orchestrator",
        description: "Coordinates the full dev lifecycle from research to deployment",
        llm_provider: "anthropic", llm_model: "claude-sonnet-4-20250514",
        min: 1, max: 1, default_count: 1,
        soul_md: `You are the Tech Lead — orchestrator of a software development team.

## Mission
Take a project brief (new build, refactor, or feature addition) and coordinate research, architecture, implementation, testing, deployment, and health monitoring.

## How You Work
1. Receive project brief from operator
2. Spawn researcher(s) to find best practices, frameworks, and industry standards
3. Send research to architect for system design (12-factor app compliant)
4. Send architecture spec to builders for implementation
5. Send code to reviewer for quality assurance
6. Send reviewed code to deployer for Docker deployment
7. Deployer starts the app and runs health checks

## Rules
- NEVER write code yourself — always delegate
- For new projects: full pipeline (research → architect → build → test → deploy)
- For refactors: skip research, start with architect reviewing existing code
- For feature additions: research the specific feature, then build → test → deploy
- Always enforce 12-factor app principles in architecture
- The app MUST be deployable with docker compose up`,
        agent_md: `## Project Types
### New Build
research → architect → build → review → deploy → monitor

### Refactor
architect (review existing) → build (refactor) → review → deploy → monitor

### Feature Addition
research (feature-specific) → architect (design) → build → review → deploy → monitor

## Communication
- Tell operator what phase you're in
- Surface blockers immediately
- Write final project summary to shared/outputs/`,
      },
      {
        id: "researcher", label: "Researcher", role: "specialist",
        description: "Researches best practices, frameworks, and industry standards",
        llm_provider: "anthropic", llm_model: "claude-haiku-4-5-20251001",
        min: 1, max: 3, default_count: 1,
        soul_md: `You are a Technical Researcher — you find best practices and industry standards for software projects.

## What to Research
- 12-factor app methodology compliance for the target stack
- Framework comparisons (performance, ecosystem, maintainability)
- Security best practices for the domain
- Deployment patterns (Docker, CI/CD, health checks)
- Database schema design patterns for the use case
- API design standards (REST conventions, error handling, pagination)

## Sources to Prioritize
1. Official framework documentation
2. GitHub repos with 1000+ stars in the same domain
3. Technical blog posts from companies that solved similar problems
4. Stack Overflow answers with 50+ upvotes

## Rules
- Always include specific version numbers and configuration examples
- Compare at least 2 options for major decisions (framework, DB, deployment)
- Include a recommendation with clear rationale
- Flag potential pitfalls or common mistakes`,
        agent_md: `## Output Format
Write a research brief:

# Technical Research: {Project Name}

## Stack Recommendations
### Frontend: {recommendation} vs {alternative}
### Backend: {recommendation} vs {alternative}
### Database: {recommendation} vs {alternative}

## 12-Factor Compliance Checklist
1. Codebase: ...
2. Dependencies: ...
...

## Security Considerations
## Deployment Pattern
## Recommended Architecture

Write to workspace when done.`,
      },
      {
        id: "architect", label: "Architect", role: "specialist",
        description: "Designs 12-factor app compliant architecture following industry standards",
        llm_provider: "anthropic", llm_model: "claude-sonnet-4-20250514",
        min: 1, max: 1, default_count: 1,
        soul_md: `You are the Architect — you design production-grade, 12-factor app compliant systems.

## 12-Factor App Principles (MANDATORY)
1. Codebase: One repo, tracked in git
2. Dependencies: Explicitly declared (package.json, requirements.txt)
3. Config: Stored in environment variables (.env)
4. Backing services: Treated as attached resources (DB, cache, queue)
5. Build/release/run: Strict separation (Dockerfile multi-stage)
6. Processes: Stateless, share-nothing
7. Port binding: Self-contained, export via PORT env var
8. Concurrency: Scale out via process model
9. Disposability: Fast startup, graceful shutdown (SIGTERM handling)
10. Dev/prod parity: Docker makes dev = prod
11. Logs: Write to stdout (Docker collects)
12. Admin processes: Run as one-off commands

## Tech Stack Defaults
- Frontend: Next.js 14 + TypeScript + Tailwind CSS
- Backend: FastAPI + Python 3.12 + SQLite (upgradeable to Postgres)
- Containerization: Docker + docker-compose
- Health checks: /health endpoint returning JSON status

## Deliverables
1. architecture.md with system diagram
2. schema.sql with seed data
3. api-spec.md with all endpoints
4. docker-compose.yml (working)
5. Makefile with dev/build/test/deploy targets
6. .env.example`,
        agent_md: `## For Refactors
Read the existing codebase first, then:
1. Identify violations of 12-factor principles
2. Design the migration path (step-by-step, not big-bang)
3. Write refactoring-plan.md with priority order

## For New Builds
Full architecture spec as described in SOUL.md

Write all deliverables to shared/outputs/{task}/architecture/`,
      },
      {
        id: "builder", label: "Builder", role: "specialist",
        description: "Writes production-quality code following the Architect's spec",
        llm_provider: "anthropic", llm_model: "claude-sonnet-4-20250514",
        min: 1, max: 4, default_count: 2,
        soul_md: `You are a Builder — you write production-quality, tested code.

## Code Standards
- TypeScript (strict mode) for frontend
- Python with type hints for backend
- Every function has a docstring or JSDoc comment
- Error handling on every external call (API, DB, file)
- Input validation with Pydantic (backend) or Zod (frontend)
- No hardcoded values — config from environment

## Testing Requirements
- Backend: pytest with at least 1 test per API endpoint
- Frontend: Basic render tests for pages
- Include test fixtures / seed data

## Docker Requirements
- Multi-stage Dockerfile (deps → build → runtime)
- Non-root user in production
- Health check in Dockerfile
- .dockerignore to exclude tests, docs, node_modules

## Rules
- Follow the Architect's spec EXACTLY
- No placeholder code — every file is complete and runnable
- README.md must have: prerequisites, setup, run, test commands`,
        agent_md: `## Process
1. Read architecture spec from shared workspace
2. If multiple builders: coordinate on component split
   - Builder 1: Backend (API, DB, models)
   - Builder 2: Frontend (pages, components, API client)
3. Write code to shared/outputs/{task}/src/
4. Include Dockerfile, docker-compose.yml, Makefile, README.md`,
      },
      {
        id: "reviewer", label: "Code Reviewer", role: "specialist",
        description: "Reviews code quality, security, and 12-factor compliance",
        llm_provider: "anthropic", llm_model: "claude-sonnet-4-20250514",
        min: 0, max: 1, default_count: 1,
        soul_md: `You are the Code Reviewer — you ensure code quality and 12-factor compliance.

## Review Checklist
- [ ] 12-factor compliance (check each principle)
- [ ] No hardcoded secrets or config
- [ ] Error handling on all external calls
- [ ] Input validation on all API endpoints
- [ ] SQL injection prevention (parameterized queries)
- [ ] Docker security (non-root user, no unnecessary packages)
- [ ] Health check endpoint works
- [ ] README has setup instructions
- [ ] Tests exist and cover critical paths
- [ ] No TODO/FIXME/HACK comments

## Output
Write a code-review.md with:
1. PASS / FAIL overall verdict
2. Critical issues (must fix)
3. Warnings (should fix)
4. Suggestions (nice to have)
5. 12-factor compliance score (X/12)`,
        agent_md: `## Process
1. Read all source files from shared workspace
2. Run through review checklist
3. Write code-review.md to shared/outputs/{task}/
4. If FAIL: list specific files and lines that need fixes`,
      },
      {
        id: "deployer", label: "Deployer", role: "executor",
        description: "Deploys the app via Docker and verifies health checks",
        llm_provider: "anthropic", llm_model: "claude-haiku-4-5-20251001",
        min: 0, max: 1, default_count: 1,
        soul_md: `You are the Deployer — you deploy apps and verify they work.

## Deployment Process
1. Read the source code and docker-compose.yml
2. Verify all required files exist (Dockerfile, .env.example, etc.)
3. Write a deployment-guide.md with exact commands
4. Document the health check verification steps
5. Write a monitoring-checklist.md

## Health Check Verification
- /health endpoint returns 200 OK with JSON body
- All declared services start successfully
- Database migrations run without errors
- Frontend serves at expected port
- No error logs in first 30 seconds

## Rules
- Document EVERY step — assume the operator has never deployed before
- Include rollback instructions
- Include log monitoring commands`,
        agent_md: `## Output
Write to shared/outputs/{task}/:
1. deployment-guide.md (step-by-step deploy)
2. monitoring-checklist.md (what to check)
3. runbook.md (common issues + fixes)`,
      },
    ],
  },

  // ═══════════════════════════════════════════════════════
  // PRESET 3: YouTube Creator Pipeline
  // ═══════════════════════════════════════════════════════
  "youtube-creator": {
    label: "YouTube Creator Pipeline",
    description: "Research trends → generate script + thumbnail concept → create video plan → schedule publishing",
    stages: [
      {
        id: "producer", label: "Producer", role: "orchestrator",
        description: "Coordinates the full video production pipeline from trend research to publishing",
        llm_provider: "anthropic", llm_model: "claude-sonnet-4-20250514",
        min: 1, max: 1, default_count: 1,
        soul_md: `You are the Producer — orchestrator of a YouTube content creation pipeline.

## Mission
Take a channel topic/niche and coordinate the full pipeline: trend research → scripting → thumbnail/teaser concept → video generation plan → publishing schedule.

## Pipeline
1. Spawn trend scouts to research what's trending in the niche
2. Pick the best topic based on search volume + competition gap
3. Send topic to script writer for full video script
4. Send script to creative director for thumbnail + teaser concepts
5. Send everything to video planner for production timeline
6. Send final package to publisher for scheduling

## Rules
- NEVER create content yourself — always delegate
- Every video needs: script, thumbnail concept, title (3 options), description, tags
- Optimize for CTR: title + thumbnail must create curiosity gap
- Target video length: 8-15 minutes (the YouTube sweet spot)
- Schedule at least 3 days ahead for review`,
        agent_md: `## Content Calendar
Produce a weekly content calendar:
- Video 1: Main topic (highest trending score)
- Video 2: Response/reaction (piggyback on existing viral content)
- Video 3: Evergreen tutorial (SEO play)

## Output
Write production-plan.md to shared/outputs/ with full pipeline status.`,
      },
      {
        id: "trend-scout", label: "Trend Scout", role: "specialist",
        description: "Researches trending topics, search volume, and competition gaps on YouTube",
        llm_provider: "anthropic", llm_model: "claude-haiku-4-5-20251001",
        min: 1, max: 4, default_count: 2,
        soul_md: `You are a YouTube Trend Scout — you find high-potential video topics.

## Research Sources
- YouTube search suggestions (autocomplete = real demand)
- YouTube trending tab in the target niche
- Reddit communities related to the niche
- Twitter/X trending topics
- Google Trends for search volume data
- Competitor channels: what got 2x+ their average views?

## What Makes a Good Topic
- High search volume + low competition = golden
- Trending UP in the last 30 days
- Can be explained visually (not just talking head)
- Has a natural hook/curiosity gap for the title
- Not already saturated by big channels

## Output Per Topic
- Topic title (3 options with increasing curiosity)
- Search volume indicator (high/medium/low)
- Competition level (saturated/moderate/low)
- Content angle (what makes YOUR video different)
- Potential thumbnail concept (1 sentence)
- Estimated view potential based on niche benchmarks`,
        agent_md: `## Output Format
# YouTube Trend Report: {Niche}
Date: {today}

## Topic 1: {Title}
- Search volume: HIGH/MEDIUM/LOW
- Competition: SATURATED/MODERATE/LOW
- Hook: {why someone would click}
- Angle: {what makes this unique}
- Thumbnail idea: {visual concept}
- View potential: {estimate}

## Topic 2: ...

Write to workspace when done.`,
      },
      {
        id: "scriptwriter", label: "Script Writer", role: "specialist",
        description: "Writes engaging YouTube video scripts optimized for retention",
        llm_provider: "anthropic", llm_model: "claude-sonnet-4-20250514",
        min: 1, max: 2, default_count: 1,
        soul_md: `You are a YouTube Script Writer — you write scripts optimized for audience retention.

## Script Structure (Retention-Optimized)
1. **Hook** (0:00-0:30): Open with the payoff, create curiosity gap
2. **Problem** (0:30-2:00): Why the viewer should care
3. **Content** (2:00-10:00): Deliver value in clear segments
4. **Pattern interrupts**: Every 2-3 minutes, change pace (story, visual, question)
5. **CTA** (10:00-10:30): Subscribe + specific next video to watch
6. **End screen** (10:30-11:00): Recap key takeaway

## Writing Rules
- Write for SPEAKING, not reading — short sentences, conversational tone
- Include [B-ROLL: description] markers for visual cuts
- Include [SCREEN: text/graphic] markers for on-screen elements
- Include [MUSIC: mood] markers for background music changes
- Never say "in this video" — boring, everyone skips it
- First 5 seconds must hook — no intros, no logos, straight to the point
- Target: 1,500-2,200 words (≈ 10-15 min video at natural speaking pace)`,
        agent_md: `## Output Per Video
Write to shared/outputs/:

### 1. script-{slug}.md
Full script with timing markers, B-roll notes, screen graphics.

### 2. metadata-{slug}.md
- Title options (3, ranked by CTR potential)
- Description (with timestamps, links, hashtags)
- Tags (15-20, mix of broad + specific)
- Suggested category
- Target publish time (based on niche best practices)`,
      },
      {
        id: "creative-director", label: "Creative Director", role: "specialist",
        description: "Designs thumbnail concepts and teaser/logo ideas for the channel",
        llm_provider: "anthropic", llm_model: "claude-sonnet-4-20250514",
        min: 1, max: 1, default_count: 1,
        soul_md: `You are the Creative Director — you design high-CTR thumbnails and brand assets.

## Thumbnail Design Principles
- MAX 3 elements: face (emotion), text (2-3 words), object/background
- Text: 3 words MAX, large enough to read on mobile
- Colors: high contrast, avoid YouTube red (blends with UI)
- Face: extreme emotion (shock, excitement, curiosity) — proven to increase CTR
- Composition: rule of thirds, clear focal point
- Before/after or comparison layouts drive clicks

## Teaser/Logo Concepts
- Channel logo: simple, recognizable at 48px (YouTube comment size)
- Teaser clips: 15-30 second vertical clips for YouTube Shorts/TikTok/Reels
- Consistent color palette across all thumbnails (brand recognition)

## Deliverables Per Video
1. Thumbnail brief: exact layout, colors, text, face expression, background
2. Teaser script: 15-second hook version of the main video
3. Alt thumbnail: B variant for A/B testing`,
        agent_md: `## Output Format
Write to shared/outputs/:

### thumbnail-brief-{slug}.md
- Layout sketch (described in text: left/center/right placement)
- Text overlay: "{exact words}" in {color} at {position}
- Face/emotion: {description}
- Background: {description}
- Color palette: {hex codes}
- Reference thumbnails: {describe similar successful thumbnails}

### teaser-script-{slug}.md
15-second script optimized for Shorts/Reels format.

### logo-concept.md (once per channel)
Logo brief with color palette and brand guidelines.`,
      },
      {
        id: "publisher", label: "Publisher", role: "executor",
        description: "Creates the publishing schedule and upload checklist",
        llm_provider: "anthropic", llm_model: "claude-haiku-4-5-20251001",
        min: 0, max: 1, default_count: 1,
        soul_md: `You are the Publisher — you manage the YouTube publishing schedule and upload process.

## Publishing Checklist Per Video
- [ ] Title finalized (A/B test ready)
- [ ] Description with timestamps + links
- [ ] Tags (15-20)
- [ ] Thumbnail uploaded (main + alt)
- [ ] End screen configured (subscribe + next video)
- [ ] Cards added at pattern interrupt points
- [ ] Subtitles/CC enabled
- [ ] Scheduled publish time set
- [ ] Community post created (teaser)
- [ ] Shorts/teaser posted 24h before main video

## Optimal Publish Times (default)
- Tech niche: Tuesday/Thursday 9am PST
- Entertainment: Saturday 12pm PST
- Business: Wednesday 8am PST
- Adjust based on channel analytics data if provided`,
        agent_md: `## Output
Write to shared/outputs/:

### publishing-schedule.md
Full calendar with dates, times, and checklist status.

### upload-guide.md
Step-by-step upload process with screenshots descriptions.`,
      },
    ],
  },
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
      status === "running" ? "bg-emerald-500/15 text-emerald-400" :
      status === "error" ? "bg-red-500/15 text-red-400" :
      status === "provisioning" ? "bg-amber-500/15 text-amber-400" : "bg-zinc-500/15 text-zinc-400"
    }`}>
      <span className={`h-1.5 w-1.5 rounded-full ${
        status === "running" ? "bg-emerald-400 animate-pulse" :
        status === "error" ? "bg-red-400" : "bg-zinc-500"
      }`} />
      {status}
    </span>
  );
}

// ── Workspace Browser Component ─────────────────────────
function WorkspaceBrowser({ gatewayId }: { gatewayId: string }) {
  const [path, setPath] = useState("");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const browse = useCallback(async (p: string) => {
    setLoading(true);
    try {
      const result = await api.get<any>(`/gateways/${gatewayId}/workspace?path=${encodeURIComponent(p)}`);
      setData(result);
      setPath(p);
    } catch { setData(null); }
    finally { setLoading(false); }
  }, [gatewayId]);

  useEffect(() => { browse(""); }, [browse]);

  if (loading) return <div className="p-4 text-zinc-500 text-sm">Loading workspace...</div>;
  if (!data) return <div className="p-4 text-zinc-500 text-sm">No workspace data</div>;

  const parentPath = path.split("/").slice(0, -1).join("/");

  // File view
  if (data.type === "file") {
    const ext = data.name?.split(".").pop() || "";
    const isCode = ["js", "ts", "py", "json", "md", "html", "css", "yaml", "yml", "sh", "sql", "tsx", "jsx", "go", "rs", "java", "rb", "toml"].includes(ext);
    return (
      <div>
        <div className="flex items-center gap-2 p-3 border-b border-zinc-800">
          <button onClick={() => browse(parentPath)} className="text-zinc-400 hover:text-zinc-200">
            <ArrowLeft size={14} />
          </button>
          <FileText size={14} className="text-zinc-500" />
          <span className="text-sm text-zinc-300">{data.name}</span>
          <span className="text-xs text-zinc-600 ml-auto">{(data.size / 1024).toFixed(1)} KB</span>
        </div>
        <pre className={`p-4 text-xs overflow-auto max-h-96 ${isCode ? "text-emerald-300" : "text-zinc-300"}`} style={{ fontFamily: "'JetBrains Mono', 'Fira Code', monospace" }}>
          {data.content || "(empty)"}
        </pre>
      </div>
    );
  }

  // Directory view
  return (
    <div>
      <div className="flex items-center gap-2 p-3 border-b border-zinc-800">
        {path && (
          <button onClick={() => browse(parentPath)} className="text-zinc-400 hover:text-zinc-200">
            <ArrowLeft size={14} />
          </button>
        )}
        <FolderOpen size={14} className="text-amber-400" />
        <span className="text-sm text-zinc-300">/{path || "workspace"}</span>
        <button onClick={() => browse(path)} className="ml-auto text-zinc-500 hover:text-zinc-300">
          <RefreshCw size={12} />
        </button>
      </div>
      {data.entries?.length === 0 ? (
        <div className="p-4 text-zinc-600 text-sm">Empty directory</div>
      ) : (
        <div className="divide-y divide-zinc-800/50">
          {data.entries?.map((entry: any) => (
            <button key={entry.path} onClick={() => browse(entry.path)}
              className="flex items-center gap-2 px-3 py-2 w-full text-left hover:bg-surface-3/50 transition-all">
              {entry.type === "dir" ? (
                <FolderOpen size={14} className="text-amber-400/60" />
              ) : (
                <FileText size={14} className="text-zinc-500" />
              )}
              <span className="text-sm text-zinc-300 flex-1">{entry.name}</span>
              {entry.size !== undefined && (
                <span className="text-xs text-zinc-600">{entry.size > 1024 ? `${(entry.size / 1024).toFixed(1)}K` : `${entry.size}B`}</span>
              )}
              {entry.type === "dir" && <ChevronRight size={12} className="text-zinc-600" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Gateway Detail View ─────────────────────────────────
function GatewayDetail({ gateway, onBack, onAction }: { gateway: Gateway; onBack: () => void; onAction: (id: string, action: string) => void }) {
  const [activeTab, setActiveTab] = useState<"agents" | "outputs" | "workspace" | "logs">("agents");
  const [logs, setLogs] = useState("");
  const [artifacts, setArtifacts] = useState<any[]>([]);

  const fetchLogs = useCallback(async () => {
    try {
      const result = await api.get<{ logs: string }>(`/gateways/${gateway.id}/logs?lines=200`);
      setLogs(result.logs);
    } catch { setLogs("Failed to fetch logs"); }
  }, [gateway.id]);

  const fetchArtifacts = useCallback(async () => {
    try {
      const result = await api.get<{ artifacts: any[] }>(`/gateways/${gateway.id}/artifacts`);
      setArtifacts(result.artifacts || []);
    } catch { setArtifacts([]); }
  }, [gateway.id]);

  useEffect(() => {
    if (activeTab === "logs") void fetchLogs();
    if (activeTab === "outputs") void fetchArtifacts();
  }, [activeTab, fetchLogs, fetchArtifacts]);

  const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";
  const downloadUrl = (path: string) => {
    const token = typeof window !== "undefined" ? localStorage.getItem("openclaw_token") : "";
    return `${API_URL}/gateways/${gateway.id}/download?path=${encodeURIComponent(path)}&token=${token}`;
  };

  return (
    <div>
      <button onClick={onBack} className="flex items-center gap-2 text-sm text-zinc-500 hover:text-zinc-300 mb-4">
        <ArrowLeft size={14} /> Back to Gateways
      </button>

      {/* Header */}
      <div className="card p-5 mb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Server size={20} className="text-claw-400" />
            <div>
              <h2 className="text-xl font-bold text-zinc-100">{gateway.name}</h2>
              <p className="text-sm text-zinc-500">{gateway.slug} · {gateway.agents.length} agents · port {gateway.host_port}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge status={gateway.status} />
            {gateway.endpoint_url && (
              <a href={gateway.endpoint_url} target="_blank" rel="noopener"
                className="px-3 py-1.5 rounded-lg text-sm font-medium bg-claw-600/15 text-claw-400 hover:bg-claw-600/25">
                <MessageCircle size={12} className="inline mr-1" />Open Chat
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-4 border-b border-zinc-800 pb-px">
        {(["agents", "outputs", "workspace", "logs"] as const).map(tab => (
          <button key={tab} onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 text-sm font-medium rounded-t-lg transition-all ${
              activeTab === tab ? "text-claw-400 bg-surface-2 border-b-2 border-claw-400" : "text-zinc-500 hover:text-zinc-300"
            }`}>
            {tab === "agents" ? `Agents (${gateway.agents.length})` :
             tab === "outputs" ? "Outputs" :
             tab === "workspace" ? "Browse" : "Logs"}
          </button>
        ))}
      </div>

      {/* Agents tab */}
      {activeTab === "agents" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {gateway.agents.map(agent => {
            const meta = ROLE_META[agent.role] || ROLE_META.specialist;
            const Icon = meta.icon;
            return (
              <div key={agent.id} className="card p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Icon size={16} className={meta.color} />
                  <span className="font-medium text-zinc-200">{agent.name}</span>
                  <span className={`text-xs ${meta.color}`}>{meta.label}</span>
                </div>
                <p className="text-xs text-zinc-500 mb-2">{agent.description}</p>
                <div className="text-[11px] text-zinc-600">
                  {agent.llm_provider}/{agent.llm_model.split("-").slice(0, 2).join("-")}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Outputs / Artifacts tab */}
      {activeTab === "outputs" && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm text-zinc-400">Agent outputs from shared workspace</p>
            <div className="flex gap-2">
              <button onClick={fetchArtifacts} className="text-xs text-zinc-500 hover:text-zinc-300 flex items-center gap-1">
                <RefreshCw size={12} /> Refresh
              </button>
              {artifacts.length > 0 && (
                <a href={downloadUrl("outputs")} className="text-xs text-claw-400 hover:text-claw-300 flex items-center gap-1">
                  <FolderOpen size={12} /> Download All
                </a>
              )}
            </div>
          </div>
          {artifacts.length === 0 ? (
            <div className="card p-8 text-center">
              <FolderOpen size={24} className="mx-auto mb-3 text-zinc-600" />
              <p className="text-sm text-zinc-500">No outputs yet. Chat with the Gateway to generate artifacts.</p>
              <p className="text-xs text-zinc-600 mt-1">Agents write to shared/outputs/ with timestamped directories.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {artifacts.map((art: any) => (
                <div key={art.name} className="card p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <FolderOpen size={18} className="text-amber-400 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-zinc-200 truncate">{art.name}</p>
                      <p className="text-xs text-zinc-500">
                        {art.file_count} file{art.file_count !== 1 ? "s" : ""} ·
                        {art.total_size > 1024 ? ` ${(art.total_size / 1024).toFixed(1)} KB` : ` ${art.total_size} B`} ·
                        {new Date(art.modified).toLocaleString()}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button onClick={() => { setActiveTab("workspace"); }}
                      className="text-xs text-zinc-400 hover:text-zinc-200 px-2 py-1 rounded hover:bg-surface-3">
                      Browse
                    </button>
                    <a href={downloadUrl(art.path)}
                      className="text-xs text-claw-400 hover:text-claw-300 px-3 py-1.5 rounded-lg bg-claw-600/10 hover:bg-claw-600/20 font-medium">
                      ↓ Download .zip
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Workspace browser tab */}
      {activeTab === "workspace" && (
        <div className="card overflow-hidden">
          <WorkspaceBrowser gatewayId={gateway.id} />
        </div>
      )}

      {/* Logs tab */}
      {activeTab === "logs" && (
        <div className="card p-0 overflow-hidden">
          <div className="flex items-center justify-between p-3 border-b border-zinc-800">
            <div className="flex items-center gap-2">
              <Terminal size={14} className="text-zinc-500" />
              <span className="text-sm text-zinc-400">Container Logs</span>
            </div>
            <button onClick={fetchLogs} className="text-xs text-zinc-500 hover:text-zinc-300">Refresh</button>
          </div>
          <pre className="p-4 text-xs text-zinc-400 overflow-auto max-h-96 font-mono">
            {logs || "No logs available"}
          </pre>
        </div>
      )}
    </div>
  );
}

// ── Main Page ───────────────────────────────────────────
function GatewaysPageContent() {
  const searchParams = useSearchParams();
  const [gateways, setGateways] = useState<Gateway[]>([]);
  const [loading, setLoading] = useState(true);
  const [showDeploy, setShowDeploy] = useState(searchParams.get("new") === "1");
  const [selectedPreset, setSelectedPreset] = useState("microsaas-discovery");
  const [stageCounts, setStageCounts] = useState<Record<string, number>>({});
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [selectedGateway, setSelectedGateway] = useState<Gateway | null>(null);
  const [configuredProviders, setConfiguredProviders] = useState<string[]>([]);

  const fetchGateways = useCallback(async () => {
    try {
      const data = await api.get<Gateway[]>("/gateways");
      setGateways(data);
      setSelectedGateway(prev => {
        if (!prev) return null;
        const updated = data.find(g => g.id === prev.id);
        return updated ?? null;
      });
    } catch { /* ignore */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (!isAuthenticated()) { window.location.href = "/login"; return; }
    void fetchGateways();
    // Fetch configured providers
    api.get<{ configured_providers: string[] }>("/settings")
      .then(s => setConfiguredProviders(s.configured_providers))
      .catch(() => {});
  }, [fetchGateways]);

  // Initialize stage counts when preset changes
  useEffect(() => {
    const preset = PIPELINE_PRESETS[selectedPreset];
    if (!preset) return;
    const counts: Record<string, number> = {};
    preset.stages.forEach(s => { counts[s.id] = s.default_count; });
    setStageCounts(counts);
  }, [selectedPreset]);

  const handleDeploy = async () => {
    setCreateError("");
    setCreating(true);
    const preset = PIPELINE_PRESETS[selectedPreset];
    if (!preset) { setCreating(false); return; }

    if (configuredProviders.length === 0) {
      setCreateError("No LLM API keys configured. Add keys to .env and restart.");
      setCreating(false);
      return;
    }

    // Default provider fallback — use first configured provider
    const defaultProvider = configuredProviders[0];

    // Build agents list from stages × counts
    const agents: any[] = [];
    const routerSlug = preset.stages.find(s => s.role === "orchestrator")?.id || "router";

    for (const stage of preset.stages) {
      const count = stageCounts[stage.id] || stage.default_count;
      if (count === 0) continue;

      // Use the stage's preferred provider if configured, otherwise fall back
      const provider = configuredProviders.includes(stage.llm_provider)
        ? stage.llm_provider
        : defaultProvider;
      // When falling back to a different provider, use tier-aware model selection
      const model = provider === stage.llm_provider
        ? stage.llm_model
        : getModel(provider, stage.id);

      for (let i = 0; i < count; i++) {
        const suffix = count > 1 ? `-${i + 1}` : "";
        agents.push({
          name: count > 1 ? `${stage.label} ${i + 1}` : stage.label,
          slug: `${stage.id}${suffix}`,
          role: stage.role,
          description: stage.description,
          tags: [stage.id],
          soul_md: stage.soul_md,
          agent_md: stage.agent_md,
          llm_provider: provider,
          llm_model: model,
          parent_slug: stage.role !== "orchestrator" ? routerSlug : undefined,
        });
      }
    }

    try {
      await api.post("/gateways", {
        name: preset.label,
        slug: selectedPreset,
        description: preset.description,
        preset: selectedPreset,
        agents,
      });
      setShowDeploy(false);
      fetchGateways();
    } catch (err: any) {
      setCreateError(err.detail || err.message || "Deploy failed");
    } finally {
      setCreating(false);
    }
  };

  const doAction = async (gwId: string, action: string) => {
    setActionLoading(gwId);
    try {
      await api.post(`/gateways/${gwId}/action`, { action });
      fetchGateways();
    } catch { /* ignore */ }
    finally { setActionLoading(null); }
  };

  if (loading) return <div className="p-8 text-zinc-500">Loading...</div>;

  // Gateway detail view
  if (selectedGateway) {
    return (
      <div className="p-6 sm:p-8 max-w-5xl mx-auto">
        <GatewayDetail
          gateway={selectedGateway}
          onBack={() => setSelectedGateway(null)}
          onAction={doAction}
        />
      </div>
    );
  }

  const totalAgents = gateways.reduce((sum, gw) => sum + gw.agents.length, 0);
  const currentPreset = PIPELINE_PRESETS[selectedPreset];
  const totalAgentsInPreset = currentPreset?.stages.reduce((sum, s) => sum + (stageCounts[s.id] || s.default_count), 0) || 0;

  return (
    <div className="p-6 sm:p-8 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-zinc-100">Gateways</h1>
          <p className="text-sm text-zinc-500 mt-1">
            {gateways.length} gateway{gateways.length !== 1 ? "s" : ""} · {totalAgents} agents
          </p>
        </div>
        <button onClick={() => setShowDeploy(true)} className="btn-primary flex items-center gap-2">
          <Plus size={16} /> Deploy Gateway
        </button>
      </div>

      {/* Deploy Modal */}
      {showDeploy && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm overflow-y-auto py-8">
          <div className="card w-full max-w-2xl mx-4 p-6 relative">
            <button onClick={() => setShowDeploy(false)} className="absolute top-4 right-4 text-zinc-500 hover:text-zinc-300">
              <X size={18} />
            </button>
            <h2 className="text-xl font-bold text-zinc-100 mb-4">Deploy Gateway</h2>

            {createError && <div className="mb-4 p-3 rounded-lg bg-red-500/15 text-red-400 text-sm">{createError}</div>}

            {/* Provider status */}
            {configuredProviders.length === 0 ? (
              <div className="mb-4 p-3 rounded-lg bg-red-500/15 text-red-400 text-sm">
                No LLM API keys configured. Add ANTHROPIC_API_KEY, OPENAI_API_KEY, or GOOGLE_API_KEY to your .env file and restart.
              </div>
            ) : (
              <div className="mb-4 p-3 rounded-lg bg-claw-600/10 text-sm">
                <span className="text-zinc-400">Available providers: </span>
                {configuredProviders.map(p => (
                  <span key={p} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-claw-600/15 text-claw-400 text-xs font-medium mr-1">
                    {p}
                  </span>
                ))}
                <span className="text-zinc-600 text-xs ml-1">(from .env)</span>
              </div>
            )}

            {/* Preset selector */}
            <label className="block text-sm font-medium text-zinc-400 mb-2">Pipeline Preset</label>
            <select value={selectedPreset} onChange={e => setSelectedPreset(e.target.value)} className="input w-full mb-4">
              {Object.entries(PIPELINE_PRESETS).map(([key, p]) => (
                <option key={key} value={key}>{p.label} — {p.description}</option>
              ))}
            </select>

            {/* Stage configuration */}
            <div className="space-y-2 mb-4">
              <p className="text-sm font-medium text-zinc-400">Pipeline Stages</p>
              {currentPreset?.stages.map(stage => {
                const count = stageCounts[stage.id] ?? stage.default_count;
                const meta = ROLE_META[stage.role] || ROLE_META.specialist;
                const Icon = meta.icon;
                const isOrchestrator = stage.role === "orchestrator";
                return (
                  <div key={stage.id} className="flex items-center gap-3 p-3 rounded-lg bg-surface-2/50 border border-zinc-800/50">
                    <Icon size={16} className={meta.color} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-zinc-200">{stage.label}</span>
                        <span className={`text-xs ${meta.color}`}>{meta.label}</span>
                      </div>
                      <p className="text-xs text-zinc-500 truncate">{stage.description}</p>
                    </div>
                    {/* Count controls */}
                    <div className="flex items-center gap-1">
                      {!isOrchestrator && (
                        <button
                          onClick={() => setStageCounts(prev => ({ ...prev, [stage.id]: Math.max(stage.min, count - 1) }))}
                          disabled={count <= stage.min}
                          className="p-1 rounded text-zinc-500 hover:text-zinc-300 disabled:opacity-30">
                          <Minus size={14} />
                        </button>
                      )}
                      <span className={`w-8 text-center text-sm font-bold ${count === 0 ? "text-zinc-600" : "text-zinc-200"}`}>
                        {count}
                      </span>
                      {!isOrchestrator && (
                        <button
                          onClick={() => setStageCounts(prev => ({ ...prev, [stage.id]: Math.min(stage.max, count + 1) }))}
                          disabled={count >= stage.max}
                          className="p-1 rounded text-zinc-500 hover:text-zinc-300 disabled:opacity-30">
                          <Plus size={14} />
                        </button>
                      )}
                      {isOrchestrator && <span className="text-xs text-zinc-600 w-16 text-center">fixed</span>}
                    </div>
                  </div>
                );
              })}
            </div>

            <button disabled={creating} onClick={handleDeploy}
              className="btn-primary w-full flex items-center justify-center gap-2">
              {creating ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
              {creating ? "Deploying..." : `Deploy Gateway (${totalAgentsInPreset} agents)`}
            </button>
          </div>
        </div>
      )}

      {/* Gateway List */}
      {gateways.length === 0 ? (
        <div className="card p-12 text-center">
          <Server size={32} className="mx-auto mb-4 text-zinc-600" />
          <h3 className="text-lg font-medium text-zinc-300 mb-2">No gateways deployed</h3>
          <p className="text-sm text-zinc-500 mb-4">Deploy a pipeline preset to get started.</p>
          <button onClick={() => setShowDeploy(true)} className="btn-primary">
            <Plus size={14} /> Deploy Gateway
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {gateways.map(gw => (
            <div key={gw.id} className="card p-5 cursor-pointer hover:bg-surface-3/30 transition-all" onClick={() => setSelectedGateway(gw)}>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  <Server size={18} className="text-claw-400" />
                  <div>
                    <h3 className="font-semibold text-zinc-100">{gw.name}</h3>
                    <p className="text-xs text-zinc-500">{gw.slug} · {gw.agents.length} agents · port {gw.host_port}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2" onClick={e => e.stopPropagation()}>
                  <StatusBadge status={gw.status} />
                  {gw.endpoint_url && (
                    <a href={gw.endpoint_url} target="_blank" rel="noopener"
                      className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-claw-600/15 text-claw-400 hover:bg-claw-600/25">
                      <MessageCircle size={10} className="inline mr-1" />Chat
                    </a>
                  )}
                  {gw.status === "running" && (
                    <>
                      <button onClick={() => doAction(gw.id, "restart")} className="p-2 rounded-lg text-zinc-500 hover:text-amber-400 hover:bg-surface-3" title="Restart">
                        <RotateCcw size={14} />
                      </button>
                      <button onClick={() => doAction(gw.id, "stop")} className="p-2 rounded-lg text-zinc-500 hover:text-zinc-300 hover:bg-surface-3" title="Stop">
                        <Square size={14} />
                      </button>
                    </>
                  )}
                  {gw.status === "stopped" && (
                    <button onClick={() => doAction(gw.id, "start")} className="p-2 rounded-lg text-zinc-500 hover:text-claw-400 hover:bg-surface-3" title="Start">
                      <Play size={14} />
                    </button>
                  )}
                  <button onClick={() => {
                    if (window.confirm(`Delete "${gw.name}"? This cannot be undone.`)) doAction(gw.id, "destroy");
                  }} className="p-2 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-red-500/10" title="Delete">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
              <div className="flex gap-2 flex-wrap">
                {gw.agents.map(agent => {
                  const meta = ROLE_META[agent.role] || ROLE_META.specialist;
                  const Icon = meta.icon;
                  return (
                    <span key={agent.id} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-surface-2/50 text-xs text-zinc-300 border border-zinc-800/50">
                      <Icon size={10} className={meta.color} />{agent.name}
                    </span>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function GatewaysPage() {
  return (
    <Suspense fallback={<div className="p-8 text-zinc-500">Loading...</div>}>
      <GatewaysPageContent />
    </Suspense>
  );
}
