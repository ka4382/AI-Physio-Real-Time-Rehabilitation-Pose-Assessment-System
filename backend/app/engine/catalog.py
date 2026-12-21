"""Single product catalog. See docs/EXERCISE_ENGINE.md for rule provenance."""

from dataclasses import asdict, dataclass
from typing import Literal

Kind = Literal["rep", "hold", "motion", "guided"]
Side = Literal["left", "right"]
CORE, LOWER, UPPER, MOBILITY = "Core & back", "Lower body", "Upper body", "Mobility"
SIDE = "Place the camera side-on at hip height. Keep the near side in view."
FLOOR = "Set the camera low, side-on to the mat. Include your full body."
FRONT = "Face a level camera. Keep both sides visible through the movement."
DIAGONAL = "Use a three-quarter side view so both arms and legs stay visible."


@dataclass(frozen=True)
class Rule:
    metric: str
    start: float = 0
    target: float = 0
    band: tuple[float, float] | None = None
    secondary: str | None = None
    alternate: bool = False


@dataclass(frozen=True)
class Exercise:
    id: str
    name: str
    category: str
    difficulty: str
    region: str
    focus: str
    kind: Kind
    rule: Rule
    camera: str
    steps: tuple[str, str, str]
    tip: str
    limit: str

    @property
    def timed(self) -> bool:
        return self.kind in ("hold", "guided")

    def public(self):
        from .geometry import required

        return {
            **asdict(self),
            "landmarks": sorted(required(self, "left")),
            "assessment": description(self),
            "timed": self.timed,
        }


def description(ex: Exercise) -> str:
    r = ex.rule
    if ex.kind == "guided":
        return "Guided time while landmarks are visible. No form score."
    if ex.kind == "motion":
        return "Counts returns across a range you demonstrate. No form score."
    if ex.kind == "hold":
        return f"Times a continuous {r.metric} angle of {r.band[0]:g}–{r.band[1]:g}° in view."
    extra = " Alternate sides." if r.alternate else ""
    return f"Tracks a {r.metric} cycle from {r.start:g}° toward {r.target:g}° and back.{extra}"


BASIC, INTERMEDIATE = "Basic", "Intermediate"
CATALOG = {
    ex.id: ex
    for ex in (
        Exercise(
            "squat",
            "Squat",
            LOWER,
            BASIC,
            "Knees",
            "Quadriceps and glutes",
            "rep",
            Rule("knee", 160, 90, (70, 100), "hip_fold"),
            SIDE,
            (
                "Stand with your feet about shoulder-width apart.",
                "Move your hips back as your knees bend.",
                "Return to standing under control.",
            ),
            "Avoid folding your trunk onto your thighs.",
            "Tracks the visible knee and hip. Foot pressure and knee rotation are unseen.",
        ),
        Exercise(
            "wall_pushup",
            "Wall Push-Up",
            UPPER,
            BASIC,
            "Elbows",
            "Chest and triceps",
            "rep",
            Rule("elbow", 160, 90, (70, 110)),
            SIDE,
            (
                "Stand facing a wall with hands against it.",
                "Bend your elbows and lean toward the wall.",
                "Press back to the starting position.",
            ),
            "Avoid leading with your head.",
            "Measures elbow bend only. Wall contact and load are unseen.",
        ),
        Exercise(
            "bridge",
            "Glute Bridge",
            CORE,
            BASIC,
            "Hips",
            "Glutes and trunk",
            "rep",
            Rule("hip", 140, 160, (140, 180), "bent_knee"),
            FLOOR,
            (
                "Lie on your back with knees bent and feet planted.",
                "Lift your hips away from the mat.",
                "Lower your hips slowly.",
            ),
            "Avoid arching your back to add height.",
            "Hip opening is a proxy for the lift. Floor contact and spinal position are unseen.",
        ),
        Exercise(
            "plank",
            "Plank",
            CORE,
            INTERMEDIATE,
            "Trunk",
            "Trunk and shoulders",
            "hold",
            Rule("hip", band=(150, 180)),
            FLOOR,
            (
                "Choose a supported plank position on your mat.",
                "Line up your shoulders, hips and ankles.",
                "Hold while breathing normally, then lower.",
            ),
            "Watch for hips rising or dropping.",
            "Uses the visible shoulder–hip–ankle line. Muscle activation cannot be inferred.",
        ),
        Exercise(
            "bird_dog",
            "Bird Dog",
            CORE,
            INTERMEDIATE,
            "Trunk",
            "Shoulders, trunk and glutes",
            "rep",
            Rule("shoulder", 90, 160, (140, 180), "opposite_hip", True),
            DIAGONAL,
            (
                "Start on hands and knees.",
                "Reach one arm and the opposite leg out together.",
                "Return both and repeat on the other side.",
            ),
            "Avoid extending only one limb.",
            "Checks projected opposite hip extension when reaching. Rotation and balance are unseen.",
        ),
        Exercise(
            "dead_bug",
            "Dead Bug",
            CORE,
            INTERMEDIATE,
            "Trunk",
            "Abdominals and hips",
            "rep",
            Rule("knee", 90, 160, (140, 180), "opposite_shoulder", True),
            DIAGONAL,
            (
                "Lie on your back with arms up and knees bent.",
                "Extend one leg and the opposite arm.",
                "Bring both back and switch sides.",
            ),
            "Move opposite limbs together.",
            "Checks knee extension and the opposite arm. Back contact cannot be confirmed.",
        ),
        Exercise(
            "pelvic_tilts",
            "Pelvic Tilts",
            CORE,
            BASIC,
            "Hips",
            "Pelvic control",
            "guided",
            Rule("hip"),
            FLOOR,
            (
                "Lie on your back with knees bent.",
                "Gently tilt your pelvis toward the mat.",
                "Release and repeat at your own pace.",
            ),
            "Avoid turning the tilt into a full bridge.",
            "The camera cannot resolve small pelvic rotations or floor contact.",
        ),
        Exercise(
            "superman",
            "Superman",
            CORE,
            INTERMEDIATE,
            "Back",
            "Back and hips",
            "motion",
            Rule("lift"),
            FLOOR,
            (
                "Lie face down with arms extended.",
                "Lift your arms and legs within your range.",
                "Lower both to the mat.",
            ),
            "Avoid lifting only the arms.",
            "Tracks the smaller of wrist and ankle heights relative to the hip. It cannot measure spinal extension.",
        ),
        Exercise(
            "wall_sit",
            "Wall Sit",
            LOWER,
            INTERMEDIATE,
            "Knees",
            "Quadriceps",
            "hold",
            Rule("knee", band=(80, 100)),
            SIDE,
            (
                "Stand with your back supported by a wall.",
                "Slide down to your chosen sitting position.",
                "Hold steady, then return to standing.",
            ),
            "Watch for your hips drifting up or down.",
            "Knee angle is visible. Back support and contact with the wall are unseen.",
        ),
        Exercise(
            "clamshells",
            "Clamshells",
            LOWER,
            BASIC,
            "Hips",
            "Hip abductors",
            "motion",
            Rule("spread"),
            "Face the camera while lying on your side. Keep both knees in view.",
            (
                "Lie on your side with knees bent, feet together.",
                "Open the upper knee without moving your feet.",
                "Close slowly to the starting position.",
            ),
            "Avoid rolling the trunk backward.",
            "Knee separation is a proxy. Hip rotation and foot contact cannot be confirmed.",
        ),
        Exercise(
            "straight_leg_raise",
            "Straight Leg Raise",
            LOWER,
            BASIC,
            "Hips",
            "Hip flexors and quadriceps",
            "rep",
            Rule("hip", 160, 90, (60, 100), "straight_knee"),
            FLOOR,
            (
                "Lie on your back with the near leg extended.",
                "Raise that leg with a straight knee.",
                "Lower the leg slowly.",
            ),
            "Avoid bending the raised knee.",
            "Tracks hip flexion and knee extension. Depth toward the lens is unseen.",
        ),
        Exercise(
            "calf_raises",
            "Calf Raises",
            LOWER,
            BASIC,
            "Ankles",
            "Calves",
            "motion",
            Rule("heel"),
            "Use a side view. Keep the whole near foot and knee in frame.",
            (
                "Stand with both heels down near a stable support.",
                "Rise onto your toes.",
                "Lower your heels under control.",
            ),
            "Avoid rocking forward.",
            "Tracks the heel relative to the toe. Pressure and balance are unseen.",
        ),
        Exercise(
            "side_leg_lift",
            "Side Leg Lift",
            LOWER,
            INTERMEDIATE,
            "Hips",
            "Hip abductors",
            "rep",
            Rule("hip", 160, 100, (80, 120), "straight_knee"),
            "Face the camera while lying on your side. Select the top leg.",
            (
                "Lie on your side with legs aligned.",
                "Lift the top leg while keeping it extended.",
                "Lower it back beside the other leg.",
            ),
            "Avoid bending the moving knee.",
            "Tracks projected opening and knee extension. Pelvic rotation is unseen.",
        ),
        Exercise(
            "sit_to_stand",
            "Sit-to-Stand",
            LOWER,
            BASIC,
            "Knees",
            "Legs and glutes",
            "rep",
            Rule("knee", 90, 160, (150, 180), "hip_fold"),
            SIDE,
            (
                "Sit on a stable chair with feet planted.",
                "Stand up in a controlled motion.",
                "Return to the seated position.",
            ),
            "Avoid collapsing forward as you stand.",
            "Knee extension is visible. The camera cannot confirm chair contact or use of the hands.",
        ),
        Exercise(
            "bicep_curl",
            "Bicep Curl",
            UPPER,
            BASIC,
            "Elbows",
            "Biceps",
            "rep",
            Rule("elbow", 150, 45, (0, 45), "upper_arm"),
            SIDE,
            (
                "Stand with your arm down at your side.",
                "Bend your elbow to bring your hand up.",
                "Extend your arm back down.",
            ),
            "Avoid swinging your upper arm forward.",
            "Measures elbow bend and upper-arm movement. Load is unseen.",
        ),
        Exercise(
            "arm_raise",
            "Arm Raise",
            UPPER,
            BASIC,
            "Shoulders",
            "Deltoids",
            "rep",
            Rule("shoulder", 30, 150, (150, 180)),
            FRONT,
            (
                "Stand with your arms by your sides.",
                "Lift the selected arm out to the side.",
                "Bring the arm back down.",
            ),
            "Avoid leaning to one side.",
            "Measures projected upper-arm elevation only.",
        ),
        Exercise(
            "shoulder_rolls",
            "Shoulder Rolls",
            UPPER,
            BASIC,
            "Shoulders",
            "Shoulder mobility",
            "motion",
            Rule("shrug"),
            SIDE,
            (
                "Sit or stand with shoulders relaxed.",
                "Roll your shoulders up and around.",
                "Return to neutral and repeat.",
            ),
            "Avoid turning your head during the roll.",
            "Tracks visible shoulder elevation relative to the ear. A full circle cannot be confirmed.",
        ),
        Exercise(
            "shoulder_blade_squeeze",
            "Shoulder Blade Squeeze",
            UPPER,
            BASIC,
            "Back",
            "Upper back",
            "guided",
            Rule("shoulder"),
            "Face the camera with both shoulders and elbows in frame.",
            (
                "Sit or stand tall.",
                "Draw your shoulder blades toward one another.",
                "Release and repeat at your pace.",
            ),
            "Avoid lifting your shoulders toward your ears.",
            "Scapular movement is not directly tracked by this model.",
        ),
        Exercise(
            "chin_tucks",
            "Chin Tucks",
            UPPER,
            BASIC,
            "Neck",
            "Neck mobility",
            "motion",
            Rule("tuck"),
            "Use a side view with your ear, shoulder and hip visible.",
            (
                "Sit upright looking forward.",
                "Draw your chin straight back.",
                "Pause and release to neutral.",
            ),
            "Avoid looking down instead of moving back.",
            "Ear movement relative to the shoulder is a proxy. Cervical alignment cannot be assessed.",
        ),
        Exercise(
            "wall_slides",
            "Wall Slides",
            UPPER,
            INTERMEDIATE,
            "Shoulders",
            "Shoulders and upper back",
            "rep",
            Rule("shoulder", 90, 160, (150, 180), "both_arms"),
            FRONT,
            (
                "Stand against a wall with elbows out to the sides.",
                "Slide both arms upward together.",
                "Lower your elbows to the starting height.",
            ),
            "Avoid moving one arm ahead of the other.",
            "Checks the projected elevation of both arms. Wall contact is unseen.",
        ),
        Exercise(
            "pendulum_swings",
            "Pendulum Swings",
            UPPER,
            BASIC,
            "Shoulders",
            "Shoulder mobility",
            "motion",
            Rule("swing"),
            "Face the camera. Keep the hanging hand and shoulder visible.",
            (
                "Lean forward with one arm hanging freely.",
                "Swing the arm in a small arc.",
                "Return through the starting position.",
            ),
            "Avoid moving the shoulder with the hand.",
            "Counts wrist excursions on one axis. It cannot verify a circle or passive movement.",
        ),
        Exercise(
            "ankle_circles",
            "Ankle Circles",
            MOBILITY,
            BASIC,
            "Ankles",
            "Ankle mobility",
            "motion",
            Rule("toe"),
            "Sit side-on with your knee, ankle and whole foot in frame.",
            (
                "Sit with the moving foot clear of the floor.",
                "Rotate the ankle in a controlled circle.",
                "Return to neutral and repeat.",
            ),
            "Avoid swinging the entire leg.",
            "Counts visible toe excursions relative to the ankle. Direction and full circles are unseen.",
        ),
        Exercise(
            "heel_slides",
            "Heel Slides",
            MOBILITY,
            BASIC,
            "Knees",
            "Knee mobility",
            "rep",
            Rule("knee", 160, 90, (70, 100)),
            FLOOR,
            (
                "Lie on your back with the near leg straight.",
                "Slide the heel toward your hips.",
                "Extend the leg along the mat.",
            ),
            "Avoid lifting the heel off the floor.",
            "Tracks the bend and return of the knee. Heel contact is unseen.",
        ),
        Exercise(
            "cat_cow",
            "Cat-Cow Stretch",
            MOBILITY,
            BASIC,
            "Back",
            "Spinal mobility",
            "guided",
            Rule("hip"),
            FLOOR,
            (
                "Start on hands and knees.",
                "Round your back gently.",
                "Reverse the curve and repeat at your pace.",
            ),
            "Avoid forcing the end positions.",
            "The model has no landmarks along the spine to measure curvature.",
        ),
        Exercise(
            "childs_pose",
            "Child’s Pose",
            MOBILITY,
            BASIC,
            "Knees",
            "Hips and back",
            "hold",
            Rule("knee", band=(30, 70)),
            FLOOR,
            (
                "Kneel on a mat.",
                "Sit back toward your heels and reach forward.",
                "Rest in the position, then come up slowly.",
            ),
            "Avoid forcing your hips back.",
            "A folded knee and a horizontal trunk are proxies. Forehead contact is unseen.",
        ),
        Exercise(
            "neck_stretch",
            "Neck Stretch",
            MOBILITY,
            BASIC,
            "Neck",
            "Neck mobility",
            "motion",
            Rule("tilt"),
            FRONT,
            (
                "Sit tall, facing the camera.",
                "Tilt your head gently to one side.",
                "Return to the middle.",
            ),
            "Avoid lifting one shoulder.",
            "Tracks the ear line in the frame. It cannot isolate neck movement from trunk tilt.",
        ),
    )
}
