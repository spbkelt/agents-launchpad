# Agents Launchpad — Roadmap

## v0.1 — Gateway-Centric MVP ✅ (Current)

### Delivered
- 3 production presets: Micro SaaS Discovery, Dev Team, YouTube Creator
- Cost-optimized model selection (Haiku for budget, Sonnet for quality roles)
- Cross-provider fallback chains (Anthropic → OpenAI → Google)
- LLM API key management (.env → API → Gateway containers)
- Human-in-the-loop gate (operator picks from spreadsheet before building)
- Workspace browser with artifact zip download
- OpenClaw config: hot-reload, compaction, memory flush, local memory search
- Successful demo: Micro SaaS Discovery → ShopSecure Pro MVP (40K-word spec + codebase)

---

## v0.2 — Cost Tracking & Observability

**Goal:** Know exactly how much each pipeline run costs and what each agent is doing.

### Cost Tracking
- [ ] LiteLLM proxy as optional Docker Compose service
- [ ] Per-Gateway spend tracking (input/output tokens × model price)
- [ ] Per-agent cost breakdown within a Gateway run
- [ ] Cost summary displayed in Outputs tab after pipeline completion
- [ ] Budget caps: hard-stop when $X spent per Gateway (configurable)
- [ ] Cost alerts: notify operator when approaching budget limit

### Observability
- [ ] Structured logging (JSON) from API + Gateway containers
- [ ] Log aggregation endpoint in API (combines API + Gateway logs)
- [ ] Gateway health polling with automatic status sync to DB
- [ ] Container metrics in dashboard (CPU, memory, uptime via Docker stats API)
- [ ] Pipeline execution timeline (which agent ran when, how long, how many tokens)

### Audit & Compliance
- [ ] Audit log for all API actions (gateway deploy, destroy, config change)
- [ ] Audit log export as CSV/JSON for compliance review
- [ ] Immutable audit entries (append-only, no delete)
- [ ] User action attribution (who deployed, who downloaded, who changed config)

---

## v0.3 — Multi-Gateway & Memory

**Goal:** Run multiple Gateways simultaneously with shared knowledge.

### Multi-Gateway
- [ ] Multiple Gateways per owner (content-team, dev-team, research-pool)
- [ ] Gateway groups with shared configuration profiles
- [ ] Cross-Gateway event bus (Redis) for pipeline chaining
- [ ] Gateway templates: save a configured preset as a reusable template

### Advanced Memory
- [ ] Supermemory plugin integration (cloud-hosted long-term memory)
- [ ] Self-hosted Qdrant for cross-Gateway vector search
- [ ] Knowledge base: upload documents that all agents can search
- [ ] Memory management UI in dashboard (view, search, delete memories)

### Dashboard Enhancements
- [ ] Agent detail page with SOUL.md / AGENTS.md editor
- [ ] Live agent activity feed (which agent is active, what it's doing)
- [ ] Hot-config reload from dashboard (add/remove agents without restart)
- [ ] Custom preset builder (design your own pipeline in the UI)

---

## v0.5 — Deployment Pipeline & Scaling

**Goal:** Deploy generated MVPs automatically and scale agent pools.

### Auto-Deployment
- [ ] Deploy discovered MVPs as separate Docker stacks
- [ ] Dedicated Docker network per product (product-slug isolation)
- [ ] Health check verification after deployment
- [ ] Deployment status tracking in dashboard
- [ ] One-click rollback for failed deployments

### Scaling
- [ ] Sub-agent pool scaling based on queue depth
- [ ] maxConcurrent configuration per agent role in dashboard
- [ ] Gateway resource limits management (CPU, memory)
- [ ] Batch processing mode for non-urgent pipelines (50% cost savings)

### Developer Experience
- [ ] Alembic database migrations (replace create_all)
- [ ] Admin CLI (`agents-admin migrate`, `agents-admin seed`, `agents-admin status`)
- [ ] Webhook notifications (Slack, Discord, email) on pipeline completion
- [ ] API SDK (Python client library for programmatic access)

---

## v1.0 — Enterprise Multi-Tenant

**Goal:** Production-grade platform for teams and organizations.

### Multi-Tenancy
- [ ] PostgreSQL (replace SQLite for multi-tenant data isolation)
- [ ] Tenant model: Organization → Teams → Users → Gateways
- [ ] Per-tenant resource quotas and billing
- [ ] Tenant data isolation at database level

### Auth & Access Control
- [ ] RBAC: admin, operator, viewer roles per tenant
- [ ] SSO integration (OAuth2 / SAML — Google, GitHub, Okta)
- [ ] API key management per tenant (not just per platform)
- [ ] Fine-grained permissions (who can deploy, who can download, who can view costs)

### Production Infrastructure
- [ ] Prometheus + Grafana for fleet-wide observability
- [ ] Helm chart for Kubernetes deployment (EKS, GKE, AKS)
- [ ] Terraform modules for AWS (VPC, ECS/EKS, RDS, S3)
- [ ] Nginx/Traefik reverse proxy with TLS termination
- [ ] Rate limiting and API abuse protection
- [ ] Automated backups (DB + workspace snapshots)

### Compliance & Security
- [ ] SOC 2 Type II compliance controls
- [ ] Audit log SIEM export (Splunk, Datadog, ELK)
- [ ] Data retention policies (configurable per tenant)
- [ ] PII detection and handling in agent outputs
- [ ] Vulnerability scanning in CI/CD pipeline
- [ ] Penetration testing report

---

## Upgrade Path

| Component | v0.1 | v0.2 | v0.3 | v0.5 | v1.0 |
|-----------|------|------|------|------|------|
| **Database** | SQLite | SQLite | SQLite | SQLite + Alembic | PostgreSQL |
| **Cost tracking** | /usage native | + LiteLLM proxy | LiteLLM | LiteLLM | LiteLLM + billing |
| **Logging** | docker logs | + structured JSON | + aggregation | + webhooks | Prometheus + Grafana |
| **Audit** | basic DB log | + export CSV/JSON | + immutable | + SIEM prep | SIEM export |
| **Memory** | MEMORY.md local | MEMORY.md | + Supermemory/Qdrant | Qdrant | Qdrant + S3 |
| **Auth** | JWT + bcrypt | JWT | JWT + OAuth | JWT + OAuth | SSO + RBAC |
| **Messaging** | sessions_spawn | sessions_spawn | + Redis | Redis | Redis + webhooks |
| **Deploy** | Docker Compose | Compose | Compose | + auto-deploy | Helm + Terraform |
| **Scaling** | manual | manual | manual | auto-scale | K8s HPA |
