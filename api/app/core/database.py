"""
Async SQLAlchemy engine & session (SQLite).
────────────────────────────────────────────
Uses aiosqlite for async SQLite. Single file, zero config.
Upgrade path: swap DATABASE_URL to postgresql+asyncpg:// for multi-tenant (v1.0).
"""

from pathlib import Path

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import get_settings

settings = get_settings()

# Ensure data directory exists for SQLite
db_url = settings.DATABASE_URL
if db_url.startswith("sqlite"):
    db_path = db_url.split("///")[-1]
    Path(db_path).parent.mkdir(parents=True, exist_ok=True)

engine = create_async_engine(
    settings.DATABASE_URL,
    echo=settings.DATABASE_ECHO,
    connect_args={"check_same_thread": False} if "sqlite" in settings.DATABASE_URL else {},
)

async_session_factory = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


async def get_db() -> AsyncSession:
    async with async_session_factory() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()
