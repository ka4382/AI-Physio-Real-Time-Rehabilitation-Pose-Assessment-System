"""Kinematic fixtures, expressed in pixels. No state machine or feedback shortcuts."""

import math

from .catalog import Exercise, Side
from .geometry import Pose, index, other

WIDTH, HEIGHT = 960, 720
PERIOD = 4.4
XY = tuple[float, float]


def extend(start: XY, length: float, degrees: float) -> XY:
    rad = math.radians(degrees)
    return start[0] + length * math.cos(rad), start[1] + length * math.sin(rad)


def cycle(seconds: float) -> float:
    t = seconds % PERIOD
    u = min(1.0, max(0.0, (min(t, PERIOD - t) - 0.5) / 1.25))
    return 0.5 - 0.5 * math.cos(math.pi * u)


def pose(ex: Exercise, side: Side, amount: float, fault: bool = False) -> Pose:
    """One projected body. The scenario never sets a rep, angle result or assessment."""
    name = ex.id
    points: Pose = [None] * 33
    q = max(0.0, min(1.0, amount))
    if fault and ex.kind == "motion":
        q *= 0.08
    head = None
    facing = 1

    def put(i, p):
        points[i] = (p[0] / WIDTH, p[1] / HEIGHT, 0.98)

    for limb in (other(side), side):
        near = limb == side
        sign = 1 if limb == "left" else -1
        offset = 0 if near else -36
        base = 485 + offset
        # Standing side view. Use a closed kinematic chain from the fixed foot.
        k = 170.0
        if name == "squat":
            k -= 82 * q
        elif name == "wall_sit":
            k = 126 if fault else 90
        elif name == "sit_to_stand":
            k = 90 + (57 if fault else 80) * q
        tilt = (170 - k) * (0.08 if name in ("wall_sit", "sit_to_stand") else 0.27)
        lean = tilt + (42 * min(q * 2, 1.0) if fault and name == "squat" else 0)
        if name == "calf_raises":
            lean = 0
        ankle = (base, 638 - (36 * q if name == "calf_raises" else 0))
        knee = extend(ankle, 141, -90 + tilt)
        hip = extend(knee, 145, -90 - (180 - k - tilt))
        shoulder = extend(hip, 171, -90 + lean)
        elbow = extend(shoulder, 108, 87)
        wrist = extend(elbow, 100, 80)
        if name in ("squat", "sit_to_stand"):
            elbow = extend(shoulder, 114, 6)
            wrist = extend(elbow, 110, 2)
        if name == "wall_pushup":
            flexion = 170 - (118 if fault else 82) * q
            # Equal arm lengths and fixed hands at the wall.
            reach = 215 * math.sin(math.radians(flexion / 2))
            shoulder = (base + 222 - reach, 194 + 18 * q)
            hip = (base + (222 - reach) * 0.56, 368)
            elbow = extend(shoulder, 107.5, (180 - flexion) / 2)
            wrist = extend(elbow, 107.5, -(180 - flexion) / 2)
        if name in (
            "arm_raise",
            "wall_slides",
            "neck_stretch",
            "shoulder_blade_squeeze",
            "pendulum_swings",
        ):
            shoulder = (480 + sign * 74, 240)
            hip = (480 + sign * 50, 410)
            knee = (480 + sign * 58, 528)
            ankle = (480 + sign * 64, 642)
            s = 12.0
            if name == "arm_raise" and near:
                s = 18 + (124 if fault else 151) * q
            elif name == "wall_slides":
                s = 90 + (74 if near or not fault else 14) * q
            elif name == "shoulder_blade_squeeze":
                s = 40 + 12 * q
            elif name == "pendulum_swings" and near:
                s = 6 + 38 * q
            down = math.degrees(math.atan2(170, -sign * 24))
            elbow = extend(shoulder, 104, down - sign * s)
            wrist = extend(elbow, 97, -90 if name == "wall_slides" else down - sign * s)
            head = (480, 168)
        elif name == "bicep_curl" and near:
            direction = 87 - (54 if fault else 8) * q
            elbow = extend(shoulder, 110, direction)
            wrist = extend(elbow, 109, direction - (10 + 137 * q))
        elif name == "chin_tucks":
            head = (508 - 39 * q, 120)
        elif name == "shoulder_rolls":
            shoulder = (shoulder[0] + 11 * math.sin(q * math.pi), shoulder[1] - 31 * q)
            elbow = extend(shoulder, 108, 87)
            wrist = extend(elbow, 101, 77)
            head = (480, 120)
        elif name == "ankle_circles":
            hip = (360 + offset, 385)
            shoulder = (345 + offset, 206)
            knee = (500 + offset, 387)
            ankle = (559 + offset, 514 if near else 584)
            elbow = (390 + offset, 305)
            wrist = (453 + offset, 360)
        elif name in (
            "straight_leg_raise",
            "side_leg_lift",
            "heel_slides",
            "bridge",
            "pelvic_tilts",
            "dead_bug",
            "clamshells",
        ):
            d = 0 if near else 27
            facing = -1
            hip = (460, 530 + d)
            shoulder = (274, 530 + d)
            elbow = (370, 559 + d)
            wrist = (470, 567 + d)
            knee = (606, 527 + d)
            ankle = (752, 524 + d)
            head = (202, 522)
            if name in ("straight_leg_raise", "side_leg_lift") and near:
                bend = 7 + (86 if name == "straight_leg_raise" else 79) * q
                knee = extend(hip, 154, -bend)
                ankle = extend(knee, 147, -bend + (42 * q if fault else 2))
            elif name == "heel_slides" and near:
                bend = 4 + (57 if fault else 42) * q
                knee = extend(hip, 145, -bend)
                ankle = extend(knee, 145, bend)
            elif name in ("bridge", "pelvic_tilts"):
                rise = (132 if name == "bridge" else 12) * q
                hip = (442 - 27 * q, 533 + d - rise)
                knee = (499 + 49 * q, 368 + d - 46 * q)
                ankle = (581 + 33 * q, 531 + d)
                if fault and name == "bridge":
                    ankle = extend(knee, 150, 62 - 90 * q)
            elif name == "clamshells":
                knee = (577, 452 + d * 2 - (92 * q if near else 0))
                ankle = (698, 535 + d / 2)
            elif name == "dead_bug":
                bend = 90 - 80 * q if near else 90
                knee = extend(hip, 141, -bend)
                ankle = extend(knee, 139, 0)
                direction = -90 - (78 * q if not near and not fault else 0)
                elbow = extend(shoulder, 97, direction)
                wrist = extend(elbow, 92, direction)
        elif name in ("bird_dog", "cat_cow", "childs_pose", "plank", "superman"):
            d = 0 if near else 24
            facing = -1
            shoulder = (355 + offset, 383 + d)
            hip = (542 + offset, 383 + d)
            elbow = (352 + offset, 478 + d)
            wrist = (350 + offset, 574 + d)
            knee = (545 + offset, 549 + d)
            ankle = (697 + offset, 560 + d)
            head = (288, 363)
            if name == "bird_dog":
                arm = 90 + 80 * q if near else 90
                elbow = extend(shoulder, 97, arm)
                wrist = extend(elbow, 96, arm)
                leg = 90 - 83 * q if not near and not fault else 90
                knee = extend(hip, 152, leg)
                ankle = extend(knee, 144, 3)
            elif name == "cat_cow":
                hip = (529 + offset, 409 - 54 * q + d)
                shoulder = (355 + offset, 403 - 30 * q + d)
                head = (285, 340 + 70 * q)
            elif name == "plank":
                hip = (540 + offset, (350 if fault else 459) + d)
                knee = (674 + offset, 513 + d)
                ankle = (801 + offset, 564 + d)
                head = (287, 350)
            elif name == "childs_pose":
                hip = (589 + offset, 439 + d)
                shoulder = (404 + offset, 474 + d)
                knee = extend(hip, 146, 125 if not fault else 83)
                ankle = extend(knee, 145, 0)
                elbow = (312 + offset, 515 + d)
                wrist = (213 + offset, 544 + d)
                head = (345, 500)
            elif name == "superman":
                shoulder = (361 + offset, 481 + d - 33 * q)
                hip = (529 + offset, 485 + d)
                knee = (677 + offset, 484 + d - 52 * q)
                ankle = (810 + offset, 485 + d - 93 * q)
                elbow = (259 + offset, 481 + d - 71 * q)
                wrist = (163 + offset, 480 + d - 102 * q)
                head = (304, 448 - 35 * q)
        for part, point in (
            ("shoulder", shoulder),
            ("elbow", elbow),
            ("wrist", wrist),
            ("hip", hip),
            ("knee", knee),
            ("ankle", ankle),
        ):
            put(index(limb, part), point)
        heel = (ankle[0] - 14 * facing, ankle[1] + 20)
        toe = (ankle[0] + 52 * facing, ankle[1] + 23)
        if name == "calf_raises":
            toe = (base + 46, 661)
        elif name == "ankle_circles" and near:
            toe = extend(ankle, 61, 35 - 75 * q)
        elif name in (
            "straight_leg_raise",
            "side_leg_lift",
            "dead_bug",
            "heel_slides",
            "bridge",
            "pelvic_tilts",
            "clamshells",
        ):
            toe = extend(ankle, 49, -65)
            heel = extend(ankle, 15, 90)
        for part, point in (("heel", heel), ("toe", toe)):
            put(index(limb, part), point)
        if near and head is None:
            # Keep the head above the outstretched arms during the exaggerated squat fault.
            head = extend(shoulder, 71, -80 + (0.42 * lean if name == "squat" else lean))
    for ear, s in ((7, 1), (8, -1)):
        put(ear, (head[0] + s * 24, head[1] + s * (24 * q if name == "neck_stretch" else 2)))
    put(0, (head[0] + (0 if name == "neck_stretch" else 25 * facing), head[1] + 4))
    if fault and ex.kind == "guided":
        points[index(side, ex.rule.metric)] = None
    return points


def simulate(ex: Exercise, side: Side, elapsed: float, scenario: str) -> Pose:
    if scenario == "lost":
        return []
    amount = cycle(elapsed)
    if scenario == "partial":
        amount *= 0.35
    # Only angle-scored cycles can finish with an incorrect result. A partial
    # calibrated motion is intentionally a non-event, selectable separately.
    fault = scenario == "fault" or (
        scenario == "auto" and ex.kind == "rep" and int(elapsed / PERIOD) % 3 == 1
    )
    # Give timed practice an interruption once, then allow continuous completion.
    if ex.timed and scenario == "auto":
        fault = 1.4 <= elapsed < 2.8
    return pose(ex, side, amount, fault)
