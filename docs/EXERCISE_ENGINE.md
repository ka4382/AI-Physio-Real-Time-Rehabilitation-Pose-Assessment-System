# Exercise engine

The [catalog](../backend/app/engine/catalog.py) defines 26 entries. Each carries instructions, camera placement, difficulty, region, capability, likely mistakes and a limitation. The browser reads the catalog from the local service. The [evaluator](../backend/app/engine/evaluator.py) consumes measurements, never raw pixels.

These are engineering checks on a single projected pose. The legacy exercise service and unused handlers provided starting angles, approximate bands and prompts. The rebuild changed the observable where the old proxy could not represent the movement. The bands below are the software's configured thresholds, including remapped and newly combined rules. They have no clinical validation, do not prescribe a target range for any individual and should never override a person's own care plan. A rep marked for review can reflect camera placement or a detection error.

## Measurement contract

1. Use the original camera dimensions. Multiply normalized x by width and y by height before forming limb vectors. The 2D angle at B is `atan2(abs(cross(A−B, C−B)), dot(A−B, C−B))` in degrees. Subpixel segments, absent points and nonfinite coordinates are unresolved.
2. Require a selected anatomical side. Left indices are ear 7, shoulder 11, elbow 13, wrist 15, hip 23, knee 25, ankle 27, heel 29 and toe 31. Right indices are one greater. Required points must be inside the image with visibility at least 0.60. The preview may mirror the image and skeleton together. Inference coordinates never flip.
3. Reject a normalized displacement over 0.24 on a required point within 100 ms. Reacquire after a jump, a gap over 400 ms, a side or dimension change, or visibility loss. Smooth valid positions with `1 − exp(−dt / 0.038)`, then use the median of up to three measurement samples. See [latency tests](PERFORMANCE.md).
4. Setup needs 450 ms of continuous valid observations and a manual start. A three-second countdown precedes assessment. For camera positioning the app can detect missing, uncertain, offscreen and degenerate points. Timed holds also check the projected shoulder–hip orientation. The app cannot reliably identify every wrong camera angle, a movement in depth or who is in frame.

## Rule matrix

The required indices below use a left or left-first selection. The active side and paired limb indices change with selection. For a cycle the peak is the furthest observed value in the travel direction. For a timer the range applies continuously. Ratios use projected segment lengths. Guided entries only require observable geometry and do not score posture.

| ID | Exercise | Observable and nominal cycle | Accepted peak | Required IDs | Limit |
|---|---|---|---|---|---|
| `squat` | Squat | knee 160° → 90° → 160° | 70–100° | 11, 23, 25, 27 | Tracks the visible knee and hip. Foot pressure and knee rotation are unseen. |
| `wall_pushup` | Wall Push-Up | elbow 160° → 90° → 160° | 70–110° | 11, 13, 15 | Measures elbow bend only. Wall contact and load are unseen. |
| `bridge` | Glute Bridge | hip 140° → 160° → 140° | 140–180° | 11, 23, 25, 27 | Hip opening is a proxy for the lift. Floor contact and spinal position are unseen. |
| `plank` | Plank | shoulder–hip–ankle 150–180° | — | 11, 23, 27 | Uses the visible shoulder–hip–ankle line. Muscle activation cannot be inferred. |
| `bird_dog` | Bird Dog | shoulder 90° → 160° → 90° | 140–180° | 11, 12, 13, 23, 24, 26 | Checks projected opposite hip extension when reaching. Rotation and balance are unseen. |
| `dead_bug` | Dead Bug | knee 90° → 160° → 90° | 140–180° | 12, 14, 23, 24, 25, 27 | Checks knee extension and the opposite arm. Back contact cannot be confirmed. |
| `pelvic_tilts` | Pelvic Tilts | visibility timer | — | 11, 23, 25 | The camera cannot resolve small pelvic rotations or floor contact. |
| `superman` | Superman | smaller wrist and ankle lift / torso | — | 11, 15, 23, 27 | Tracks the smaller of wrist and ankle heights relative to the hip. It cannot measure spinal extension. |
| `wall_sit` | Wall Sit | knee 80–100° | — | 11, 23, 25, 27 | Knee angle is visible. Back support and contact with the wall are unseen. |
| `clamshells` | Clamshells | knee separation / thigh | — | 23, 25, 26 | Knee separation is a proxy. Hip rotation and foot contact cannot be confirmed. |
| `straight_leg_raise` | Straight Leg Raise | hip 160° → 90° → 160° | 60–100° | 11, 23, 25, 27 | Tracks hip flexion and knee extension. Depth toward the lens is unseen. |
| `calf_raises` | Calf Raises | heel height above toe / shin | — | 25, 27, 29, 31 | Tracks the heel relative to the toe. Pressure and balance are unseen. |
| `side_leg_lift` | Side Leg Lift | hip 160° → 100° → 160° | 80–120° | 11, 23, 25, 27 | Tracks projected opening and knee extension. Pelvic rotation is unseen. |
| `sit_to_stand` | Sit-to-Stand | knee 90° → 160° → 90° | 150–180° | 11, 23, 25, 27 | Knee extension is visible. The camera cannot confirm chair contact or use of the hands. |
| `bicep_curl` | Bicep Curl | elbow 150° → 45° → 150° | 0–45° | 11, 13, 15, 23 | Measures elbow bend and upper-arm movement. Load is unseen. |
| `arm_raise` | Arm Raise | shoulder 30° → 150° → 30° | 150–180° | 11, 13, 23 | Measures projected upper-arm elevation only. |
| `shoulder_rolls` | Shoulder Rolls | ear height above shoulder / torso | — | 7, 11, 23 | Tracks visible shoulder elevation relative to the ear. A full circle cannot be confirmed. |
| `shoulder_blade_squeeze` | Shoulder Blade Squeeze | visibility timer | — | 11, 12, 13, 14, 23 | Scapular movement is not directly tracked by this model. |
| `chin_tucks` | Chin Tucks | ear horizontal offset / torso | — | 7, 11, 23 | Ear movement relative to the shoulder is a proxy. Cervical alignment cannot be assessed. |
| `wall_slides` | Wall Slides | shoulder 90° → 160° → 90° | 150–180° | 11, 12, 13, 14, 23, 24 | Checks the projected elevation of both arms. Wall contact is unseen. |
| `pendulum_swings` | Pendulum Swings | wrist horizontal offset / upper arm | — | 11, 13, 15 | Counts wrist excursions on one axis. It cannot verify a circle or passive movement. |
| `ankle_circles` | Ankle Circles | toe height above ankle / shin | — | 25, 27, 31 | Counts visible toe excursions relative to the ankle. Direction and full circles are unseen. |
| `heel_slides` | Heel Slides | knee 160° → 90° → 160° | 70–100° | 23, 25, 27 | Tracks the bend and return of the knee. Heel contact is unseen. |
| `cat_cow` | Cat-Cow Stretch | visibility timer | — | 11, 23, 25 | The model has no landmarks along the spine to measure curvature. |
| `childs_pose` | Child’s Pose | knee 30–70° | — | 11, 23, 25, 27 | A folded knee and a horizontal trunk are proxies. Forehead contact is unseen. |
| `neck_stretch` | Neck Stretch | ear height difference / ear span | — | 7, 8 | Tracks the ear line in the frame. It cannot isolate neck movement from trunk tilt. |

## Counting rules

- **12 assessed cycles.** The progression is Position → Ready → Moving → Target → Returning → Complete. Normalize travel between the two nominal angles. Require 140 ms at start, at target and on return. Start tolerance is the smaller of 10° and 20% of the excursion. Terminal starting positions can extend past the nominal start. Bird Dog, Dead Bug, Sit-to-Stand and Wall Slides require a start within 10° on either side of 90°. A bridge starts below 140°. Target entry allows the smaller of 15° and 20% shortfall. Crossing the target zone counts a complete return even if the peak falls outside the accepted band. Such a rep is flagged. Reversing early does not count.
- **Whole-cycle review.** Persistent deviations are retained even when the final frame looks fine. A hip angle below 60° flags a squat or chair rise. A raised leg below 160° at the knee flags the two leg lifts. A knee of 160° or more flags a bridge. A shoulder angle above 40° flags a curl. These projected checks use 180 ms persistence. A bend below the lower peak bound can also trigger a live cue. The final peak check is independent of cue duration.
- **Paired limbs.** Bird Dog and Dead Bug alternate sides only on a completed return. In the accepted target zone, Bird Dog checks the opposite hip and Dead Bug the opposite shoulder against 140°. Wall Slides checks the other shoulder against 150°. These checks use the same 140 ms observation window as target credit.
- **Three assessed holds.** Plank and Child’s Pose require a predominantly horizontal shoulder–hip line. Wall Sit requires upright shoulders above the hip. After 140 ms of stable in-band observation, elapsed monotonic time advances the interval. A lost or out-of-band pose breaks the interval. The set preserves its best interval. The session total is the sum of set bests. A hold does not become a repetition.
- **Eight calibrated motion counts.** During setup, stand or sit as instructed in the catalog. Show a still baseline for one second and one excursion during the next four. The median baseline and 90th percentile excursion by distance establish the personal signal. At least four baseline and six movement samples are required. Reject a range smaller than 0.07 signal units or eight times the baseline median absolute deviation. A cycle requires being within 18% of baseline, reaching 82% of the excursion and returning within 18%. Direction and complete circular paths cannot be inferred from a scalar signal. Each completed cycle has a null form result.
- **Three guided timers.** Pelvic Tilts, Shoulder Blade Squeeze and Cat-Cow use time with visible landmarks. The app cannot determine subtle pelvic rotation, scapular retraction or spinal articulation. There is no form verdict.

Elapsed active time excludes setup, learning, rest, pause and missing tracking. Pause and tracking loss discard an unfinished repetition but keep completed results. Switching opens a new log. Confirmed reset clears only the current set. [Replay tests](../backend/tests/test_engine.py) and [controller tests](../backend/tests/test_sessions.py) cover both sides, noise, faults, incomplete movement, loss and recovery. They test software behavior on constructed observations. They cannot measure the accuracy of the model on people.
