"""
Agents Launchpad — API Server
════════════════════════════════
Gateway-centric multi-agent orchestration platform.

Architecture (v0.1 — slim):
  ┌──────────┐     ┌──────────┐     ┌────────┐
  │ Next.js  │────│ FastAPI  │────│ SQLite │
  │ Dashboard│    │ (this)   │    │ (data) │
  └──────────┘    └──────────┘    └────────┘
                       │
                  ┌────┘
              ┌───▼──────────┐
              │ Docker Engine│
              │ (Gateways)   │
              └──────────────┘
"""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.core.database import engine
from app.models.models import Base
from app.routers import auth, gateways, health

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger(__name__)

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup: create tables + seed admin."""
    logger.info("Starting %s v%s", settings.APP_NAME, settings.APP_VERSION)

    # Database
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    logger.info("Database tables ensured.")

    # Seed default admin if no users exist
    from sqlalchemy import func, select

    from app.core.database import async_session_factory
    from app.core.security import hash_password
    from app.models.models import User

    async with async_session_factory() as session:
        count = await session.execute(select(func.count()).select_from(User))
        if count.scalar() == 0:
            admin = User(
                email="admin@agents.dev",
                hashed_password=hash_password("agents2026"),
                full_name="Admin",
                is_admin=True,
            )
            session.add(admin)
            await session.commit()
            logger.info("Default admin created: admin@agents.dev / agents2026")
        else:
            logger.info("Users exist — skipping admin seed.")

    yield

    # Shutdown
    await engine.dispose()
    logger.info("Shutdown complete.")


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    docs_url=f"{settings.API_PREFIX}/docs",
    openapi_url=f"{settings.API_PREFIX}/openapi.json",
    lifespan=lifespan,
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Routers
app.include_router(health.router, prefix=settings.API_PREFIX)
app.include_router(auth.router, prefix=settings.API_PREFIX)
app.include_router(gateways.router, prefix=settings.API_PREFIX)


@app.get("/")
async def root():
    return {
        "app": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "mode": "gateway-centric multi-agent fleet",
        "docs": f"{settings.API_PREFIX}/docs",
    }
