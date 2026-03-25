"""
Workspace Service — shared filesystem for agent outputs.
─────────────────────────────────────────────────────────
Structure:
  /workspace/
  ├── orchestrator/outputs/       ← orchestrator writes here
  ├── content-agent/outputs/      ← content agent writes here
  ├── research-agent/outputs/     ← research agent writes here
  ├── shared/                     ← all agents can read this
  └── .metadata/                  ← workspace state tracking

Each agent gets its own output folder. The dashboard controls
which agents can read which folders via `readable_paths`.
"""

import logging
import os
import shutil
from pathlib import Path

from app.core.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

WORKSPACE_ROOT = Path(os.getenv("WORKSPACE_ROOT", "/var/lib/openclaw/workspace"))


class WorkspaceService:
    """Manages the shared workspace filesystem."""

    def __init__(self):
        WORKSPACE_ROOT.mkdir(parents=True, exist_ok=True)
        (WORKSPACE_ROOT / "shared").mkdir(exist_ok=True)

    def agent_output_path(self, slug: str) -> Path:
        p = WORKSPACE_ROOT / slug / "outputs"
        p.mkdir(parents=True, exist_ok=True)
        return p

    def agent_config_path(self, slug: str) -> Path:
        """Where soul.md and agent.md are written for container mounting."""
        p = WORKSPACE_ROOT / slug / "config"
        p.mkdir(parents=True, exist_ok=True)
        return p

    def write_soul_md(self, slug: str, content: str) -> Path:
        path = self.agent_config_path(slug) / "soul.md"
        path.write_text(content)
        logger.info("Wrote soul.md for %s (%d chars)", slug, len(content))
        return path

    def write_agent_md(self, slug: str, content: str) -> Path:
        path = self.agent_config_path(slug) / "agent.md"
        path.write_text(content)
        logger.info("Wrote agent.md for %s (%d chars)", slug, len(content))
        return path

    def read_soul_md(self, slug: str) -> str:
        path = self.agent_config_path(slug) / "soul.md"
        return path.read_text() if path.exists() else ""

    def read_agent_md(self, slug: str) -> str:
        path = self.agent_config_path(slug) / "agent.md"
        return path.read_text() if path.exists() else ""

    def list_outputs(self, slug: str) -> list[dict]:
        """List files in an agent's output directory."""
        output_dir = self.agent_output_path(slug)
        files = []
        for f in sorted(output_dir.iterdir()):
            if f.is_file():
                stat = f.stat()
                files.append({
                    "name": f.name,
                    "size": stat.st_size,
                    "modified": stat.st_mtime,
                    "path": str(f.relative_to(WORKSPACE_ROOT)),
                })
        return files

    def list_shared(self) -> list[dict]:
        """List files in the shared workspace."""
        shared_dir = WORKSPACE_ROOT / "shared"
        files = []
        for f in sorted(shared_dir.rglob("*")):
            if f.is_file():
                stat = f.stat()
                files.append({
                    "name": f.name,
                    "size": stat.st_size,
                    "modified": stat.st_mtime,
                    "path": str(f.relative_to(WORKSPACE_ROOT)),
                })
        return files

    def destroy_agent_workspace(self, slug: str) -> bool:
        """Remove all workspace data for an agent."""
        agent_dir = WORKSPACE_ROOT / slug
        if agent_dir.exists():
            shutil.rmtree(agent_dir, ignore_errors=True)
            logger.info("Destroyed workspace for %s", slug)
            return True
        return False

    def workspace_stats(self) -> dict:
        """Overall workspace usage stats."""
        total_size = sum(f.stat().st_size for f in WORKSPACE_ROOT.rglob("*") if f.is_file())
        agent_dirs = [
            d.name for d in WORKSPACE_ROOT.iterdir()
            if d.is_dir() and d.name not in ("shared", ".metadata")
        ]
        return {
            "root": str(WORKSPACE_ROOT),
            "total_size_bytes": total_size,
            "agent_count": len(agent_dirs),
            "agents": agent_dirs,
        }


# Singleton
workspace_service = WorkspaceService()
