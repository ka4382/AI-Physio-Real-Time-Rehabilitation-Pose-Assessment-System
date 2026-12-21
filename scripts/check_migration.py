"""Read-only source rehearsal. The migrated and backup files live in a temporary directory."""

import sqlite3
import sys
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend.app.settings import ROOT, Settings
from backend.app.store import Store


def read(path: Path):
    with closing(sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)) as db:
        tables = ("users", "sessions", "rep_events", "feedback_log")
        return {
            table: db.execute(f"SELECT * FROM {table} ORDER BY id").fetchall() for table in tables
        } | {"existing FK findings": list(db.execute("PRAGMA foreign_key_check"))}


def verify(source: Path):
    baseline = read(source)
    with TemporaryDirectory() as directory:
        dest = Path(directory) / "copy.sqlite3"
        for _ in range(2):
            store = Store(Settings(dest, source))
            store.close()
            copies = list(dest.parent.glob("backups/*.sqlite3"))
            if len(copies) != 1 or any(
                read(file) != baseline for file in (source, dest, copies[0])
            ):
                raise RuntimeError("Migration or backup verification failed.")
        print("Source, migrated copy, restart and backup agree.")
        print({k: len(v) for k, v in baseline.items()})


if __name__ == "__main__":
    verify(Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "database" / "physio.db")
