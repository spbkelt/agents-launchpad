# ── OpenClaw Launchpad Frontend ───────────────────────────
# Best practices applied:
#   ✓ Multi-target: dev (hot-reload) + runner (production slim)
#   ✓ deps stage shared by both targets (DRY)
#   ✓ Dev target uses entrypoint that npm-installs into named volume
#   ✓ Runner target: standalone output only (~80MB)
#   ✓ Non-root user
#   ✓ OCI labels
#   ✓ .dockerignore excludes node_modules, .next, .env

# ── Stage: deps (shared) ────────────────────────────────
FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then \
      npm ci; \
    else \
      npm install; \
    fi

# ── Target: dev ──────────────────────────────────────────
# Used with docker-compose.override.yml.
# node_modules is a named volume mounted at /app/node_modules.
# Entrypoint script installs deps into the volume if empty.
FROM node:20-alpine AS dev

LABEL org.opencontainers.image.title="OpenClaw Frontend (dev)"

WORKDIR /app

# Copy package files (needed for npm install in entrypoint)
COPY package.json package-lock.json* ./

# Seed node_modules from deps stage (used when volume is empty)
COPY --from=deps /app/node_modules /app/node_modules.cache

# Entrypoint: checks if named volume has node_modules, installs if empty
COPY docker-entrypoint.dev.sh /usr/local/bin/
RUN chmod +x /usr/local/bin/docker-entrypoint.dev.sh

EXPOSE 3000
ENV PORT=3000 HOSTNAME="0.0.0.0" NODE_ENV=development NEXT_TELEMETRY_DISABLED=1

ENTRYPOINT ["docker-entrypoint.dev.sh"]
CMD ["npm", "run", "dev"]

# ── Stage: builder ───────────────────────────────────────
FROM node:20-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# ── Target: runner (production) ──────────────────────────
FROM node:20-alpine AS runner

LABEL org.opencontainers.image.title="OpenClaw Frontend" \
      org.opencontainers.image.description="Agent fleet dashboard"

WORKDIR /app

ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME="0.0.0.0"

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -qO- http://127.0.0.1:3000/ || exit 1

CMD ["node", "server.js"]
