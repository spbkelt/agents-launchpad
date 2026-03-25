# Security

## Default Credentials

On first startup, the API creates: `admin@agents.dev` / `agents2026`. Change immediately in production.

## LLM API Key Security

| Principle | Implementation |
|-----------|---------------|
| Keys never in code | Only in `.env` (gitignored) |
| Keys never exposed to frontend | `/settings` returns provider names only |
| Keys never in database | Stored only in environment variables |
| Keys never on disk in Gateway | Passed as container env vars, not written to openclaw.json |
| Server-side validation | API rejects deploys if agent uses unconfigured provider |

## Container Security

| Layer | Control |
|-------|---------|
| File ownership | All workspace files `chown 1000:1000` at creation in API container |
| Gateway user | Runs as `node` (UID 1000), never root, never escalates |
| Docker socket | Only in API container (not in Gateway containers) |
| Workspace isolation | API only exposes `shared/` directory via browser/download endpoints |
| Path traversal | Resolved paths checked against base directory before access |
| Download auth | JWT token required as query param (browser-compatible) |

## OpenClaw Gateway Security

Each Gateway container gets:
- Random 32-char hex token for Control UI auth
- `allowedOrigins` restricted to the specific host port
- `dangerouslyDisableDeviceAuth: true` (local dev only — disable in production)
- `allowInsecureAuth: true` (HTTP localhost — use HTTPS in production)

## Cross-Provider Fallback

Fallback chains only include providers with configured API keys. An unconfigured provider never receives requests, even as a fallback.

## Production Checklist

- [ ] Change default admin password
- [ ] Set a strong SECRET_KEY (`openssl rand -hex 32`)
- [ ] Remove `dangerouslyDisableDeviceAuth` from Gateway configs
- [ ] Use HTTPS (TLS termination via Nginx or Caddy)
- [ ] Restrict Docker socket access (use Tecnativa docker-socket-proxy)
- [ ] Set restrictive ALLOWED_ORIGINS
- [ ] Review Gateway `allowedOrigins` per deployment
- [ ] Rotate LLM API keys periodically
