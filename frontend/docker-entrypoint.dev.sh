#!/bin/sh
# ── Dev Entrypoint ───────────────────────────────────────
# Handles the named volume for node_modules:
#   - If volume is empty → copy cached deps + npm install
#   - If volume exists → skip (fast restart)
# Then exec the CMD (npm run dev).

set -e

if [ ! -d "/app/node_modules/next" ]; then
    echo "📦 node_modules volume is empty — installing dependencies..."
    if [ -d "/app/node_modules.cache/next" ]; then
        echo "   Seeding from build cache..."
        cp -a /app/node_modules.cache/. /app/node_modules/
    fi
    npm install
    echo "✅ Dependencies installed"
else
    echo "✅ node_modules volume exists — skipping install"
fi

exec "$@"
