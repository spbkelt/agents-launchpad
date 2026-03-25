"""Health check — DB connectivity + gateway count."""

from fastapi import APIRouter, Depends
from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import get_db
from app.models.models import Gateway

router = APIRouter(tags=["health"])
settings = get_settings()


@router.get("/health")
async def health_check(db: AsyncSession = Depends(get_db)):
    db_ok = False
    gateways_running = 0

    try:
        await db.execute(text("SELECT 1"))
        db_ok = True
        result = await db.execute(
            select(func.count()).select_from(Gateway).where(Gateway.status == "running")
        )
        gateways_running = result.scalar() or 0
    except Exception:
        pass

    return {
        "status": "ok" if db_ok else "degraded",
        "version": settings.APP_VERSION,
        "db_connected": db_ok,
        "gateways_running": gateways_running,
    }


@router.get("/settings")
async def get_platform_settings():
    """Public settings — which LLM providers are configured (no secrets exposed)."""
    return {
        "configured_providers": settings.configured_providers,
        "default_provider": settings.configured_providers[0] if settings.configured_providers else None,
        "max_gateways": settings.MAX_GATEWAYS,
    }
