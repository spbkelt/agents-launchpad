"""
Shared pytest fixtures for Agents Launchpad API tests.
─────────────────────────────────────────────────────────
Uses SQLite in-memory for fast, isolated tests.
No Redis, Qdrant, or external services needed.
"""

import os

# Override before any app imports
os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///:memory:"
os.environ["SECRET_KEY"] = "test-secret-key-not-for-production"
os.environ["BASE_DOMAIN"] = "localhost"
os.environ["ALLOWED_ORIGINS"] = (
    "http://localhost:3000,http://localhost:8000,"
    "http://agents-launchpad.local:3000,http://agents-launchpad.local:8000"
)
os.environ["ANTHROPIC_API_KEY"] = "sk-ant-test-key-for-ci"

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession

from app.models.models import Base


@pytest_asyncio.fixture
async def client():
    """Fresh HTTP client with clean database for each test."""
    # Create fresh in-memory DB for each test
    engine = create_async_engine("sqlite+aiosqlite:///:memory:", connect_args={"check_same_thread": False})
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    # Patch the app's DB engine
    from app.core import database
    database.engine = engine
    database.async_session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    from app.main import app
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac

    await engine.dispose()


@pytest.fixture
def test_user():
    return {
        "email": "test@agents.dev",
        "password": "testpass123",
        "full_name": "Test User",
    }


@pytest_asyncio.fixture
async def auth_headers(client: AsyncClient, test_user):
    """Register + login, return auth headers dict."""
    await client.post("/api/v1/auth/register", json=test_user)
    login = await client.post("/api/v1/auth/login", json={
        "email": test_user["email"],
        "password": test_user["password"],
    })
    token = login.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
