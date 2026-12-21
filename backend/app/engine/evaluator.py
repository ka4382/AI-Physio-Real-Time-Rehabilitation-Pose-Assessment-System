"""Time-based state machines. The caller supplies monotonic seconds, even in tests."""

from dataclasses import dataclass, replace
from statistics import median
from typing import Literal

from .catalog import Exercise, Side
from .geometry import GAP, Reading, index, other

DWELL = 0.14
FAULT_DWELL = 0.18
Cue = Literal["neutral", "guidance", "adjust", "alert", "success"]


@dataclass(frozen=True)
class Outcome:
    side: Side
    correct: bool | None
    peak: float | None
    seconds: float
    issue: str | None = None


@dataclass(frozen=True)
class Decision:
    phase: str
    message: str
    severity: Cue = "guidance"
    affected: tuple[int, ...] = ()
    rule: str = ""
    progress: float = 0
    held: float = 0
    completion: Outcome | None = None


def clamp(n: float):
    return max(0.0, min(1.0, n))


class Calibration:
    """Observe a baseline followed by one user-selected excursion, not a medical range."""

    def __init__(self):
        self.baseline = []
        self.samples = []

    def observe(self, elapsed: float, value: float):
        if elapsed < 1:
            self.baseline.append(value)
        elif elapsed < 5:
            self.samples.append(value)

    def finish(self) -> tuple[float, float] | None:
        if len(self.baseline) < 4 or len(self.samples) < 6:
            return None
        center = median(self.baseline)
        jitter = median(abs(v - center) for v in self.baseline)
        # A high quantile, rather than one extreme frame, defines the demonstrated excursion.
        ordered = sorted(self.samples, key=lambda v: abs(v - center))
        end = ordered[int(0.90 * (len(ordered) - 1))]
        if abs(end - center) < max(0.07, 8 * jitter):
            return None
        return center, end


class Evaluator:
    def __init__(self, ex: Exercise, side: Side, target: int, count: int = 0):
        self.ex = ex
        self.side = other(side) if ex.rule.alternate and count % 2 else side
        self.target = target
        self.learned: tuple[float, float] | None = None
        self.interrupt()

    def interrupt(self):
        """Discard only partial movements. The session owns durable counts and the active side."""
        self.phase = "Position"
        self.stable_at = None
        self.last_at = None
        self.started = None
        self.peak = None
        self.fault = None
        self.pending = None
        self.fault_at = None
        self.held = 0.0
        self.feedback_until = 0.0
        self.previous_finish = None

    def stable(self, condition: bool, now: float):
        if not condition:
            self.stable_at = None
        elif self.stable_at is None:
            self.stable_at = now
        return self.stable_at is not None and now - self.stable_at >= DWELL

    def fault_for(self, reason, now, dwell=FAULT_DWELL):
        if reason != self.pending:
            self.pending, self.fault_at = reason, now
        if reason and now - self.fault_at >= dwell:
            if self.phase in ("Moving", "Target", "Returning") and self.fault is None:
                self.fault = reason
            return reason
        return None

    def check(self, reading: Reading, now: float) -> Decision:
        if self.last_at is not None and (now < self.last_at or now - self.last_at > GAP):
            self.interrupt()
        if not reading.valid:
            self.interrupt()
            return Decision("Reposition", reading.note, "neutral", reading.affected, reading.status)
        dt = 0 if self.last_at is None else now - self.last_at
        self.last_at = now
        angle, *secondary = reading.values.values()
        if self.ex.timed:
            return self._hold(angle, now, dt)
        return self._cycle(angle, secondary[0] if secondary else None, now)

    def _hold(self, value, now, dt):
        rule = self.ex.rule
        guided = self.ex.kind == "guided"
        in_band = guided or rule.band[0] <= value <= rule.band[1]
        if not in_band:
            self.phase = "Position"
            self.held, self.started, self.stable_at = 0.0, None, None
            if self.ex.id == "plank":
                msg = "Line up shoulder, hip and ankle."
            else:
                msg = (
                    "Ease the bend in your knee."
                    if value < rule.band[0]
                    else "Check your knee bend."
                )
            issue = self.fault_for((msg, index(self.side, rule.metric)), now)
            if issue:
                return Decision(
                    "Position", issue[0], "adjust", (issue[1],), "Outside the hold range"
                )
            return Decision("Position", "Find your hold position.")
        self.fault_for(None, now)
        if not self.stable(True, now):
            return Decision("Position", "Hold steady to begin.")
        self.phase = "Practice" if guided else "Holding"
        if self.started is None:
            self.started = now
        else:
            self.held = min(float(self.target), self.held + dt)
        done = self.held >= self.target - 1e-6
        if done:
            self.held = float(self.target)
        outcome = Outcome(self.side, None if guided else True, None, self.held) if done else None
        return Decision(
            "Complete" if done else self.phase,
            "Time complete."
            if done
            else "Follow the steps at your own pace."
            if guided
            else "Hold steady.",
            "guidance" if guided else "success",
            rule="Visibility timer" if guided else "Continuous in-range time",
            progress=self.held / self.target,
            held=self.held,
            completion=outcome,
        )

    def _deviation(self, value, secondary, at_target):
        r = self.ex.rule
        if self.ex.kind == "motion":
            return None
        s = self.side
        if r.secondary == "hip_fold" and secondary < 60:
            return "Keep your torso more upright.", index(s, "hip")
        if r.secondary == "straight_knee" and secondary < 160:
            return "Keep the raised leg straight.", index(s, "knee")
        if r.secondary == "bent_knee" and secondary >= 160:
            return "Keep your knees bent during the lift.", index(s, "knee")
        if r.secondary == "upper_arm" and secondary > 40:
            return "Keep your upper arm still.", index(s, "shoulder")
        if at_target:
            if r.secondary == "opposite_hip" and secondary < 140:
                return "Reach with the opposite leg.", index(other(s), "hip")
            if r.secondary == "opposite_shoulder" and secondary < 140:
                return "Reach with the opposite arm.", index(other(s), "shoulder")
            if r.secondary == "both_arms" and secondary < 150:
                return "Bring both arms up together.", index(other(s), "shoulder")
        if r.target < r.start and value < r.band[0]:
            return f"Ease the bend at your {r.metric}.", index(s, r.metric)
        return None

    def _cycle(self, value, secondary, now):
        r = self.ex.rule
        motion = self.ex.kind == "motion"
        if motion and self.learned is None:
            return Decision("Calibrate", "Demonstrate a comfortable range first.", "neutral")
        start, end = self.learned if motion else (r.start, r.target)
        progress = (value - start) / (end - start)
        # Boundaries retain the historical bands, with disjoint zones and explicit dwell.
        if motion:
            at_start = abs(progress) <= 0.18
        elif self.ex.id in ("bird_dog", "dead_bug", "sit_to_stand", "wall_slides"):
            # These entries begin at an intermediate position, not an end of the range.
            at_start = abs(value - start) <= 10
        elif self.ex.id == "bridge":
            at_start = value < start
        else:
            at_start = progress <= min(0.2, 10 / abs(end - start))
        at_target = progress >= (0.82 if motion else 1 - min(0.2, 15 / abs(end - start)))
        shown = clamp(progress)
        paired = r.secondary in ("opposite_hip", "opposite_shoulder", "both_arms")
        # If the primary limb stays in the target zone just long enough for credit,
        # the same observation window must classify a missing contralateral reach.
        correction = self.fault_for(
            self._deviation(value, secondary, at_target), now, DWELL if paired else FAULT_DWELL
        )
        hint = (
            "Return to your starting position."
            if motion
            else f"Start with your {self.side} {r.metric} near {start:g}°."
        )
        reason = f"{self.side.title()} {r.metric} · " + (
            "personal range" if motion else f"{start:g}° → {end:g}° → {start:g}°"
        )
        if self.phase == "Position" and self.stable(at_start, now):
            self.phase, self.stable_at = "Ready", None
        if self.phase == "Ready":
            hint = self.ex.steps[1]
            if not at_start:
                self.phase, self.started, self.peak = "Moving", now, value
                self.previous_finish = None
        if self.phase in ("Moving", "Target", "Returning"):
            if (value - self.peak) * (end - start) > 0:
                self.peak = value
            if correction and not self.fault:
                self.fault = correction
            if self.phase == "Moving":
                hint = self.ex.steps[1]
                if self.stable(at_target, now):
                    self.phase, self.stable_at = "Target", None
                elif at_start:
                    self.phase, self.stable_at, self.fault = "Ready", None, None
                    hint = "Range incomplete. Start again."
            if self.phase == "Target":
                hint = self.ex.steps[2]
                if not at_target:
                    self.phase = "Returning"
            if self.phase == "Returning":
                hint = self.ex.steps[2]
                if self.stable(at_start, now):
                    return self._finish(now, motion, r)
        if correction:
            return Decision(
                self.phase,
                correction[0],
                "alert" if self.fault else "adjust",
                (correction[1],),
                reason,
                shown,
            )
        if self.previous_finish and now < self.feedback_until:
            return self.previous_finish
        return Decision(self.phase, hint, "guidance", rule=reason, progress=shown)

    def _finish(self, now, motion, r):
        side = self.side
        if not motion and not self.fault and not r.band[0] <= self.peak <= r.band[1]:
            self.fault = (f"Check the {r.metric} range on the next rep.", index(side, r.metric))
        ok = None if motion else self.fault is None
        issue = self.fault[0] if self.fault else None
        outcome = Outcome(
            side, ok, None if motion else round(self.peak, 1), round(now - self.started, 3), issue
        )
        msg = "Motion counted." if motion else "Rep in range." if ok else f"Last rep · {issue}"
        decision = Decision(
            "Complete",
            msg,
            "guidance" if motion else "success" if ok else "adjust",
            (self.fault[1],) if issue else (),
            "Full cycle with persistent deviation" if issue else "Stable target and return",
            1,
            completion=outcome,
        )
        self.interrupt()
        if r.alternate:
            self.side = other(self.side)
        self.feedback_until = now + 0.85
        self.previous_finish = replace(decision, completion=None)
        return decision
