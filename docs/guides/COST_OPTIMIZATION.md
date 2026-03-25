# Cost Optimization Guide

> How to run a 19-agent fleet for under $20/month in LLM costs.

---

## The Cost Problem

Running every agent on a premium model (Claude Sonnet 4, GPT-4o) at default settings burns through API credits fast. A 19-agent fleet with no optimization can easily hit $200-500/month. With the strategies below, the same fleet runs at $15-40/month.

---

## Strategy 1: Model Routing by Task Complexity

The single biggest win. Not every agent needs a $15/M-token model.

| Agent Type | Recommended Model | Why |
|-----------|-------------------|-----|
| Orchestrators (Commander, Strategist) | Claude Sonnet 4 / GPT-4o | Strategic reasoning needs top-tier |
| Writing specialists (Scribe) | Claude Sonnet 4 | Writing quality matters here |
| Research (Scout, Checker) | Gemini 2.5 Flash | Fast, cheap, good at summarization |
| Coding (Builder) | GPT-4o or DeepSeek V3 | Strong code output at lower cost |
| Execution (Shipper, Broadcaster) | Gemini 2.5 Flash | Simple tasks, cheapest model |
| Simple tasks (Thumbgen, Brief Writer) | GPT-4o-mini | Adequate quality at fraction of cost |

**Estimated savings: 60-80% vs running everything on premium.**

Configure per-agent in the dashboard or API:
```json
{
  "llm_provider": "google",
  "llm_model": "gemini-2.5-flash"
}
```

---

## Strategy 2: Smart Heartbeat Configuration

OpenClaw agents send periodic heartbeat pings to stay alive. By default this can burn tokens while idle.

**Recommendation:** Set heartbeat to 55-60 minutes using the cheapest flash model. This keeps agents alive without wasting credits during downtime.

```bash
# In agent.md config
heartbeat_interval: 60m
heartbeat_model: gemini-2.5-flash
```

**Estimated savings: Reduces idle costs to near-zero.**

---

## Strategy 3: Context Window Auto-Reset

Long conversations accumulate context, increasing token costs on every subsequent message. Auto-reset after 15 exchanges cuts overhead dramatically.

**Recommendation:** Set context reset at 15 exchanges per session.

```bash
# In agent.md config
context_max_exchanges: 15
context_reset_strategy: summarize_and_flush
```

The agent summarizes the conversation into a compact context note before resetting, so no information is lost.

**Estimated savings: Up to 80% on longer sessions.**

---

## Strategy 4: Memory Flush at Token Threshold

Agent memory grows over time. When the memory context exceeds a threshold, compact it without losing meaningful information.

**Recommendation:** Flush at 4,000 token threshold.

```bash
# In agent.md config  
memory_compact_threshold: 4000
memory_compact_strategy: summarize
```

**Estimated savings: Reduces overhead on every future message.**

---

## Strategy 5: Prompt Caching

If you consistently send the same system prompts (soul.md content), prompt caching gives up to 90% discount on repeated content.

**Recommendation:** Keep soul.md stable (don't change it frequently). The LLM provider's caching kicks in automatically for repeated prompt prefixes.

**Works with:** Anthropic (prompt caching built-in), OpenAI (automatic for system messages).

**Estimated savings: Up to 90% on system prompt tokens.**

---

## Strategy 6: Budget Guardrails

Set hard limits to prevent runaway costs.

**Per-agent:** Track `token_usage` field. Set alerts when agents exceed daily/weekly thresholds.

**Platform-level:** Configure weekly budget caps.

**Monitoring:** The dashboard shows cumulative token usage per agent. Set up Grafana alerts for anomalies.

---

## Cost Estimation: 19-Agent Fleet

| Tier | Agents | Model Mix | Est. Monthly Cost |
|------|--------|-----------|-------------------|
| Orchestrators (4) | Commander, Strategist, Lean Coach, Critic | Claude Sonnet 4 | ~$8-15 |
| Specialists (9) | Scribe on Sonnet, rest on Flash | Mixed | ~$5-12 |
| Executors (4) | All on Flash | Gemini Flash | ~$1-3 |
| Devil's Advocates (2) | On Flash | Gemini Flash | ~$0.50-1 |
| **Total** | **19 agents** | **Optimized mix** | **~$15-31/month** |

*Assumes moderate usage: ~50K input + 20K output tokens per agent per day.*

---

## Roadmap: Cost Features

| Version | Feature | Impact |
|---------|---------|--------|
| v0.2 | Per-agent token usage tracking in dashboard | Visibility |
| v0.2 | Budget alerts (daily/weekly caps per agent) | Prevention |
| v0.3 | Auto-model-downgrade when agent is idle | 40% idle savings |
| v0.3 | Prompt caching analytics (hit rate per agent) | Optimization |
| v1.0 | Self-optimization: agents suggest cheaper models | Compound savings |
| v1.0 | LLM gateway support (OpenRouter, etc.) as optional extension | Flexibility |
