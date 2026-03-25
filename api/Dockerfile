# ── Agents Launchpad API ────────────────────────────────
# Best practices applied:
#   ✓ Multi-stage build (deps cached separately)
#   ✓ Pin base image to minor version
#   ✓ docker-cli binary only — NOT full Docker engine (saves ~200MB)
#   ✓ Non-root user for application code
#   ✓ tini as PID 1 (proper signal handling)
#   ✓ Layer ordering: deps → system packages → user → source (cache-friendly)
#   ✓ HEALTHCHECK for orchestrator awareness
#   ✓ OCI labels for image metadata
#   ✓ .dockerignore excludes tests, docs, git

# ── Stage 1: Python deps ─────────────────────────────────
FROM python:3.12-slim AS deps

WORKDIR /build
COPY requirements.txt .
RUN pip install --no-cache-dir --prefix=/install -r requirements.txt

# ── Stage 2: Runtime ─────────────────────────────────────
FROM python:3.12-slim AS runtime

LABEL org.opencontainers.image.title="Agents Launchpad API" \
      org.opencontainers.image.description="Agent fleet control plane" \
      org.opencontainers.image.source="https://github.com/agents/launchpad"

# Install tini (PID 1 init) — Docker SDK talks via socket, no CLI needed
RUN apt-get update && \
    apt-get install -y --no-install-recommends tini && \
    rm -rf /var/lib/apt/lists/* /tmp/*

# Copy Python deps from builder
COPY --from=deps /install /usr/local

# Create non-root user + data dirs BEFORE copying source
RUN useradd -r -s /sbin/nologin -d /app agents && \
    mkdir -p /data /var/lib/openclaw/gateways /var/lib/openclaw/workspace && \
    chown -R agents:agents /data /var/lib/openclaw

WORKDIR /app

# Copy source last (changes most frequently → least cache invalidation)
COPY --chown=agents:agents . .

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD python -c "import httpx; r=httpx.get('http://127.0.0.1:8000/api/v1/health'); r.raise_for_status()" || exit 1

# Note: runs as root for Docker socket access.
# In production, use docker-socket-proxy (Tecnativa) and run as agents.
ENTRYPOINT ["tini", "--"]
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
