import os
import sys
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[2]


def data_dir() -> Path:
    if sys.platform == "win32":
        return Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData" / "Local")) / "AI-Physio"
    if sys.platform == "darwin":
        return Path.home() / "Library" / "Application Support" / "AI-Physio"
    return Path(os.environ.get("XDG_DATA_HOME", Path.home() / ".local" / "share")) / "ai-physio"


@dataclass(frozen=True)
class Settings:
    db: Path
    legacy: Path | None = None
    dist: Path = ROOT / "frontend" / "dist"
    port: int = 8765
    host: str = "127.0.0.1"
    secure: bool = False

    @classmethod
    def load(cls):
        load_dotenv(ROOT / ".env")
        dest = (
            Path(os.environ.get("PHYSIO_DB", data_dir() / "studio.sqlite3")).expanduser().resolve()
        )
        # Explicit test/dev databases never implicitly import personal history.
        default_source = "" if "PHYSIO_DB" in os.environ else str(ROOT / "database" / "physio.db")
        legacy = os.environ.get("PHYSIO_LEGACY_DB", default_source)
        host = os.environ.get("PHYSIO_HOST", "127.0.0.1")
        if host not in ("127.0.0.1", "localhost", "0.0.0.0"):
            raise ValueError("Use a local host or the documented container configuration.")
        port = int(os.environ.get("PHYSIO_PORT", "8765"))
        if not 1024 <= port <= 65535:
            raise ValueError("Invalid local port.")
        return cls(
            dest,
            Path(legacy).expanduser().resolve() if legacy else None,
            port=port,
            host=host,
            secure=os.environ.get("PHYSIO_SECURE_COOKIE") == "1",
        )
