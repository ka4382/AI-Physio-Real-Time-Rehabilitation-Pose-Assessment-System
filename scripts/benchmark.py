"""Exercise the real controller and writes in an isolated SQLite store.

Run with python -m scripts.benchmark. No video capture, sleep or speech.
"""

import json
import platform
import tempfile
import time
from pathlib import Path
from statistics import median
from uuid import uuid4

import psutil

from backend.app.contracts import COMMAND, Start, Step
from backend.app.engine.catalog import CATALOG
from backend.app.engine.demo import cycle, pose
from backend.app.engine.geometry import Filter, calculate
from backend.app.session import Session
from backend.app.settings import Settings
from backend.app.store import Store


def describe(values):
    ordered = sorted(values)
    return {
        "n": len(values),
        "median": round(median(values), 4),
        "p95": round(ordered[int(0.95 * (len(ordered) - 1))], 4),
    }


def smoothing_hz(hz):
    """Lag of first 125-degree crossing in a synthetic squat descent."""
    ex = CATALOG["squat"]
    sensor = Filter()
    raw_crossing = None
    for i in range(3 * hz):
        t = i / hz
        points = pose(ex, "left", cycle(t))
        raw = calculate(ex, "left", points, 960, 720)["left knee"]
        reading = sensor.process(ex, "left", points, 960, 720, t)
        if raw <= 125 and raw_crossing is None:
            raw_crossing = i
        if reading.values["left knee"] <= 125:
            return round(1000 * (i - raw_crossing) / hz, 2)
    raise RuntimeError("Fixture did not cross the measurement point.")


def profile(db, frames=7200):
    owner, _ = db.guest()
    request = Start(
        id=uuid4(),
        title="Controlled frames",
        mode="camera",
        steps=[Step(exercise="squat", target=50, sets=3, rest=0)],
    )
    run = db.create(owner, request)
    session = Session(run)
    # One request per camera tick plus one start after setup becomes ready.
    timings, writes, lengths, responses = [], [], [], []
    process = psutil.Process()
    t0 = time.process_time()
    rss = []
    start = time.perf_counter()
    sequence = 0
    for index in range(frames):
        now = index / 30
        if session.ready and session.status == "setup":
            sequence += 1
            session.handle(COMMAND.validate_python({"kind": "start", "seq": sequence}), now)
        sequence += 1
        points = pose(CATALOG["squat"], "left", cycle(now), int(now / 4.4) % 3 == 1)
        payload = json.dumps(
            {"seq": sequence, "kind": "frame", "points": points, "width": 960, "height": 720},
            separators=(",", ":"),
        )
        a = time.perf_counter_ns()
        snapshot = session.handle(COMMAND.validate_json(payload), now)
        response = json.dumps(snapshot, separators=(",", ":"))
        b = time.perf_counter_ns()
        if index >= 120:
            timings.append((b - a) / 1e6)
            lengths.append(len(payload.encode("utf-8")))
            responses.append(len(response.encode("utf-8")))
        if session.dirty or index and index % 150 == 0:
            db.save(owner, run)
            writes.append((time.perf_counter_ns() - b) / 1e6)
            session.dirty = False
        if index % 600 == 0:
            rss.append(round(process.memory_info().rss / 1048576, 2))
    elapsed = time.perf_counter() - start
    cpu = time.process_time() - t0
    db.save(owner, run)
    saved = db.load(owner, str(run.id))
    if saved.summary(True) != run.summary(True):
        raise RuntimeError("Mismatch after reload")
    return {
        "python": platform.python_version(),
        "os": platform.system(),
        "logical_cpus": psutil.cpu_count(),
        "controller_ms": describe(timings),
        "first_900_ms": describe(timings[:900]),
        "last_900_ms": describe(timings[-900:]),
        "commit_ms": describe(writes),
        "input_bytes": describe(lengths),
        "response_bytes": describe(responses),
        "cpu_s": round(cpu, 3),
        "wall_s": round(elapsed, 3),
        "rss_mib_samples": rss,
        "frames": frames,
        "synthetic_reps": saved.summary()["reps"],
        "filter_crossing_lag_ms": {hz: smoothing_hz(hz) for hz in (15, 24, 30, 60)},
    }


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as directory:
        store = Store(Settings(db=Path(directory) / "test.sqlite3"))
        try:
            print(json.dumps(profile(store), indent=2))
        finally:
            store.close()
