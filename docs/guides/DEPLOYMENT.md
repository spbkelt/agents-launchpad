# Deployment Guide — Run Anywhere

> The same Docker images run on every platform. Only the infrastructure wrapper changes.

---

## The Abstraction

OpenClaw Launchpad follows the same pattern as Gitea, Supabase, and n8n:
the application is a set of **Docker images + environment variables**. The
deployment method is a **separate concern** that provides those env vars
and the backing services (Postgres, Redis, Qdrant).

```
┌─────────────────────────────────────────────────┐
│              APPLICATION LAYER                   │
│  (same everywhere — Docker images + env vars)    │
│                                                  │
│  openclaw/api:latest      → FastAPI control plane│
│  openclaw/frontend:latest → Next.js dashboard    │
│                                                  │
│  Reads config from environment variables:        │
│    DATABASE_URL, REDIS_URL, QDRANT_URL,          │
│    SECRET_KEY, ALLOWED_ORIGINS, etc.             │
└──────────────────────┬──────────────────────────┘
                       │
┌──────────────────────▼──────────────────────────┐
│           INFRASTRUCTURE LAYER                   │
│  (different per deployment target)               │
│                                                  │
│  Provides: Postgres, Redis, Qdrant, networking,  │
│  TLS, DNS, storage volumes, container runtime    │
│                                                  │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐        │
│  │ Compose  │ │  Helm    │ │Terraform │        │
│  │ (local)  │ │  (K8s)   │ │ (cloud)  │        │
│  └──────────┘ └──────────┘ └──────────┘        │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐        │
│  │ systemd  │ │ ECS/     │ │ Nomad/   │        │
│  │ (bare)   │ │ Fargate  │ │ other    │        │
│  └──────────┘ └──────────┘ └──────────┘        │
└─────────────────────────────────────────────────┘
```

---

## Deployment Profiles

### 1. Docker Compose (Local / VPS / Bare Metal)

**Best for:** Development, single-server production, VPS hosting

```bash
cd deploy/compose
docker compose up -d --build
```

Backing services (Postgres, Redis, Qdrant) run as containers alongside the app.
This is the simplest path and what `make setup` uses.

| Infra | Provided by |
|-------|-------------|
| Postgres | Container (pg-data volume) |
| Redis | Container (redis-data volume) |
| Qdrant | Container (qdrant-data volume) |
| Networking | Docker bridge networks |
| TLS | Nginx (optional prod profile) |
| Storage | Docker named volumes |

---

### 2. Helm Chart (Kubernetes — EKS, GKE, k3s, bare metal K8s)

**Best for:** 10+ agents, team access, auto-scaling, production workloads

```bash
# Add backing services (or use managed)
helm repo add bitnami https://charts.bitnami.com/bitnami
helm install postgres bitnami/postgresql
helm install redis bitnami/redis

# Deploy OpenClaw
cd deploy/helm
helm install openclaw ./openclaw \
  --set api.env.DATABASE_URL=postgresql+asyncpg://... \
  --set api.env.REDIS_URL=redis://... \
  --set api.env.QDRANT_URL=http://...
```

| Infra | Provided by |
|-------|-------------|
| Postgres | Bitnami Helm chart / RDS / Cloud SQL |
| Redis | Bitnami Helm chart / ElastiCache / Memorystore |
| Qdrant | Qdrant Helm chart / Qdrant Cloud |
| Networking | Kubernetes Services + Ingress |
| TLS | cert-manager + Let's Encrypt |
| Storage | PersistentVolumeClaims |
| Scaling | HPA (CPU/memory-based) |

---

### 3. Terraform — AWS EC2 (Single Host)

**Best for:** Simple cloud deploy with managed database

```bash
cd deploy/terraform/aws-ec2
terraform init && terraform apply
```

| Infra | Provided by |
|-------|-------------|
| Compute | EC2 (t3.medium) + Docker Compose |
| Postgres | RDS PostgreSQL 16 (managed) |
| Redis | Container on EC2 (or ElastiCache) |
| Qdrant | Container on EC2 (or Qdrant Cloud) |
| Networking | VPC + Security Groups |
| TLS | ACM + ALB or Nginx + Let's Encrypt |

---

### 4. Terraform — AWS ECS Fargate (Serverless Containers)

**Best for:** No server management, pay-per-use, auto-scaling

```bash
cd deploy/terraform/aws-ecs
terraform init && terraform apply
```

| Infra | Provided by |
|-------|-------------|
| Compute | ECS Fargate tasks (no EC2 to manage) |
| Postgres | RDS PostgreSQL 16 |
| Redis | ElastiCache Redis |
| Qdrant | Qdrant Cloud (or ECS task) |
| Networking | VPC + ALB + Target Groups |
| TLS | ACM certificate on ALB |
| Scaling | ECS Service auto-scaling |

---

### 5. Terraform — AWS EKS (Managed Kubernetes)

**Best for:** Large fleets (50+ agents), multi-team, enterprise

```bash
cd deploy/terraform/aws-eks
terraform init && terraform apply

# Then deploy via Helm
helm install openclaw deploy/helm/openclaw \
  --set api.env.DATABASE_URL=... \
  --set api.env.REDIS_URL=...
```

| Infra | Provided by |
|-------|-------------|
| Compute | EKS managed node groups |
| Postgres | RDS PostgreSQL 16 |
| Redis | ElastiCache Redis |
| Qdrant | Qdrant Helm chart on EKS |
| Networking | AWS VPC CNI + ALB Ingress |
| TLS | cert-manager + ACM |
| Scaling | Cluster Autoscaler + HPA |

---

### 6. Bare Metal (systemd)

**Best for:** On-premise servers, home labs, air-gapped environments

```bash
sudo ./deploy/bare-metal/install.sh
```

| Infra | Provided by |
|-------|-------------|
| Compute | systemd services |
| Postgres | System package or container |
| Redis | System package or container |
| Qdrant | Container (managed by systemd) |
| Networking | Host networking + iptables |
| TLS | Certbot + Nginx |
| Storage | Local filesystem |

---

## Environment Variables (Universal)

These are the same regardless of deployment method:

| Variable | Required | Example |
|----------|----------|---------|
| `DATABASE_URL` | Yes | `postgresql+asyncpg://user:pass@host:5432/openclaw` |
| `REDIS_URL` | Yes | `redis://host:6379/0` |
| `QDRANT_URL` | Yes | `http://host:6333` |
| `SECRET_KEY` | Yes | `openssl rand -hex 32` |
| `ALLOWED_ORIGINS` | Yes | `https://yourdomain.com` |
| `BASE_DOMAIN` | Yes | `yourdomain.com` |
| `NEXT_PUBLIC_API_URL` | Yes | `https://api.yourdomain.com/api/v1` |
| `DB_PASSWORD` | Yes | Strong password |
| `ANTHROPIC_API_KEY` | Optional | Your Anthropic key |
| `OPENAI_API_KEY` | Optional | Your OpenAI key |
| `GOOGLE_API_KEY` | Optional | Your Google key |

---

## Decision Matrix

| Criteria | Compose | Helm/K8s | ECS | EC2 | Bare Metal |
|----------|---------|----------|-----|-----|------------|
| Setup time | 5 min | 30 min | 30 min | 15 min | 20 min |
| Monthly cost | $0-20 | $100+ | $50+ | $40-80 | $0 (own hardware) |
| Auto-scaling | No | Yes (HPA) | Yes | No | No |
| Max agents | ~20 | 100+ | 50+ | ~30 | ~20 |
| Team access | No | Yes (RBAC) | IAM | SSH | SSH |
| Managed DB | No | Optional | Yes (RDS) | Yes (RDS) | No |
| Best for | Dev, solo | Production | Serverless | Simple cloud | On-premise |
