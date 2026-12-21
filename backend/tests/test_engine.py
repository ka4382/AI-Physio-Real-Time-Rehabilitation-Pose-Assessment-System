"""Replay actual landmark geometry with injected monotonic time, on both anatomical sides."""

import math
import random
from collections import Counter

import pytest

from backend.app.engine.catalog import CATALOG
from backend.app.engine.demo import HEIGHT, WIDTH, cycle, pose
from backend.app.engine.evaluator import Calibration, Evaluator
from backend.app.engine.geometry import Filter, Reading, angle, other, required

exercises = pytest.mark.parametrize("ex", CATALOG.values(), ids=CATALOG.keys())


def calibration(ex, side):
    sensor = Filter()
    learn = Calibration()
    for i in range(100):
        t = i / 20
        r = sensor.process(ex, side, pose(ex, side, cycle(max(0, t - 1))), WIDTH, HEIGHT, t)
        assert r.valid
        learn.observe(t, next(iter(r.values.values())))
    return learn.finish()


def replay(ex, side="left", mode="valid", hz=20, cycles=1):
    sensor = Filter()
    engine = Evaluator(ex, side, 2)
    if ex.kind == "motion":
        engine.learned = calibration(ex, side)
        assert engine.learned
    results = []
    rng = random.Random(291)
    for i in range(round(4.4 * cycles * hz) + 1):
        t = i / hz
        q = cycle(t)
        if mode == "incomplete":
            q *= 0.35
            if ex.timed and t > 1:
                break
        if mode in ("noise", "stationary"):
            q = 0.0
        active = engine.side
        points = pose(ex, active, q, mode == "fault")
        if mode == "noise":
            points = [
                (p[0] + rng.uniform(-0.0009, 0.0009), p[1] + rng.uniform(-0.0009, 0.0009), p[2])
                if p
                else None
                for p in points
            ]
        if mode == "loss" and 1.7 <= t < 3.5:
            points = []
        if mode == "missing":
            points[min(required(ex, active))] = None
        if mode == "low":
            idx = max(required(ex, active))
            points[idx] = (*points[idx][:2], 0.3)
        if mode in ("noise", "stationary") and ex.timed and t > 1.5:
            points = []
        reading = sensor.process(ex, active, points, WIDTH, HEIGHT, t)
        decision = engine.check(reading, t)
        results.append(decision)
        if decision.completion and ex.timed:
            break
    return results


def test_catalog():
    assert Counter(e.kind for e in CATALOG.values()) == {
        "hold": 3,
        "rep": 12,
        "guided": 3,
        "motion": 8,
    }
    for i, ex in CATALOG.items():
        assert i == ex.id and len(ex.steps) == 3 and ex.tip and ex.limit and ex.camera
        assert ex.public()["landmarks"]


@exercises
@pytest.mark.parametrize("side", ["left", "right"])
def test_full_movement(ex, side):
    states = replay(ex, side)
    complete = [s.completion for s in states if s.completion]
    assert len(complete) == 1
    assert complete[0].correct is (True if ex.kind in ("rep", "hold") else None)
    assert complete[0].side == side
    if ex.timed:
        assert complete[0].seconds == 2
    elif ex.kind == "rep":
        assert ex.rule.band[0] <= complete[0].peak <= ex.rule.band[1]


@exercises
@pytest.mark.parametrize("mode", ["incomplete", "stationary", "noise", "loss", "missing", "low"])
def test_no_credit(ex, mode):
    results = replay(ex, mode=mode)
    assert not any(d.completion for d in results)
    if mode in ("missing", "low"):
        assert all(d.severity == "neutral" for d in results)
    if mode == "loss":
        assert all(d.severity == "neutral" for d in results[35:69])


@exercises
def test_fault_case(ex):
    results = replay(ex, mode="fault")
    completions = [d.completion for d in results if d.completion]
    if ex.kind == "rep":
        assert len(completions) == 1 and completions[0].correct is False
        assert completions[0].issue
        assert any(d.affected and d.severity in ("adjust", "alert") for d in results)
    else:
        assert not completions
        assert not any(d.severity == "success" for d in results)


@exercises
def test_recovers_without_counting_across_loss(ex):
    states = replay(ex, mode="loss", cycles=2)
    assert sum(s.completion is not None for s in states) == 1


@pytest.mark.parametrize("name", ["bird_dog", "dead_bug"])
def test_alternates_only_after_a_completed_return(name):
    results = replay(CATALOG[name], cycles=3)
    assert [r.completion.side for r in results if r.completion] == ["left", "right", "left"]


def test_angle_units_aspect_and_mirror():
    points = [(0.1, 0.25, 1), (0.35, 0.25, 1), (0.6, 0.75, 1)]
    assert angle(*points, 800, 400) == pytest.approx(135)
    assert angle(*[(1 - x, y, v) for x, y, v in points], 800, 400) == pytest.approx(135)
    assert angle(*points, 400, 400) != pytest.approx(135)
    assert angle(points[1], points[1], points[2], 800, 400) is None
    assert angle((math.nan, 1, 1), *points[1:], 800, 400) is None


def test_single_limb_and_bad_coordinates():
    ex = CATALOG["squat"]
    points = pose(ex, "left", 0)
    points[25] = (-0.1, 0.4, 0.9)
    f = Filter()
    assert f.process(ex, "left", points, 960, 720, 0).status == "outside"
    assert f.process(ex, other("left"), points, 960, 720, 0).valid
    points[25] = points[23]
    assert f.process(ex, "left", points, 960, 720, 1).status == "unresolved"
    assert not f.process(ex, "left", points[:3], 960, 720, 2).valid


@pytest.mark.parametrize("hz", [10, 15, 24, 30, 60])
def test_real_time_gate_and_whole_cycle(hz):
    ex = CATALOG["squat"]
    result = replay(ex, mode="fault", hz=hz, cycles=2)
    assert sum(d.completion is not None for d in result) == 2
    assert any(d.severity == "alert" and d.affected == (23,) for d in result)
    assert all(d.completion.correct is False for d in result if d.completion)
    assert all(d.completion.peak == pytest.approx(88, abs=0.4) for d in result if d.completion)


def test_inactive_time_never_advances_hold():
    ex = CATALOG["wall_sit"]
    ev = Evaluator(ex, "left", 5)
    f = Filter()
    for t in (0, 0.1, 0.2, 0.3, 25, 25.1, 25.2, 25.3):
        d = ev.check(f.process(ex, "left", pose(ex, "left", 0), 960, 720, t), t)
        assert d.held <= 0.11
    ev.interrupt()
    assert ev.held == 0


def test_calibration_rejects_tiny_signal():
    cal = Calibration()
    for n in range(100):
        cal.observe(n / 20, 0.003 * (n % 2))
    assert cal.finish() is None


def segment_sequence(name, sequence, secondary):
    ev = Evaluator(CATALOG[name], "left", 2)
    if ev.ex.kind == "motion":
        ev.learned = (0.0, 1.0)
    results = []
    for value in sequence:
        reading = Reading("tracking", "Visible", [], 1.0, {"main": value, "other": secondary})
        for _ in range(10):
            results.append(ev.check(reading, len(results) * 0.04))
    return [d.completion for d in results if d.completion]


@pytest.mark.parametrize("name", ["sit_to_stand", "dead_bug", "bird_dog", "wall_slides"])
def test_a_deep_bend_cannot_substitute_for_a_right_angle_start(name):
    assert not segment_sequence(name, (25, 125, 165, 125, 25), 165)
    assert len(segment_sequence(name, (90, 125, 165, 125, 90), 165)) == 1


@pytest.mark.parametrize("name", ["dead_bug", "bird_dog", "wall_slides"])
def test_paired_limb_rule_applies_across_the_entire_accepted_target_zone(name):
    (rep,) = segment_sequence(name, (90, 120, 152, 120, 90), 90)
    assert rep.correct is False and rep.issue
    (good,) = segment_sequence(name, (90, 120, 152, 120, 90), 165)
    assert good.correct


def test_motion_needs_a_return_to_the_demonstrated_baseline():
    assert not segment_sequence("calf_raises", (0, 0.5, 1, 0.5, -0.8), 0)
    assert len(segment_sequence("calf_raises", (0, 0.5, 1, 0.5, 0), 0)) == 1
