"""Settings parsing — regression guards for CORS env wiring."""

from app.core.config import Settings


def test_cors_origins_splits_and_strips():
    s = Settings(ALLOWED_ORIGINS=" http://a.test , http://b.test , ")
    assert s.cors_origins == ["http://a.test", "http://b.test"]
