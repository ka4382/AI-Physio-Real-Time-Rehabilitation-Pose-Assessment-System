"""Prepare a self-contained web build with a pinned MediaPipe model and local WASM."""

import hashlib
import shutil
import tempfile
import urllib.request
from pathlib import Path

WEB = Path(__file__).resolve().parents[1] / "frontend"
VISION = WEB / "public" / "vision"
NAME = "pose_landmarker_lite.task"
MODEL = VISION / NAME
URL = f"https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/{NAME}"
SHA256 = "59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a"


def verified(path):
    return path.is_file() and hashlib.sha256(path.read_bytes()).hexdigest() == SHA256


def prepare():
    VISION.mkdir(parents=True, exist_ok=True)
    if not verified(MODEL):
        with tempfile.TemporaryDirectory(dir=VISION) as temp:
            candidate = Path(temp) / NAME
            with (
                urllib.request.urlopen(URL, timeout=90) as response,
                candidate.open("wb") as target,
            ):
                shutil.copyfileobj(response, target)
            if not verified(candidate):
                raise RuntimeError("Unexpected model checksum. Download was not installed.")
            candidate.replace(MODEL)
    source = WEB / "node_modules" / "@mediapipe" / "tasks-vision" / "wasm"
    for suffix in (".js", ".wasm"):
        file = "vision_wasm_module_internal" + suffix
        shutil.copyfile(source / file, VISION / file)
    print("Local vision model verified and WebAssembly runtime ready.")


if __name__ == "__main__":
    prepare()
