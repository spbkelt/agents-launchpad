# ═══════════════════════════════════════════════════════════
# OpenClaw Gateway — Agent Fleet Image
# ═══════════════════════════════════════════════════════════
# Built once during `make setup`, reused for all agent containers.
# Each agent gets its own config via volume mounts.
#
# Build:  docker build -t agents-gateway:local -f deploy/agent-image/Dockerfile .
# Manual: make build-agent-image

FROM node:24-bookworm-slim

# System deps (git for skills, curl for healthcheck)
RUN apt-get update && \
    apt-get install -y --no-install-recommends git ca-certificates curl && \
    rm -rf /var/lib/apt/lists/*

# Install OpenClaw globally
RUN npm install -g openclaw@latest

# Use built-in node user (UID 1000)
USER node
WORKDIR /home/node

# Default directories
RUN mkdir -p /home/node/.openclaw/workspace /home/node/.openclaw/skills

# Gateway port
EXPOSE 18789

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD curl -sf http://localhost:18789/healthz || exit 1

# Start the OpenClaw Gateway
CMD ["openclaw", "gateway"]
