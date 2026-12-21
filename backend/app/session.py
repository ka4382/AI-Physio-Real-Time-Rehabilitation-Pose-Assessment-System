"""A single-connection workout controller. No global camera, timers or shared counters."""

import math
from dataclasses import asdict, replace
from datetime import UTC, datetime

from .contracts import Action, Frame, Rep, ScenarioChange, SetLog, SideChange, Switch, Workout
from .engine.demo import HEIGHT, WIDTH, cycle, pose, simulate
from .engine.evaluator import Calibration, Decision, Evaluator
from .engine.geometry import GAP, Filter, Reading, angle_axes, required


def utcstamp():
    return datetime.now(UTC).isoformat(timespec="milliseconds")


class Session:
    """Persist completed milestones only. Interrupted motion is never replayed."""

    def __init__(self, workout: Workout):
        self.run = workout
        self.scenario = "auto"
        self.dirty = False
        self.last_frame = None
        self.last_seq = 0
        self.last_issue = None
        self.sensor = Filter()
        self.deadline = 0.0
        self._setup()

    def _setup(self):
        w = self.run
        self.status = "finished" if w.ended else "setup"
        self.evaluator = Evaluator(w.exercise, w.step.side, w.step.target, len(w.current.events))
        self.sensor.clear()
        self.learning = Calibration()
        self.steady_at = None
        self.ready = False
        self.motion_time = 0.0
        self.last_issue = None
        self.last_frame = None
        self.reading = Reading("waiting", "Waiting for tracking.", [])
        self.width, self.height = WIDTH, HEIGHT
        self.cue = Decision("Setup", self.reading.note, "neutral")

    def _quiet(self, status, message):
        self.status = status
        self.evaluator.interrupt()
        self.sensor.clear()
        self.ready = False
        self.last_frame = None
        self.steady_at = None
        self.last_issue = None
        self.reading = Reading(status, message, [])
        self.cue = Decision(status.title(), message, "neutral")

    def _begin(self):
        self.status = "running"
        self.motion_time = 0.0
        self.evaluator.interrupt()
        if self.run.started is None:
            self.run.started = utcstamp()
        self.dirty = True

    def _finish(self):
        self.run.ended = utcstamp()
        self._quiet("finished", "Session complete.")
        self.dirty = True

    def _advance(self, now):
        w = self.run
        step = w.step
        log = w.current
        if log.number < step.sets:
            w.logs.append(SetLog(step=log.step, number=log.number + 1))
        elif log.step + 1 < len(w.steps):
            w.logs.append(SetLog(step=log.step + 1, number=1))
        else:
            self._finish()
            return
        self._setup()
        if step.rest:
            self.deadline = now + step.rest
            self._quiet("rest", "Rest before the next set.")
        self.dirty = True

    @property
    def can_change_side(self):
        item = self.run.current
        return self.status == "setup" and item.number == 1 and not item.seconds and not item.events

    def _controls(self, cmd, now):
        w = self.run
        if cmd.kind == "end":
            self._finish()
        elif cmd.kind == "pause" and self.status in ("running", "countdown", "learning"):
            self._quiet("paused", "Session paused.")
            self.dirty = True
        elif (
            cmd.kind in ("retry", "resume")
            and self.status == "paused"
            or cmd.kind == "skip"
            and self.status == "rest"
        ):
            self._setup()
        elif cmd.kind == "reset" and self.status != "rest":
            log = w.current
            w.logs[-1] = SetLog(step=log.step, number=log.number)
            self._setup()
            self.dirty = True
        elif (
            cmd.kind == "start"
            and self.status == "setup"
            and self.ready
            and self.last_frame is not None
            and now - self.last_frame <= GAP
        ):
            self.status = "countdown"
            self.deadline = now + 3
            self.cue = Decision("Countdown", "Get ready.")
        elif isinstance(cmd, SideChange) and self.can_change_side and cmd.side != w.step.side:
            # The selected side belongs to the whole step. Never relabel saved work.
            w.steps[w.current.step] = w.step.model_copy(update={"side": cmd.side})
            self._setup()
            self.dirty = True
        elif isinstance(cmd, Switch) and w.current.step < 11:
            # A switch preserves every finished set and any credited work in the current one.
            # It replaces the remaining plan after the user's confirmation.
            old = w.current
            w.steps = w.steps[: old.step + 1] + [cmd.step]
            w.steps[old.step] = w.steps[old.step].model_copy(update={"sets": old.number})
            w.logs.append(SetLog(step=old.step + 1, number=1))
            self._setup()
            self.scenario = "auto"
            self.dirty = True
        elif isinstance(cmd, ScenarioChange) and w.mode == "demo" and self.scenario != cmd.scenario:
            self.scenario = cmd.scenario
            self.motion_time = 0.0
            self.sensor.clear()
            self.evaluator.interrupt()
            self.steady_at = None
            self.ready = False
            self.last_issue = None
            self.cue = Decision("Position", "Waiting for the new movement.", "neutral")
            self.reading = Reading("waiting", self.cue.message, [])

    def _read(self, frame, now):
        w = self.run
        points = frame.points
        side = self.evaluator.side
        if w.mode == "demo":
            self.width, self.height = WIDTH, HEIGHT
            if self.status == "running":
                points = simulate(w.exercise, side, self.motion_time, self.scenario)
            elif self.status == "learning":
                elapsed = 5 - (self.deadline - now)
                points = pose(w.exercise, side, cycle(max(0.0, elapsed - 1)))
            else:
                points = [] if self.scenario == "lost" else pose(w.exercise, side, 0)
        else:
            self.width, self.height = frame.width, frame.height
        self.reading = self.sensor.process(w.exercise, side, points, self.width, self.height, now)

    def _frame(self, frame, now):
        if self.status == "paused":
            return
        if self.status == "rest":
            if now < self.deadline:
                return
            self._setup()
        w = self.run
        dt = now - self.last_frame if self.last_frame is not None else 0.0
        if (
            dt > GAP
            or dt < 0
            or (w.mode == "camera" and (frame.width, frame.height) != (self.width, self.height))
        ):
            if self.status in ("countdown", "learning"):
                self._setup()
            self.sensor.clear()
            self.evaluator.interrupt()
            self.steady_at = None
            dt = 0.0
        self.last_frame = now
        if self.status == "running" and w.mode == "demo":
            self.motion_time += dt
        self._read(frame, now)
        r = self.reading
        if not r.valid:
            if self.status in ("learning", "countdown"):
                self._setup()
                self.reading = r
            self.steady_at = None
            self.ready = False
            self.last_issue = None
            self.evaluator.interrupt()
            self.cue = Decision("Reposition", r.note, "neutral", r.affected, r.status)
            return
        if self.steady_at is None:
            self.steady_at = now
            dt = 0.0
        self.ready = now - self.steady_at >= 0.45
        if self.status == "setup":
            self.cue = Decision(
                "Ready" if self.ready else "Aligning",
                "Required landmarks in view." if self.ready else "Stay in view for a moment.",
            )
        elif self.status == "countdown":
            if now >= self.deadline:
                if w.exercise.kind == "motion":
                    self.deadline = now + 5
                    self.status = "learning"
                    self.learning = Calibration()
                    self.cue = Decision("Calibrate", "Hold the starting position.")
                else:
                    self._begin()
                    self.cue = Decision("Position", w.exercise.steps[0])
        elif self.status == "learning":
            elapsed = 5 - (self.deadline - now)
            self.learning.observe(elapsed, next(iter(r.values.values())))
            self.cue = Decision(
                "Calibrate",
                "Hold the starting position." if elapsed < 1 else "Show one movement, then return.",
                rule="Learning the visible range",
                progress=elapsed / 5,
            )
            if now >= self.deadline:
                self.evaluator.learned = self.learning.finish()
                if self.evaluator.learned:
                    self._begin()
                    self.cue = Decision("Position", "Range saved for this set. Return to start.")
                else:
                    self._quiet("paused", "Range unclear. Check the camera view and try again.")
        elif self.status == "running":
            w.current.seconds += dt
            decision = self.evaluator.check(r, now)
            self.cue = decision
            item = w.current
            item.best_hold = max(item.best_hold, decision.held)
            issue = (
                decision.message
                if decision.severity in ("adjust", "alert") and decision.phase != "Complete"
                else None
            )
            if decision.completion:
                result = decision.completion
                item.events.append(Rep(**asdict(result)))
                if result.issue and result.issue not in item.issues:
                    item.issues[result.issue] = 1
                self.dirty = True
                if w.exercise.timed or len(item.events) >= w.step.target:
                    self._advance(now)
                    # Preserve the terminal outcome once, even across a rest or exercise boundary.
                    self.cue = decision
            elif issue and issue != self.last_issue:
                item.issues[issue] = item.issues.get(issue, 0) + 1
            self.last_issue = issue

    def handle(self, cmd: Frame | Action | ScenarioChange | Switch | SideChange, now: float):
        if cmd.seq <= self.last_seq:
            return None
        self.last_seq = cmd.seq
        if self.run.ended:
            return self.snapshot(now)
        before = self.run.step.exercise
        if isinstance(cmd, Frame):
            self._frame(cmd, now)
        else:
            self._controls(cmd, now)
        return self.snapshot(now, before)

    def snapshot(self, now, previous=None):
        w = self.run
        w.seq += 1
        r = self.reading
        d = self.cue
        log = w.current
        remaining = (
            math.ceil(max(0.0, self.deadline - now))
            if self.status in ("countdown", "rest", "learning")
            else 0
        )
        terminal = d.completion is not None
        side = d.completion.side if terminal and r.valid else self.evaluator.side
        # Step completion is an event, not a persistent command acknowledgement.
        if terminal:
            if not r.valid:
                # Keep the final outcome, but current cues belong to the new (untracked) state.
                d = Decision(self.status.title(), r.note, "neutral", completion=d.completion)
            self.cue = (
                replace(d, completion=None)
                if self.status == "running"
                else Decision(self.status.title(), self.reading.note, "neutral")
            )
        timestamp = round(datetime.now(UTC).timestamp() * 1000)
        event = {
            **asdict(d),
            "id": f"{w.id}:{w.seq}",
            "session": str(w.id),
            "exercise": previous if terminal and previous else w.step.exercise,
            "seq": w.seq,
            "timestamp": timestamp,
            "expires": timestamp + 800,
            "confidence": r.confidence,
            "tracking": r.status,
            "posture": "unavailable"
            if not r.valid
            else "adjust"
            if d.severity in ("alert", "adjust")
            else "in_range"
            if d.severity == "success"
            else "unscored",
        }
        return {
            "kind": "state",
            "ack": self.last_seq,
            "status": self.status,
            "event": event,
            "step": w.step.model_dump(),
            "index": log.step,
            "stepCount": len(w.steps),
            "set": log.number,
            "side": side,
            "needed": sorted(required(w.exercise, side)),
            "axes": angle_axes(w.exercise, side) if r.valid else [],
            "count": len(log.events),
            "correct": sum(e.correct is True for e in log.events),
            "seconds": w.seconds,
            "remaining": remaining,
            "ready": self.ready,
            "canChangeSide": self.can_change_side,
            "scenario": self.scenario,
            "angles": {k: round(v, 3) for k, v in r.values.items()},
            "points": r.points,
            "width": self.width,
            "height": self.height,
        }
