"""Validated request, command and durable state models."""

from datetime import date
from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, field_validator, model_validator

from .engine.catalog import CATALOG, Side
from .engine.geometry import Pose

Mode = Literal["demo", "camera"]
Scenario = Literal["auto", "good", "fault", "partial", "lost"]
ExerciseID = Annotated[str, Field(min_length=1, max_length=60)]
Name = Annotated[str, Field(min_length=1, max_length=70, pattern=r"^[^\x00-\x1f\x7f]+$")]
Email = Annotated[str, Field(max_length=254, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")]
Integer = Annotated[int, Field(strict=True, ge=1, le=300)]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False, validate_default=True)


class Profile(Input):
    name: Name
    phone: str | None = Field(default=None, max_length=30)
    dob: date | None = None
    age: int | None = Field(default=None, ge=1, le=125)
    height: float | None = Field(default=None, gt=0, le=300)
    weight: float | None = Field(default=None, gt=0, le=1000)

    @field_validator("name")
    @classmethod
    def present(cls, v):
        if not v.strip():
            raise ValueError("Provide a display name")
        return v.strip()

    @field_validator("dob")
    @classmethod
    def past(cls, v):
        if v and v > date.today():
            raise ValueError("Invalid birth date")
        return v


class Credentials(Input):
    email: Email
    password: str = Field(min_length=1, max_length=256)


class Registration(Credentials, Profile):
    password: str = Field(min_length=8, max_length=256)


class Confirm(Input):
    confirm: Literal["DELETE"]


class Step(Input):
    exercise: ExerciseID
    target: Integer
    sets: int = Field(default=1, ge=1, le=8, strict=True)
    side: Side = "left"
    rest: int = Field(default=15, ge=0, le=300, strict=True)

    @model_validator(mode="after")
    def usable(self) -> Self:
        ex = CATALOG.get(self.exercise)
        if not ex:
            raise ValueError("Unknown exercise")
        if not ex.timed and self.target > 50:
            raise ValueError("Choose a target from 1 to 50")
        return self


class Plan(Input):
    title: Name
    steps: list[Step] = Field(min_length=1, max_length=12)


class Start(Plan):
    id: UUID
    mode: Mode


class Preferences(Input):
    favorites: list[str] = Field(default_factory=list, max_length=50)
    routines: list[Plan] = Field(default_factory=list, max_length=30)

    @field_validator("favorites")
    @classmethod
    def supported(cls, values):
        if any(item not in CATALOG for item in values):
            raise ValueError("Unknown favorite")
        return list(dict.fromkeys(values))


class Rep(Input):
    side: Side
    correct: bool | None
    peak: float | None
    seconds: float
    issue: str | None


class SetLog(Input):
    step: int
    number: int
    seconds: float = 0
    events: list[Rep] = Field(default_factory=list)
    issues: dict[str, int] = Field(default_factory=dict)
    best_hold: float = 0


class Workout(Start):
    created: str
    started: str | None = None
    ended: str | None = None
    logs: list[SetLog] = Field(default_factory=lambda: [SetLog(step=0, number=1)])
    seq: int = 0
    revision: int = 0

    @property
    def current(self):
        return self.logs[-1]

    @property
    def step(self):
        return self.steps[self.current.step]

    @property
    def exercise(self):
        return CATALOG[self.step.exercise]

    @property
    def seconds(self):
        return round(sum(item.seconds for item in self.logs), 3)

    def summary(self, detail: bool = False):
        parts = []
        for item in self.logs:
            step = self.steps[item.step]
            ex = CATALOG[step.exercise]
            part = {
                "exercise": ex.id,
                "name": ex.name,
                "step": item.step,
                "number": item.number,
                "seconds": round(item.seconds, 2),
                "target": step.target,
                "timed": ex.timed,
                "reps": 0 if ex.timed else len(item.events),
                "correct": sum(e.correct is True for e in item.events) if not ex.timed else 0,
                "unassessed": sum(e.correct is None for e in item.events) if not ex.timed else 0,
                "hold": round(item.best_hold, 2) if ex.timed else 0,
                "issues": item.issues,
                "done": bool(item.events) if ex.timed else len(item.events) >= step.target,
            }
            if detail:
                part["events"] = [r.model_dump() for r in item.events]
            parts.append(part)
        totals = {
            key: sum(p[key] for p in parts) for key in ("reps", "correct", "unassessed", "hold")
        }
        return {
            "id": str(self.id),
            "mode": self.mode,
            "title": self.title,
            "created": self.created,
            "started": self.started,
            "ended": self.ended,
            "seconds": self.seconds,
            "parts": parts,
            "steps": [step.model_dump() for step in self.steps],
            **totals,
        }


class Command(Input):
    seq: int = Field(ge=1, le=2147483647, strict=True)


class Frame(Command):
    kind: Literal["frame"]
    width: int = Field(default=960, ge=32, le=8192, strict=True)
    height: int = Field(default=720, ge=32, le=8192, strict=True)
    points: Pose = Field(default_factory=list, max_length=33)

    @field_validator("points")
    @classmethod
    def sensible(cls, values):
        if any(p and (abs(p[0]) > 10 or abs(p[1]) > 10 or not 0 <= p[2] <= 1) for p in values):
            raise ValueError("Invalid landmark")
        return values


class Action(Command):
    kind: Literal["start", "pause", "resume", "reset", "end", "skip", "retry"]


class ScenarioChange(Command):
    kind: Literal["scenario"]
    scenario: Scenario


class Switch(Command):
    kind: Literal["switch"]
    step: Step


class SideChange(Command):
    kind: Literal["side"]
    side: Side


COMMAND = TypeAdapter(
    Annotated[Frame | Action | ScenarioChange | Switch | SideChange, Field(discriminator="kind")]
)
