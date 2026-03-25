#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════
# Agents Launchpad — Local Setup (slim)
# ═══════════════════════════════════════════════════════════
# Sets up:
#   1. .env file
#   2. Frontend lockfile
#   3. Local domain: agents-launchpad.local → 127.0.0.1
#   4. Docker Compose build + start (API + Frontend only)
#   5. OpenClaw Gateway agent image build
#
# After setup:
#   http://agents-launchpad.local:3000  → Dashboard
#   http://agents-launchpad.local:8000  → API Docs

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
LOCAL_DOMAIN="agents-launchpad.local"

echo "🦀 Agents Launchpad — Local Setup"
echo "════════════════════════════════════"

OS="$(uname -s)"
ARCH="$(uname -m)"
echo "📍 Detected: $OS ($ARCH)"

# ── 1. Environment file ──────────────────────────────────
if [ ! -f "$ROOT_DIR/.env" ]; then
    cp "$ROOT_DIR/.env.example" "$ROOT_DIR/.env"

    # Generate a secure SECRET_KEY
    SECRET=$(openssl rand -hex 32 2>/dev/null || python3 -c "import secrets; print(secrets.token_hex(32))" 2>/dev/null || echo "change-me-$(date +%s)")
    if [ "$OS" = "Darwin" ]; then
        sed -i '' "s|SECRET_KEY=.*|SECRET_KEY=$SECRET|g" "$ROOT_DIR/.env"
        sed -i '' "s|BASE_DOMAIN=localhost|BASE_DOMAIN=$LOCAL_DOMAIN|g" "$ROOT_DIR/.env"
        sed -i '' "s|ALLOWED_ORIGINS=.*|ALLOWED_ORIGINS=http://$LOCAL_DOMAIN,http://$LOCAL_DOMAIN:3000,http://$LOCAL_DOMAIN:8000,http://localhost:3000|g" "$ROOT_DIR/.env"
        sed -i '' "s|NEXT_PUBLIC_API_URL=.*|NEXT_PUBLIC_API_URL=http://$LOCAL_DOMAIN:8000/api/v1|g" "$ROOT_DIR/.env"
    else
        sed -i "s|SECRET_KEY=.*|SECRET_KEY=$SECRET|g" "$ROOT_DIR/.env"
        sed -i "s|BASE_DOMAIN=localhost|BASE_DOMAIN=$LOCAL_DOMAIN|g" "$ROOT_DIR/.env"
        sed -i "s|ALLOWED_ORIGINS=.*|ALLOWED_ORIGINS=http://$LOCAL_DOMAIN,http://$LOCAL_DOMAIN:3000,http://$LOCAL_DOMAIN:8000,http://localhost:3000|g" "$ROOT_DIR/.env"
        sed -i "s|NEXT_PUBLIC_API_URL=.*|NEXT_PUBLIC_API_URL=http://$LOCAL_DOMAIN:8000/api/v1|g" "$ROOT_DIR/.env"
    fi
    echo "✅ Created .env (domain: $LOCAL_DOMAIN, SECRET_KEY: generated)"
else
    echo "⏭️  .env already exists"
fi

# ── 1b. Check LLM API keys ──────────────────────────────
echo ""
echo "🔑 Checking LLM API keys..."
HAS_KEY=false
grep -q "ANTHROPIC_API_KEY=sk-" "$ROOT_DIR/.env" 2>/dev/null && HAS_KEY=true
grep -q "OPENAI_API_KEY=sk-" "$ROOT_DIR/.env" 2>/dev/null && HAS_KEY=true
grep -q "GOOGLE_API_KEY=AI" "$ROOT_DIR/.env" 2>/dev/null && HAS_KEY=true

if [ "$HAS_KEY" = false ]; then
    echo ""
    echo "  ⚠️  No LLM API keys found in .env"
    echo "  Agents need an API key to chat. Add at least one:"
    echo ""
    echo "    ANTHROPIC_API_KEY=sk-ant-...   (https://console.anthropic.com/settings/keys)"
    echo "    OPENAI_API_KEY=sk-...          (https://platform.openai.com/api-keys)"
    echo "    GOOGLE_API_KEY=AI...           (https://aistudio.google.com/apikey)"
    echo ""
    read -p "  Add a key now? (paste Anthropic key, or press Enter to skip): " API_KEY
    if [ -n "$API_KEY" ]; then
        if [ "$OS" = "Darwin" ]; then
            sed -i '' "s|ANTHROPIC_API_KEY=.*|ANTHROPIC_API_KEY=$API_KEY|g" "$ROOT_DIR/.env"
        else
            sed -i "s|ANTHROPIC_API_KEY=.*|ANTHROPIC_API_KEY=$API_KEY|g" "$ROOT_DIR/.env"
        fi
        echo "  ✅ Anthropic API key saved to .env"
    else
        echo "  ⏭️  Skipped — edit .env later, then: docker compose up -d api"
    fi
else
    echo "✅ LLM API key found"
fi

# ── 2. Frontend lockfile ─────────────────────────────────
echo ""
echo "📦 Checking frontend lockfile..."
if [ ! -f "$ROOT_DIR/frontend/package-lock.json" ]; then
    if command -v npm &> /dev/null; then
        cd "$ROOT_DIR/frontend" && npm install --package-lock-only --ignore-scripts 2>/dev/null
        cd "$ROOT_DIR"
        echo "✅ Lockfile generated"
    else
        echo "⏭️  No Node.js locally — Docker handles it"
    fi
else
    echo "✅ package-lock.json exists"
fi

# ── 3. Local domain (/etc/hosts) ─────────────────────────
echo ""
echo "🌐 Checking local domain..."
if grep -q "$LOCAL_DOMAIN" /etc/hosts 2>/dev/null; then
    echo "✅ $LOCAL_DOMAIN already in /etc/hosts"
else
    echo "   Adding 127.0.0.1 $LOCAL_DOMAIN to /etc/hosts (requires sudo)"
    echo "127.0.0.1 $LOCAL_DOMAIN" | sudo tee -a /etc/hosts > /dev/null
    echo "✅ $LOCAL_DOMAIN → 127.0.0.1"
fi

# ── 4. Build and start ───────────────────────────────────
echo ""
echo "🚀 Building and starting services (API + Frontend)..."
cd "$ROOT_DIR"
docker compose up -d --build

# ── 5. Build OpenClaw Gateway image ──────────────────────
echo ""
echo "🦀 Building OpenClaw Gateway image..."
echo "   (2-3 minutes on first run — cached afterwards)"

if docker image inspect agents-gateway:local > /dev/null 2>&1; then
    echo "✅ agents-gateway:local already exists"
else
    docker build -t agents-gateway:local -f "$ROOT_DIR/deploy/agent-image/Dockerfile" "$ROOT_DIR"
    if [ $? -eq 0 ]; then
        echo "✅ agents-gateway:local built"
    else
        echo "⚠️  Image build failed — will retry on first deploy"
    fi
fi

# ── 6. Wait for health ──────────────────────────────────
echo ""
echo "⏳ Waiting for API..."
API_OK=false
for i in 1 2 3 4 5; do
    if curl -sf http://127.0.0.1:8000/api/v1/health > /dev/null 2>&1; then
        API_OK=true
        break
    fi
    sleep 2
done

echo ""
echo "════════════════════════════════════════════════════"
echo "🦀 Agents Launchpad is running!"
echo "════════════════════════════════════════════════════"
echo ""
echo "  🌐 Dashboard:  http://$LOCAL_DOMAIN:3000"
echo "  📡 API Docs:   http://$LOCAL_DOMAIN:8000/api/v1/docs"
echo ""

if [ "$API_OK" = true ]; then
    echo "  ✅ API health check passed"
else
    echo "  ⚠️  API still starting — check: make logs-api"
fi

echo ""
echo "  Login:  admin@agents.dev / agents2026"
echo ""
echo "  Commands:"
echo "    make dev              # restart with hot-reload"
echo "    make logs-api         # tail API logs"
echo "    make build-agent-image # rebuild OpenClaw image"
echo "    make clean            # destroy everything"
echo ""
