"""Reproduce the pre-rewrite behavior with the *old* Python environment.

Run from the repo root. Only tracked files from the baseline revision are
read. The database, camera, Socket.IO transport and speech device are isolated.
"""

import io
import json
import os
import statistics
import subprocess
import sys
import tempfile
import time
import zipfile
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

import numpy as np

BASE = "86acbcf"


def check(folder: Path):
    sys.path.insert(0, str(folder))
    from config import Config

    Config.DATABASE_PATH = str(folder / "test.db")
    sys.modules["pyttsx3"] = Mock()
    import app
    from services.angle_service import calculate_angle
    from services.exercise_service import EXERCISES, ExerciseTracker
    from services.pose_service import PoseService

    out = {"revision": BASE, "entries": len(EXERCISES), "cv2": app.cv2.__version__}
    app.app.logger.disabled = True
    client = app.app.test_client()
    out["catalog_status"] = client.get("/api/exercises").status_code
    out["signup_without_dob"] = client.post(
        "/api/signup", json=dict(name="Test", email="a@example.org", password="example", dob=None)
    ).status_code
    out["empty_angle"] = calculate_angle((0, 0), (0, 0), (0, 2))
    for exercise, angle in (("calf_raises", 175), ("wall_sit", 90), ("plank", 170)):
        tracker = ExerciseTracker(exercise)
        for _ in range(100):
            state = tracker.update({"left_knee": angle, "left_elbow": angle})
        out[exercise] = dict(reps=state["total_reps"], hold=state.get("hold_seconds"))

    frame = np.zeros((480, 640, 3), np.uint8)
    inputs = iter([None] + [170] * 7 + [88] * 12 + [170] * 8)
    emitted, drawn, logged, scheduled, tracked = [], [], [], [], []
    app.exercise_tracker = ExerciseTracker("squat")
    update = app.exercise_tracker.update

    def spy(angles):
        result = update(angles)
        tracked.append(result.copy())
        return result

    def extract(_):
        angle = next(inputs)
        return (
            SimpleNamespace(pose_landmarks=bool(angle)),
            ({} if angle is None else {"left_knee": angle, "left_hip": 100}),
            0,
        )

    def emit(event, data):
        emitted.append(data)
        if len(emitted) == 28:
            app.stop_stream.set()

    app.exercise_tracker.update = spy
    app.camera = SimpleNamespace(read=lambda: (True, frame))
    app.pose_service = SimpleNamespace(
        extract_pose=extract, fps=0, draw_and_encode=lambda *a, **kw: drawn.append(kw)
    )
    app.socketio.emit = emit
    app.log_rep = lambda *args: logged.append(args)
    app.feedback_service.audio_enabled = True
    app.feedback_service.speak = lambda msg, **kw: scheduled.append(msg)
    app.session_active = True
    with patch.object(app.time, "sleep", lambda t: None):
        app._stream_loop()
    out["no_pose_green_border"] = drawn[0]["posture_ok"]
    out["tracker_on_return"] = next(x for x in tracked if x["rep_complete"])
    out["frame_on_return"] = next(x for x in emitted if x.get("rep_complete"))
    out["logged_correct"] = logged[0][2]
    out["speech_requests"] = scheduled
    model_start = time.perf_counter()
    service = PoseService(Config)
    out["model_constructor_ms"] = round((time.perf_counter() - model_start) * 1000, 2)
    try:
        inference, encoding, lengths = [], [], []
        cpu = time.process_time()
        for i in range(105):
            t = time.perf_counter()
            result, angles, start = service.extract_pose(frame)
            t2 = time.perf_counter()
            encoded = service.draw_and_encode(frame, result, angles, t_start=start)
            if i >= 5:
                encoding.append((time.perf_counter() - t2) * 1000)
                inference.append((t2 - t) * 1000)
                lengths.append(len(encoded))
        out.update(
            blank_detect_median_ms=round(statistics.median(inference), 3),
            blank_draw_encode_median_ms=round(statistics.median(encoding), 3),
            blank_base64_median_bytes=statistics.median(lengths),
            cpu_for_105_s=round(time.process_time() - cpu, 3),
        )
    finally:
        service.release()
    print(json.dumps(out, indent=2, ensure_ascii=True))


if __name__ == "__main__":
    source = subprocess.check_output(["git", "archive", "--format=zip", BASE])
    with tempfile.TemporaryDirectory() as directory:
        with zipfile.ZipFile(io.BytesIO(source)) as archive:
            archive.extractall(directory)
        os.environ["PYTHONDONTWRITEBYTECODE"] = "1"
        check(Path(directory))
