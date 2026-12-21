"""Copy-on-first-use and additive migrations, with no writes to the legacy source."""

import sqlite3
from contextlib import closing
from datetime import UTC, datetime
from pathlib import Path
from uuid import uuid4

from alembic import command
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from sqlalchemy import URL, create_engine, event

from .settings import ROOT, Settings

HEAD = "0001_studio"


def backup(source: Path, target: Path):
    if target.exists() or source.resolve() == target.resolve():
        raise FileExistsError("Backup target must be new.")
    with (
        closing(sqlite3.connect(source.resolve().as_uri() + "?mode=ro", uri=True)) as original,
        closing(sqlite3.connect(target)) as copy,
    ):
        original.backup(copy)
        if copy.execute("PRAGMA integrity_check").fetchone() != ("ok",):
            raise RuntimeError("SQLite backup integrity check failed.")


def snapshot(path: Path):
    folder = path.parent / "backups"
    folder.mkdir(mode=0o700, exist_ok=True)
    target = folder / f"{path.stem}.{datetime.now(UTC):%Y%m%d-%H%M%S}.{uuid4().hex[:8]}.sqlite3"
    backup(path, target)
    return target


def initialize(settings: Settings):
    path = settings.db.resolve()
    path.parent.mkdir(parents=True, mode=0o700, exist_ok=True)
    if path == (ROOT / "database" / "physio.db").resolve() or (
        settings.legacy and settings.legacy.resolve() == path
    ):
        raise ValueError("Use a new PHYSIO_DB path. The legacy file must stay untouched.")
    if settings.legacy and settings.legacy.is_file() and not path.exists():
        # Build the copy alongside its destination. Never open the source read/write.
        staged = path.with_name(f".import-{uuid4().hex}.sqlite3")
        backup(settings.legacy, staged)
        if path.exists():
            raise FileExistsError("Another process initialized the destination.")
        staged.rename(path)
    engine = create_engine(
        URL.create("sqlite", database=str(path)),
        connect_args={"check_same_thread": False, "timeout": 8},
    )

    @event.listens_for(engine, "connect")
    def configure(dbapi_conn, record):
        dbapi_conn.execute("PRAGMA foreign_keys=ON")
        dbapi_conn.execute("PRAGMA busy_timeout=8000")

    try:
        existing = path.exists() and path.stat().st_size > 0
        with engine.connect() as conn:
            revision = MigrationContext.configure(conn).get_current_revision()
            conn.commit()
            if revision != HEAD:
                if existing:
                    snapshot(path)
                cfg = Config()
                cfg.set_main_option(
                    "script_location", str(ROOT / "backend" / "migrations").replace("%", "%%")
                )
                cfg.attributes["connection"] = conn
                conn.exec_driver_sql("BEGIN IMMEDIATE")
                try:
                    before = set(conn.exec_driver_sql("PRAGMA foreign_key_check"))
                    command.upgrade(cfg, "head")
                    if set(conn.exec_driver_sql("PRAGMA foreign_key_check")) != before:
                        raise RuntimeError("Migration changed pre-existing integrity findings.")
                    conn.commit()
                except Exception:
                    conn.rollback()
                    raise
            conn.exec_driver_sql("PRAGMA journal_mode=WAL")
            conn.commit()
        return engine
    except Exception:
        engine.dispose()
        raise
