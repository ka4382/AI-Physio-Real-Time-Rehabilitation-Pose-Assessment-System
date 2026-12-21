"""2-D geometry in native image pixels. Coordinates are never mirrored for inference."""

import math
from collections import deque
from dataclasses import dataclass, field
from statistics import median

from .catalog import Exercise, Side

Point = tuple[float, float, float]  # normalized x, y, visibility
Pose = list[Point | None]
VISIBILITY = 0.60
GAP = 0.40
BASE = {
    "ear": 7,
    "shoulder": 11,
    "elbow": 13,
    "wrist": 15,
    "hip": 23,
    "knee": 25,
    "ankle": 27,
    "heel": 29,
    "toe": 31,
}
TRIPLES = {
    "knee": ("hip", "knee", "ankle"),
    "elbow": ("shoulder", "elbow", "wrist"),
    "shoulder": ("elbow", "shoulder", "hip"),
    "hip": ("shoulder", "hip", "knee"),
    "line": ("shoulder", "hip", "ankle"),
}
MOTION = {
    "heel": ("heel", "toe", "knee", "ankle"),
    "toe": ("toe", "ankle", "knee"),
    "spread": ("hip", "knee"),
    "shrug": ("ear", "shoulder", "hip"),
    "tuck": ("ear", "shoulder", "hip"),
    "swing": ("wrist", "shoulder", "elbow"),
    "tilt": ("ear",),
    "lift": ("wrist", "hip", "ankle", "shoulder"),
}


def other(side: Side) -> Side:
    return "right" if side == "left" else "left"


def index(side: Side, part: str) -> int:
    return BASE[part] + int(side == "right")


def label(i: int) -> str:
    return (
        ("right" if i % 2 == 0 else "left")
        + " "
        + next(name for name, base in BASE.items() if i in (base, base + 1))
    )


def angle(a: Point, b: Point, c: Point, width: int, height: int) -> float | None:
    """Use atan2 for stable near-straight angles. Subpixel segments are unresolved."""
    ux, uy = (a[0] - b[0]) * width, (a[1] - b[1]) * height
    vx, vy = (c[0] - b[0]) * width, (c[1] - b[1]) * height
    if (
        not all(map(math.isfinite, (ux, uy, vx, vy)))
        or min(math.hypot(ux, uy), math.hypot(vx, vy)) < 1
    ):
        return None
    return math.degrees(math.atan2(abs(ux * vy - uy * vx), ux * vx + uy * vy))


def measurements(ex: Exercise, side: Side) -> list[tuple[Side, str]]:
    primary = "line" if ex.id == "plank" else ex.rule.metric
    pairs = [(side, primary)]
    secondary = ex.rule.secondary
    if secondary in ("opposite_hip", "opposite_shoulder", "both_arms"):
        pairs.append((other(side), "hip" if secondary == "opposite_hip" else "shoulder"))
    if secondary == "bent_knee":
        pairs.append((side, "knee"))
    if secondary in ("hip_fold", "straight_knee", "upper_arm"):
        pairs.append(
            (side, {"hip_fold": "hip", "straight_knee": "knee", "upper_arm": "shoulder"}[secondary])
        )
    return pairs


def angle_axes(ex: Exercise, side: Side) -> list[tuple[int, ...]]:
    """Expose exactly the projected limb segments used for assessed angles."""
    if ex.kind in ("motion", "guided"):
        return []
    return [tuple(index(s, joint) for joint in TRIPLES[key]) for s, key in measurements(ex, side)]


def required(ex: Exercise, side: Side) -> set[int]:
    if ex.kind == "motion":
        m = ex.rule.metric
        ids = {index(side, p) for p in MOTION[m]}
        if m in ("spread", "tilt"):
            ids.add(index(other(side), "knee" if m == "spread" else "ear"))
        return ids
    ids = {index(s, p) for s, m in measurements(ex, side) for p in TRIPLES[m]}
    if ex.kind == "hold":
        ids.add(index(side, "shoulder"))
    if ex.id == "shoulder_blade_squeeze":
        ids.update((11, 12, 13, 14))
    return ids


@dataclass(frozen=True)
class Reading:
    status: str
    note: str
    points: Pose
    confidence: float = 0
    values: dict[str, float] = field(default_factory=dict)
    affected: tuple[int, ...] = ()

    @property
    def valid(self):
        return self.status == "tracking"


def signal(metric: str, side: Side, points: Pose, width: int, height: int) -> float | None:
    def xy(part, limb=side):
        p = points[index(limb, part)]
        return p[0] * width, p[1] * height

    def x(part):
        return xy(part)[0]

    def y(part):
        return xy(part)[1]

    def span(part, ref):
        return math.dist(xy(part), xy(ref))

    if metric == "tilt":
        a, b = xy("ear", "left"), xy("ear", "right")
        if math.dist(a, b) < 1:
            return None
        return (a[1] - b[1]) / math.dist(a, b)
    if metric in ("heel", "toe"):
        delta = y("toe") - y("heel") if metric == "heel" else y("ankle") - y("toe")
        scale = span("ankle", "knee")
    elif metric == "spread":
        delta, scale = math.dist(xy("knee"), xy("knee", other(side))), span("knee", "hip")
    elif metric == "swing":
        delta, scale = x("wrist") - x("shoulder"), span("elbow", "shoulder")
    else:
        scale = span("shoulder", "hip")
        if metric == "lift":
            delta = y("hip") - max(y("wrist"), y("ankle"))
        elif metric == "shrug":
            delta = y("shoulder") - y("ear")
        else:
            delta = x("ear") - x("shoulder")
    return delta / scale if scale >= 1 else None


def calculate(ex: Exercise, side: Side, pose: Pose, w: int, h: int) -> dict[str, float] | None:
    if ex.kind == "motion":
        result = signal(ex.rule.metric, side, pose, w, h)
        return None if result is None else {ex.rule.metric: result}
    values = {}
    for limb, key in measurements(ex, side):
        a, b, c = [pose[index(limb, p)] for p in TRIPLES[key]]
        value = angle(a, b, c, w, h)
        if value is None:
            return None
        values[f"{limb} {'hip' if key == 'line' else key}"] = value
    return values


class Filter:
    """Reject a single jump, smooth display landmarks and median-filter three angle samples."""

    def __init__(self):
        self.clear()

    def clear(self):
        self.previous: Pose = []
        self.stamp = None
        self.window = deque(maxlen=3)
        self.dimensions = None
        self.jumped = False

    def process(
        self, ex: Exercise, side: Side, points: Pose, w: int, h: int, now: float
    ) -> Reading:
        def bad(status, msg, ids=(), confidence=0):
            self.clear()
            return Reading(status, msg, [], confidence, affected=tuple(ids))

        if not points or not any(points):
            return bad("missing", "No person detected. Step into view.")
        if self.dimensions != (w, h, side) or (self.stamp is not None and now - self.stamp > GAP):
            self.clear()
        needs = sorted(required(ex, side))
        for i in needs:
            p = points[i] if i < len(points) else None
            if not p or len(p) != 3 or not all(map(math.isfinite, p)):
                return bad("partial", f"Bring your {label(i)} into view.", [i])
            x, y, v = p
            if not 0 <= x <= 1 or not 0 <= y <= 1:
                return bad("outside", f"Move back to show your {label(i)}.", [i])
            if not VISIBILITY <= v <= 1:
                return bad("uncertain", f"Keep your {label(i)} visible.", [i], max(0, min(v, 1)))
        confidence = round(min(points[i][2] for i in needs), 3)
        if ex.kind == "hold":
            a, b = points[index(side, "shoulder")], points[index(side, "hip")]
            dx, dy = abs((a[0] - b[0]) * w), abs((a[1] - b[1]) * h)
            if (
                max(dx, dy) < 1
                or (ex.id == "wall_sit" and a[1] >= b[1])
                or ((dx > dy) != (ex.id != "wall_sit"))
            ):
                return bad("alignment", "Check your position and keep the camera level.")
        if calculate(ex, side, points, w, h) is None:
            return bad("unresolved", "Separate the visible joints and check the camera angle.")
        dt = now - self.stamp if self.stamp is not None else 1
        if (
            self.previous
            and 0 < dt < 0.10
            and not self.jumped
            and any(math.dist(points[i][:2], self.previous[i][:2]) > 0.24 for i in needs)
        ):
            self.clear()
            self.jumped = True
            return Reading("unstable", "Tracking shifted. Hold still briefly.", [])
        self.jumped = False
        alpha = 1 - math.exp(-max(dt, 0) / 0.038)
        smooth = []
        for i, p in enumerate(points):
            prev = self.previous[i] if i < len(self.previous) else None
            if (
                not p
                or len(p) != 3
                or not all(map(math.isfinite, p))
                or not VISIBILITY <= p[2] <= 1
                or not (0 <= p[0] <= 1 and 0 <= p[1] <= 1)
            ):
                smooth.append(None)
            elif prev:
                smooth.append(
                    (prev[0] + alpha * (p[0] - prev[0]), prev[1] + alpha * (p[1] - prev[1]), p[2])
                )
            else:
                smooth.append(p)
        values = calculate(ex, side, smooth, w, h)
        if values is None:
            return bad("unresolved", "Check the camera angle.")
        self.previous = smooth
        self.dimensions = w, h, side
        self.stamp = now
        self.window.append(values)
        filtered = {k: median(frame[k] for frame in self.window) for k in values}
        return Reading("tracking", "Required landmarks visible.", smooth, confidence, filtered)
