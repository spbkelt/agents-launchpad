# Extending the Agent Fleet — Role Patterns & Scaling Guide

> How to grow from 3 starter agents to a 19+ agent fleet organized by function.

---

## The Three-Tier Role Model

Every agent belongs to one of three roles — matching how real teams work.

```
  ORCHESTRATORS (coordinate and plan)
        │ delegates tasks
        ▼
  SPECIALISTS (do the actual work)
        │ hands off deliverables
        ▼
  EXECUTORS (get things done — publish, deploy, distribute)
```

---

## Starter Fleet (3 agents — start here)

Get these reliable for a full week before expanding.

| Agent | Role | Slug | Purpose |
|-------|------|------|---------|
| **Commander** | orchestrator | `commander` | Routes tasks, monitors outputs |
| **Scout** | specialist | `scout` | Research: trends, market gaps |
| **Scribe** | specialist | `scribe` | Content: blogs, scripts, copy |

---

## Full Fleet (19+ agents by function)

### Orchestrators

| Agent | Slug | Function |
|-------|------|----------|
| Commander | `commander` | Main coordinator |
| Strategist | `strategist` | Blue ocean strategy |
| Lean Coach | `lean-coach` | Agile workflow optimization |
| Critic | `critic` | Challenges assumptions |

### Specialists

| Agent | Slug | Function |
|-------|------|----------|
| Scribe | `scribe` | Content (video, blogs, copy) |
| Maker | `maker` | Digital products (GPTs, templates) |
| Scout | `scout` | Research (trends, opportunities) |
| Builder | `builder` | Development (apps, tools) |
| Closer | `closer` | Sales (outreach, proposals) |
| Listener | `listener` | Feedback collection |
| Checker | `checker` | Fact-checking, verification |
| Thumbgen | `thumbgen` | Thumbnail concepts |
| Brief Writer | `brief-writer` | Editor briefs from scripts |

### Executors

| Agent | Slug | Function |
|-------|------|----------|
| Shipper | `shipper` | Publishes content |
| Promoter | `promoter` | Marketing campaigns |
| Refiner | `refiner` | Iterates on products |
| Broadcaster | `broadcaster` | Cross-platform distribution |

### Devil's Advocates

| Agent | Slug | Function |
|-------|------|----------|
| Contrarian | `contrarian` | Contrarian angles |
| Auditor | `auditor` | Quality and compliance audit |

---

## Use Case: Content Pipeline

11 agents collaborate to produce, verify, and ship content.

```
  ┌──────────────┐
  │   COMMANDER   │  ← "create video about AI agents"
  │  orchestrator │
  └──────┬───────┘
         │
    ┌────┴────┬──────────┬──────────┐
    ▼         ▼          ▼          ▼
┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐
│ SCOUT  │ │BUILDER │ │ CLOSER │ │  ...   │
│research│ │  dev   │ │ sales  │ │(idle)  │
└───┬────┘ └────────┘ └────────┘ └────────┘
    │ trend report
    ▼
┌────────┐
│CHECKER │ ← verifies sources
└───┬────┘
    │ verified research
    ▼
┌────────┐
│ SCRIBE │ ← writes script + blog
└───┬────┘
    │ finished content
    ├───────────┬───────────┬──────────────┐
    ▼           ▼           ▼              ▼
┌─────────┐ ┌─────────┐ ┌─────────┐ ┌──────────┐
│ SHIPPER │ │  BRIEF  │ │THUMBGEN │ │  SHARED  │
│ publish │ │ WRITER  │ │concepts │ │WORKSPACE │
└─────────┘ └────┬────┘ └────┬────┘ └──────────┘
                 │ brief     │ images
                 ▼           ▼
          ┌───────────┐ ┌───────────┐
          │  (human)  │ │  (human)  │
          │  editor   │ │ designer  │
          └───────────┘ └───────────┘
```

---

## Cost-Optimized Model Assignment

Match model to task complexity — cuts fleet costs 60-80%.

| Complexity | Model | Cost (per M output) | Agents |
|-----------|-------|---------------------|--------|
| Strategic | Claude Sonnet 4 | ~$15 | Commander, Strategist, Critic |
| Writing | Claude Sonnet 4 | ~$15 | Scribe |
| General | Gemini 2.5 Flash | ~$0.15 | Scout, Checker, Listener |
| Coding | GPT-4o | ~$10 | Builder |
| Execution | Gemini 2.5 Flash | ~$0.15 | Shipper, Broadcaster, Refiner |
| Simple | GPT-4o-mini | ~$0.60 | Thumbgen, Brief Writer |

---

## Scaling Rules

1. **Build the orchestrator before adding more than 3 agents.** Without coordination, agents overlap and waste credits.
2. **Start with 3 (commander + scout + scribe).** Three tight agents beat twenty loose ones.
3. **Give each agent a specific output folder.** Platform enforces `/workspace/{slug}/outputs/`.
4. **Keep soul.md under 500 words.** Read on every prompt — longer = more tokens + diluted rules.
5. **Rate agent outputs.** Feedback improves agents. Most people skip this.
6. **Use the cheapest model that works.** Upgrade only when the task demands it.
