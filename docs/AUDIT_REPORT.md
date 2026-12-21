# Engineering audit

## Baseline and method

The baseline is Git revision `86acbcf` on main. The working directory also contained a four-line addition to requirements.txt, two Python environments, personal academic documents, image assets, evaluation output and helper scripts. No applicable AGENTS.md, frontend build, static/ tree, automated tests, lockfile or CI definitions were present. The review covered all 30 tracked files, template scripts and styles, local Python helpers and database schema. No actionable TODO/FIXME markers were found in the application. Several placeholders were behavior rather than comments.

Run `venv\Scripts\python.exe -B scripts\legacy_baseline.py` in the original Python 3.11 environment with full Git history. It uses a temporary archive, empty SQLite database, synthetic frames and a stub for speech. It never opens the webcam. The installed baseline had MediaPipe 0.10.9, both opencv-python 4.9 and opencv-contrib-python 4.11, with cv2 reporting 4.11.0. pip check passed despite those packages sharing the cv2 namespace. The original venv worked. The separate .venv lacked pyvenv.cfg.

The baseline app imported, the catalog returned 200 and omitting the birth date via the actual signup form payload produced 500. A deterministic knee trace of seven 170°, twelve 88° and eight 170° samples with hip angle 100° produced one correct squat in the tracker. On the completion frame the stream said to squat deeper and logged false. The stub observed four identical requests followed by one positive request. These are scheduling calls, not evidence of sound. The initial no-person frame passed true to the green border. One hundred identical 175° samples produced a calf rep. Static wall sit and plank returned no hold field. See PERFORMANCE.md for timing.

A read-only integrity check returned ok. Foreign key checks failed for pre-existing child records. Keep the source unchanged, retain orphan rows without assigning them to a person and compare every original row on a migrated copy. Personal data, identifying values, raw frames and private evaluation logs are excluded from this report.

## Issue register

P0 covers data, privacy, startup and assessment integrity. P1 impairs a core workflow. P2 affects usability or maintainability. P3 is documentation or cleanup. Each row gives the original location, observed reproduction or inspection evidence, cause and remedy. Verification references are grouped below.

| ID | Priority | Original file and function | Evidence and root cause | Remedy | Check |
|---|---|---|---|---|---|
| A01 | P0 | app.py api_signup, templates/login.html handleSignup | Blank optional date serializes as null, .strip() fails. Malformed types also escape validation. | Typed optional fields and safe JSON errors | API |
| A02 | P0 | app.py _stream_loop, services/exercise_service.py get_joint_status, update, posture_changed, feedback_map | Squat replay above. Pre-transition status overwrites the validated result, then mutates the tracker. | One immutable decision for all consumers | Engine, Flow |
| A03 | P0 | app.py _stream_loop, services/pose_service.py draw_and_encode, templates/index.html frame | No pose defaults true, paused frame retains prior form, old cue stays in DOM. | Explicit neutral states and expiry | Engine, Flow |
| A04 | P0 | services/angle_service.py calculate_angle, get_joint_angles | Zero vector returns 0°, visibility only affects drawing, missing values swallowed. 3D docstring ignores z. | Validate required finite in-frame points, visibility and segment length before pixel-space 2D angles | Engine |
| A05 | P0 | services/exercise_service.py ExerciseTracker.update | Starts up without seeing start, switches limbs by distance to down threshold, final peak dominates history. Hold/motion share rep logic, overlapping bands count a still calf. | Stable start, fixed side, separated phases, accumulated faults and elapsed-time holds | Engine |
| A06 | P0 | app.py start_session_route, end_session_route, _stream_loop, on_disconnect | Process globals, stop/sleep race, failed camera open and startup lack finally, infinite read retry, disconnect only logs. | Browser-owned stream, cancellable worker, single connection per run, interrupt cleanup | Flow, API |
| A07 | P0 | app.py socketio, get_history, api_stats, pause/reset/set/end, database/db.py get_session_history, get_stats | Broadcast frames, wildcard origins and missing owner checks. Absent user selects all rows. | Same origin, scoped tokens, owner-bound reads and mutations | API |
| A08 | P0 | database/db.py log_rep, save_session, database/schema.sql, app.py set_exercise, reset_session | Child writes before parent, no FK enforcement, replace changes start, reset/switch abandons existing events. | Versioned copy migration, atomic parent and event checkpoints, distinct segments and idempotent completion | DB, Flow |
| A09 | P0 | config.py Config, app.py main | Fixed fallback signing key, wildcard binding, development server, unbounded request sizes, exception text in responses. | Local-only defaults, opaque sessions, bounded input, redacted errors | API |
| A10 | P1 | services/feedback_service.py module, speak, give_feedback | Init side effect, one detached thread per correction, racing timestamp, hardcoded cooldown, no cancellation, server speaker. | Browser-local voice selection, single scheduler with cancellation, priority and fallback | Audio |
| A11 | P1 | app.py _stream_loop, templates/index.html camera-feed | Resize distorts non-4:3 inputs, flip before inference, object-fit cover crops limbs. Every second frame discarded, JPEG and base64 sent. | Native-aspect worker, shared mirrored transform, landmark-only bounded socket | Flow, Perf |
| A12 | P1 | templates/index.html startTimer, selectExercise, resetSession, frame | Wall timer includes pauses, counters reset before confirming server changes, old labels and hardcoded 10 goal. | Server active time and per-set targets, acknowledged control state | Flow |
| A13 | P1 | templates/dashboard.html loadDashboard, templates/index.html renderExercises | Dynamic strings assigned to innerHTML, BMI-based advice has no assessment basis, recommendations all link to root. | Escaped React text and explicit user-chosen workouts | UI |
| A14 | P1 | templates/*.html head, templates/login.html googleLogin | CDN socket script blocks offline startup. Fonts external, OAuth button always fails. | Bundled fonts and code, downloaded and verified local inference assets, real local accounts | Flow |
| A15 | P1 | templates/index.html .main-layout, templates/login.html labels, dashboard history | Fixed 300px rails, hidden overflow, clickable divs, tiny text, unassociated labels, absent focus and motion controls. | Responsive layout, native controls, contrast and keyboard testing | UI |
| A16 | P1 | services/exercise_service.py EXERCISES | 23 entries vs 24 claimed, unrelated joints drive movements. See per-entry review. | Explicit observable capabilities, conservative limits, deterministic replays | Engine |
| A17 | P1 | README.md, requirements.txt, docs/TECHNICAL_DOCS.md | Unbounded Python recommendation, no separate live runtime lock, static folder missing, references to steps and unsupported models. | Isolated pinned installs and clean builds | Setup |
| A18 | P2 | exercises/__init__.py, base_exercise.py, dynamic.py, squat.py, bicep.py, arm_raise.py, neck.py | Unused alternate handler family silently substitutes squat, never updates correct counter, tilt is a stub. | One registry with strict IDs and explicit limits | Engine |
| A19 | P2 | models/pose_model.py PoseModelConfig, utils/helpers.py, database/__init__.py, services/__init__.py, models/__init__.py, utils/__init__.py | Unused settings and format helper, package markers, redundant config. | One active settings module and runtime boundary | Setup |
| A20 | P2 | services/pose_service.py draw_and_encode, dashboard stats | FPS excludes capture, encoding, skips and wire time. Unweighted score includes empty sessions. | Time individual stages, weighted assessed outcomes, missing scores shown explicitly | Perf, UI |
| A21 | P2 | templates/index.html socket callbacks and app.py on_disconnect | No recovery, missing sync status, stale counters after refresh. | Checkpoint only durable milestones, re-enter via calibration, no implicit motion credit | Flow |
| A22 | P3 | docs/ai_physio_ieee_technical_evaluation.md, docs/TECHNICAL_DOCS.md | Estimates presented as metrics, visibility and 3D claims conflict with code, documented 95° differs from 90 + 15. | Mark historical, replace current references with measured results and limits | Docs |
| A23 | P3 | .gitignore, LICENSE, local coursework | DB sidecars, reports and personal docs not covered. License is MIT. | Retain license, ignore private/local files, inspect commit contents | Docs |

## Exercise-by-exercise baseline

All registry entries have steps, descriptions and tips. All use the same attempted aggregate and child logging path with A08. None has independently verified clinical validity. The sixteen README table labels are marked below. “Listed” includes plurals and aliases. A logged row alone does not establish correct detection or guidance.

| ID | Listed | Original evaluation and feedback gap |
|---|---|---|
| bridge | Yes | Knee flexion cannot measure rising hips. |
| plank | Yes | Elbow extension alone cannot establish trunk alignment. No timer. |
| bird_dog | Yes | Shoulder alone misses opposite leg and alternation. |
| dead_bug | No | Knee alone misses contralateral arm. |
| pelvic_tilts | No | Knee does not identify subtle pelvic rotation or floor contact. |
| superman | Yes | Shoulder opening alone misses simultaneous lift off floor. |
| squat | Yes | Completion correction contradicted counts. Hip faults lost. |
| wall_sit | Yes | No timer or wall-contact evidence. |
| clamshells | Yes | Knee angle alone does not capture knee separation. |
| straight_leg_raise | Yes, Leg Raises | Bending knee rewarded instead of lifting straight leg. |
| calf_raises | No | Still knee falsely counted, no heel tracking. |
| side_leg_lift | No | Knee used instead of hip, misses side. |
| sit_to_stand | No | Standing start and bottom peak conflict with seated start. |
| wall_pushup | Yes | Returning elbow triggers bend cue, wall contact unavailable. |
| shoulder_rolls | Yes | Shoulder hinge cannot establish circular rotation. |
| shoulder_blade_squeeze | No | Shoulder angle cannot isolate scapulae. |
| chin_tucks | Yes | Uses upper arm angle, not chin translation. |
| wall_slides | Yes | Minimum peak judged against overhead range. |
| pendulum_swings | No | A single angle cannot verify a circle. |
| ankle_circles | Yes | Knee angle cannot verify ankle rotation. |
| heel_slides | Yes | Can observe knee bend but cannot confirm floor contact. |
| cat_cow | Yes | Shoulder angle cannot establish spinal articulation. |
| childs_pose | Yes | Knee-only proxy, no timing or upper-body check. |

Separate arm_raise, bicep_curl and neck_stretch handlers were never exposed through the catalog. The academic helper run_evaluation.py imports the historical Python services, computes positive-frame frequency and can overwrite local result CSVs. run_all_conditions.py is a template. generate_academic_report.py simulates a separate classifier and includes fixed comparison numbers. generate_advanced_plots.py labels a positive fraction as accuracy. fill_handbook.py and fill_validation_form.py write coursework on import. These untracked scripts and their images, documents, plots, comparison notes and interview drafts are outside the new runtime and remain untouched. No academic estimates are used as release results.

## Implementation and verification register

The register applies to the active [studio runtime](ARCHITECTURE.md). Historical modules and coursework remain available for comparison and do not serve the application. The [test guide](TESTING.md) identifies reproducible commands and the boundaries of each suite.

| Issue | Implementation status | Verification result |
|---|---|---|
| A01 | Fixed. Typed optional date and bounded profile fields. | API accepts null, rejects malformed input with 422. Browser signup without a date persisted guest favorites. |
| A02 | Fixed. One completion supplies the event, counter, persisted result and summary. | Whole-cycle tests and the three-rep browser simulation agree on two in range and one recorded torso deviation. |
| A03 | Fixed. Tracking loss invalidates assessment and clears stale drawing and speech. | Blank input into the real local model produced a neutral cue and no overlay. Restoring pixels recovered tracking. |
| A04 | Fixed. Native image geometry, confidence and degenerate segment checks. | Angle, mirror, non-square frame, missing point and low-confidence tests pass. Coordinates remain a 2D projection. |
| A05 | Replaced the shared threshold logic with typed strategies. | Both-side, noise, stationary, partial, hold and interruption replays pass. Eight regressions cover intermediate starts, opposite limbs and calibrated return. |
| A06 | Fixed in the active runtime. Browser owns video and worker. The server leases each stream. | Late permission, worker failure, double-start, second tab, exit, disconnect and retry tests pass. Windows tab teardown retested without the previous socket traceback. |
| A07 | Fixed. Opaque profile cookies, matching origin and owner-bound queries. | Cross-profile reads, mutations and stream access were denied in isolated tests. Separate camera and demo histories verified. |
| A08 | Fixed for new records. Transactional version checks, set boundaries and copy migration. | Repeated create, stale save, reset and switch checks pass. Copy, snapshot and restart match original rows. Existing orphans stay unassigned. |
| A09 | Fixed for local operation. Loopback defaults, restricted host and body limits, safe errors. | Invalid origin, host, stale profile, oversized request and injected store failure tests pass. Errors exclude the sample email and run ID. |
| A10 | Replaced server speech threads with one cancellable local scheduler. | 18 timer tests and mocked browser playback pass. Output hardware and installed voices require a listening check. |
| A11 | Replaced the server image loop with browser inference. | Real controlled pixels produce 33 points. Mirroring, side selection, blank frames and cleanup pass. Timing runs observed at most one pending frame. |
| A12 | Fixed. Controller owns time, target, progress and confirmed changes. | Session replays, pause, reset, switch, rest, countdown and resume checks pass. |
| A13 | Replaced string interpolation into HTML and automatic exercise suggestions. | Source review found typed React text and explicit plan selection. Component and browser navigation checks pass. |
| A14 | Replaced network scripts, fonts and the incomplete external login flow. | Local account flow and demo complete with loopback traffic. Camera test reported no external HTTP requests. Initial installation requires network access. |
| A15 | Rebuilt layouts, labeled inputs, keyboard and motion controls. | Two themes, seven sizes and 48 selected axe scans pass. A focus-mode class collision reproduced during final review is fixed and tested. Device and assistive technology checks remain. |
| A16 | Reconciled 23 catalog entries and three older handlers into 26 explicit entries. | All 26 complete deterministic sessions. [Exercise matrix](EXERCISE_ENGINE.md) distinguishes scored reps, timed holds, unscored motion and guided timers. |
| A17 | Added separate dependency locks, setup and start scripts, local assets and build verification. | Fresh Windows checkout installed and built. Linux workflow and container startup checks also ran on GitHub. |
| A18 | Retired alternate handlers from active imports. | Invalid exercise requests return 422. Browser offers a recovery link for a missing ID. |
| A19 | Isolated current settings and startup path. | Both native launchers use app.py. Production Docker copies the active runtime and baseline schema. No legacy model import in the active service. |
| A20 | Instrumented the pipeline and weighted the score by assessed reps. | [Performance](PERFORMANCE.md) reports timing under two loads. Analytics tests cover unassessed, empty and mixed sessions. |
| A21 | Added periodic and milestone checkpoints, interrupted-session history and explicit reconnect. | Forced socket close, resume and reload retained a single session with the correct previous count. Interrupted motion must restart. |
| A22 | Replaced current technical claims and marked historical documents. | Compared measurements, catalog and commands to the running build. Earlier estimates are excluded from the current release. |
| A23 | Preserved the license and excluded local evidence and data from published files. | Reviewed the tracked paths, ignored samples and the pre-existing requirements edit. Only selected generated-input screenshots are part of the release. |

### Findings during implementation

- A clean container build initially lacked the schema required by Alembic. Including the schema in the final image restored startup and health checks.
- Testing just beyond the nominal angles exposed right-angle starts accepting deep bends, paired-limb checks missing part of the target window and calibrated movement finishing too far from baseline. The evaluator and regression sequences now cover these cases.
- A browser assertion sometimes matched both the setup panel and live cue. A targeted visibility test exposed the same CSS collision in focus mode. The setup panel now has a separate class and the test checks both the required joint list and live message.
- On Windows, a browser connection reset could trigger a Python 3.11 Proactor shutdown traceback after a successful request. The native launcher now uses the socket selector loop on Windows. All 11 Playwright workflows passed again without the traceback.

Hardware and clinical validation remain outside the automated evidence. See [release report](FINAL_RELEASE_REPORT.md).
