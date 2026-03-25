# Cloud Deployment Guide

## Overview

The platform runs as Docker Compose on any Linux host. For cloud deployment, Terraform provisions the infrastructure and the Docker Compose stack bootstraps itself.

## Prerequisites

- AWS account with IAM credentials
- Terraform >= 1.7
- A registered domain name
- SSH key pair in AWS

## Step 1: Terraform

```bash
cd infra/terraform/environments/dev
cp terraform.tfvars.example terraform.tfvars
# Edit terraform.tfvars with your values

terraform init
terraform plan
terraform apply
```

This creates: VPC (2-AZ), EC2 (t3.medium), RDS PostgreSQL 16, Elastic IP, security groups.

## Step 2: DNS

Point your domain to the Elastic IP:

```
A  yourdomain.com        → <ELASTIC_IP>
A  api.yourdomain.com    → <ELASTIC_IP>
```

## Step 3: Configure

SSH to the instance and update `.env`:

```bash
ssh openclaw@<ELASTIC_IP>
cd /home/openclaw/app

# Update environment
nano .env
# Set: BASE_DOMAIN=yourdomain.com
# Set: ALLOWED_ORIGINS=https://yourdomain.com
# Set: NEXT_PUBLIC_API_URL=https://api.yourdomain.com/api/v1
# Set: SECRET_KEY=<openssl rand -hex 32>
# Set: DB_PASSWORD=<strong password>
```

## Step 4: Production Deploy

```bash
# Production mode — no dev override, slim images, Nginx proxy
docker compose -f docker-compose.yml --profile prod up -d --build
```

The Nginx config at `deploy/nginx/nginx.conf` routes:
- `/api/` → API (port 8000)
- `/` → Frontend (port 3000)

For TLS, uncomment the SSL lines in `deploy/nginx/nginx.conf` and provide certs at `deploy/nginx/certs/`.

## Step 5: Verify

```bash
curl -sf http://localhost:8000/api/v1/health
```

## Default Admin

On first startup, the API creates:
- Email: `admin@openclaw.local`
- Password: `openclaw2026`

**Change this immediately** via the API or update the seed in `api/app/main.py`.

## Teardown

```bash
terraform destroy
```
