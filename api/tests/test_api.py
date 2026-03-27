"""
Agents Launchpad — API Tests
───────────────────────────────
Run:  cd api && pytest tests/ -v --tb=short
"""

import pytest
from httpx import AsyncClient


# ═══════════════════════════════════════════════════════════
# HEALTH & ROOT
# ═══════════════════════════════════════════════════════════


class TestCors:
    """Browser preflight must succeed for dashboard (.local) → API (localhost) setups."""

    @pytest.mark.asyncio
    async def test_options_login_preflight_allowed_origin(self, client: AsyncClient):
        res = await client.options(
            "/api/v1/auth/login",
            headers={
                "Origin": "http://agents-launchpad.local:3000",
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type",
            },
        )
        assert res.status_code == 200
        assert res.headers.get("access-control-allow-origin") == "http://agents-launchpad.local:3000"
        assert "POST" in (res.headers.get("access-control-allow-methods") or "")

    @pytest.mark.asyncio
    async def test_options_preflight_disallowed_origin(self, client: AsyncClient):
        res = await client.options(
            "/api/v1/auth/login",
            headers={
                "Origin": "https://malicious.example",
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type",
            },
        )
        assert res.status_code == 400


class TestHealth:
    @pytest.mark.asyncio
    async def test_health_returns_200(self, client: AsyncClient):
        res = await client.get("/api/v1/health")
        assert res.status_code == 200

    @pytest.mark.asyncio
    async def test_health_fields(self, client: AsyncClient):
        data = (await client.get("/api/v1/health")).json()
        assert data["status"] == "ok"
        assert "version" in data
        assert data["db_connected"] is True
        assert "gateways_running" in data

    @pytest.mark.asyncio
    async def test_health_no_redis_or_qdrant(self, client: AsyncClient):
        """Health response should NOT contain legacy service fields."""
        data = (await client.get("/api/v1/health")).json()
        assert "redis_connected" not in data
        assert "qdrant_connected" not in data
        assert "agents_running" not in data

    @pytest.mark.asyncio
    async def test_root_endpoint(self, client: AsyncClient):
        res = await client.get("/")
        assert res.status_code == 200
        data = res.json()
        assert "Agents Launchpad" in data["app"]
        assert "gateway" in data["mode"]


# ═══════════════════════════════════════════════════════════
# SETTINGS
# ═══════════════════════════════════════════════════════════


class TestSettings:
    @pytest.mark.asyncio
    async def test_settings_returns_providers(self, client: AsyncClient):
        res = await client.get("/api/v1/settings")
        assert res.status_code == 200
        data = res.json()
        assert "configured_providers" in data
        assert isinstance(data["configured_providers"], list)
        # We set ANTHROPIC_API_KEY in conftest
        assert "anthropic" in data["configured_providers"]

    @pytest.mark.asyncio
    async def test_settings_no_secrets(self, client: AsyncClient):
        data = (await client.get("/api/v1/settings")).json()
        # Should never expose actual API keys
        response_str = str(data)
        assert "sk-ant" not in response_str
        assert "sk-" not in response_str


# ═══════════════════════════════════════════════════════════
# AUTH
# ═══════════════════════════════════════════════════════════


class TestAuth:
    @pytest.mark.asyncio
    async def test_register_success(self, client: AsyncClient, test_user):
        res = await client.post("/api/v1/auth/register", json=test_user)
        assert res.status_code == 201
        data = res.json()
        assert data["email"] == test_user["email"]
        assert "id" in data
        assert "hashed_password" not in data

    @pytest.mark.asyncio
    async def test_register_duplicate(self, client: AsyncClient, test_user):
        await client.post("/api/v1/auth/register", json=test_user)
        res = await client.post("/api/v1/auth/register", json=test_user)
        assert res.status_code == 409

    @pytest.mark.asyncio
    async def test_login_success(self, client: AsyncClient, test_user):
        await client.post("/api/v1/auth/register", json=test_user)
        res = await client.post("/api/v1/auth/login", json={
            "email": test_user["email"],
            "password": test_user["password"],
        })
        assert res.status_code == 200
        assert "access_token" in res.json()

    @pytest.mark.asyncio
    async def test_login_wrong_password(self, client: AsyncClient, test_user):
        await client.post("/api/v1/auth/register", json=test_user)
        res = await client.post("/api/v1/auth/login", json={
            "email": test_user["email"],
            "password": "wrong",
        })
        assert res.status_code == 401

    @pytest.mark.asyncio
    async def test_login_nonexistent_user(self, client: AsyncClient):
        res = await client.post("/api/v1/auth/login", json={
            "email": "nobody@agents.dev",
            "password": "whatever",
        })
        assert res.status_code == 401

    @pytest.mark.asyncio
    async def test_login_email_case_insensitive(self, client: AsyncClient, test_user):
        await client.post("/api/v1/auth/register", json=test_user)
        res = await client.post("/api/v1/auth/login", json={
            "email": "Test@AGENTS.DEV",
            "password": test_user["password"],
        })
        assert res.status_code == 200
        assert "access_token" in res.json()

    @pytest.mark.asyncio
    async def test_me_authenticated(self, client: AsyncClient, auth_headers):
        res = await client.get("/api/v1/auth/me", headers=auth_headers)
        assert res.status_code == 200
        assert res.json()["email"] == "test@agents.dev"

    @pytest.mark.asyncio
    async def test_me_unauthenticated(self, client: AsyncClient):
        res = await client.get("/api/v1/auth/me")
        assert res.status_code in (401, 403)


# ═══════════════════════════════════════════════════════════
# GATEWAYS
# ═══════════════════════════════════════════════════════════


class TestGateways:
    @pytest.mark.asyncio
    async def test_list_gateways_empty(self, client: AsyncClient, auth_headers):
        res = await client.get("/api/v1/gateways", headers=auth_headers)
        assert res.status_code == 200
        assert res.json() == []

    @pytest.mark.asyncio
    async def test_list_gateways_unauthenticated(self, client: AsyncClient):
        res = await client.get("/api/v1/gateways")
        assert res.status_code in (401, 403)

    @pytest.mark.asyncio
    async def test_gateway_not_found(self, client: AsyncClient, auth_headers):
        import uuid
        fake_id = str(uuid.uuid4())
        res = await client.get(f"/api/v1/gateways/{fake_id}", headers=auth_headers)
        assert res.status_code == 404
