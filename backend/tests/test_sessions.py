from uuid import uuid4

import pytest

from backend.app.contracts import COMMAND, Step, Workout
from backend.app.engine.catalog import CATALOG
from backend.app.session import Session, utcstamp


def create(ex="squat", target=3, sets=1):
    return Session(
        Workout(
            id=uuid4(),
            title="Test",
            mode="demo",
            created=utcstamp(),
            steps=[Step(exercise=ex, target=target, sets=sets, rest=2)],
        )
    )


def send(session, t, kind="frame", **extra):
    return session.handle(
        COMMAND.validate_python({"seq": session.last_seq + 1, "kind": kind, **extra}), t
    )


def ready(s, start=0.0):
    for n in range(13):
        state = send(s, start + n * 0.05)
    assert state["ready"]
    return send(s, start + 0.65, "start")


@pytest.mark.parametrize("name", list(CATALOG))
def test_full_session_all_entries(name):
    ex = CATALOG[name]
    s = create(name, 2)
    assert ready(s)["status"] == "countdown"
    messages = []
    for n in range(14, 400):
        snap = send(s, n * 0.05)
        messages.append(snap["event"])
        if snap["status"] == "finished":
            break
    assert snap["status"] == "finished"
    assert snap["event"]["severity"] == "neutral" and snap["axes"] == []
    assert snap["event"]["posture"] == "unavailable"
    assert len({msg["id"] for msg in messages}) == len(messages)
    saved = s.run.summary(True)
    assert [m["completion"] for m in messages if m["completion"]] == saved["parts"][0]["events"]
    if ex.timed:
        assert saved["hold"] == 2 and saved["reps"] == 0
    else:
        assert saved["reps"] == 2
        if ex.kind == "motion":
            assert saved["unassessed"] == 2
        else:
            assert saved["correct"] == 1


def test_feedback_geometry_uses_the_measured_side_until_the_next_alternating_frame():
    s = create("bird_dog")
    ready(s)
    for n in range(14, 200):
        state = send(s, n * 0.05)
        if state["event"]["completion"]:
            break
    assert state["event"]["completion"]["side"] == state["side"] == "left"
    assert state["axes"] == [(13, 11, 23), (12, 24, 26)]
    following = send(s, (n + 1) * 0.05)
    assert following["side"] == "right"
    assert following["axes"] == [(14, 12, 24), (11, 23, 25)]


def test_side_change_in_setup_requires_fresh_tracking_and_never_relabels_work():
    s = create()
    for i in range(12):
        result = send(s, i * 0.05)
    assert result["ready"] and result["canChangeSide"]
    changed = send(s, 0.6, "side", side="right")
    assert changed["side"] == "right" and not changed["ready"]
    assert 26 in changed["needed"] and 25 not in changed["needed"]
    assert changed["event"]["posture"] == "unavailable" and not changed["points"]
    assert send(s, 0.7, "start")["status"] == "setup"
    ready(s, 1.0)
    for i in range(34, 192):
        send(s, i * 0.05)
    send(s, 10, "pause")
    assert not send(s, 11, "resume")["canChangeSide"]
    assert send(s, 12, "side", side="left")["side"] == "right"
    assert s.run.current.events[0].side == "right"


def test_pause_and_switch_and_reset():
    s = create()
    ready(s)
    for n in range(14, 165):
        snap = send(s, n * 0.05)
    assert snap["count"] == 1
    total = snap["seconds"]
    for i in range(3):
        assert send(s, 9 + i, "pause")["status"] == "paused"
    assert send(s, 80)["seconds"] == total
    assert send(s, 81, "resume")["status"] == "setup"
    assert send(s, 82, "switch", step={"exercise": "plank", "target": 5})["count"] == 0
    assert s.run.summary()["reps"] == 1
    assert send(s, 83, "reset")["event"]["exercise"] == "plank"
    assert send(s, 84, "end")["status"] == "finished"
    assert len(s.run.logs) == 2 and s.run.summary()["reps"] == 1


def test_switch_replaces_unused_steps_even_for_a_full_twelve_step_plan():
    s = create()
    s.run.steps.extend([Step(exercise="squat", target=3) for _ in range(11)])
    result = send(s, 0, "switch", step={"exercise": "plank", "target": 10})
    assert result["stepCount"] == 2 and result["step"]["exercise"] == "plank"
    for i in range(2, 12):
        send(s, i, "switch", step={"exercise": "squat", "target": 2})
    last = send(s, 12, "switch", step={"exercise": "plank", "target": 10})
    assert last["stepCount"] == 12 and last["step"]["exercise"] == "squat"


def test_confirmation_required_after_loss_and_between_sets():
    s = create(sets=2, target=1)
    assert send(s, 0, "start")["status"] == "setup"
    ready(s)
    send(s, 0.8, "scenario", scenario="lost")
    assert send(s, 0.85)["status"] == "setup"
    send(s, 0.9, "scenario", scenario="good")
    ready(s, 1.0)
    for i in range(34, 200):
        snap = send(s, i / 20)
        if snap["status"] == "rest":
            break
    assert snap["set"] == 2 and snap["remaining"] == 2
    assert send(s, 10, "skip")["status"] == "setup"
    assert s.run.summary()["reps"] == 1


def test_stale_control_cannot_overwrite_session():
    s = create()
    ready(s)
    assert s.handle(COMMAND.validate_python({"kind": "end", "seq": 1}), 1) is None
    assert not s.run.ended


def test_a_single_lost_sample_cancels_remaining_good_cue():
    s = create()
    ready(s)
    for n in range(14, 159):
        send(s, n / 20)
    send(s, 8, "scenario", scenario="lost")
    snap = send(s, 8.05)
    assert snap["event"]["severity"] == "neutral"
    assert snap["event"]["posture"] == "unavailable" and not snap["points"]
    assert snap["count"] == 1
