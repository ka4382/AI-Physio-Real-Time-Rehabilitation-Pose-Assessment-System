# AI-Physio release verification

**2.0.0 release candidate · 21 December 2026 · local desktop use**

Review scope is the change from `86acbcf` on `codex/assessment-studio`. No public deployment, main-branch merge, clinical study or physical-device sign-off is included.

## 1. Original issues

The [audit](AUDIT_REPORT.md) lists 23 findings, A01–A23. The old app could reject a valid signup, show success with no pose, disagree with the recorded squat result, count a stationary calf raise, omit time for a hold, mix session ownership and lose or orphan work on interruption. The README, camera pipeline and exercise registry disagreed about supported behavior.

## 2. Root causes

The frame loop mixed presentation, motion state, speech and logging. It recomputed form at completion and could overwrite the tracker's verdict. A missing observation could follow the same rendering path as a successful one. Shared camera state, global broadcasts and child writes before the session record made isolation and recovery fragile. Several exercises reused an angle that could not establish the intended motion.

## 3. Changes implemented

The browser owns video, a local MediaPipe worker, an SVG overlay and a cancelable speech scheduler. One local Python service validates inputs, filters landmarks, evaluates movement and records completed milestones. Versioned SQLite writes protect against stale updates. A single event drives the visible cue and recorded outcome. The client bundles fonts, scripts and vision assets at installation.

## 4. Architecture decisions

- [Browser inference](ARCHITECTURE.md) keeps raw images off the WebSocket. Both demo and live landmarks enter the same measurement and evaluation path.
- [Exercise rules](EXERCISE_ENGINE.md) distinguish what the current view can measure. Explicit timers and calibrated movement counts avoid unsupported form verdicts.
- [Local speech](FEEDBACK_ENGINE.md) uses voices reported as local by the browser. The interface stays usable without audio.
- [SQLite copy migration](DEPLOYMENT.md) preserves the historical file. The service operates as one loopback worker with profile-scoped data and a per-run socket lease.

## 5. Features completed

The studio includes a 26-entry exercise library, favorites, routine builder, guided setup, side selection, live coaching and inspection, pause, resume, rest, reset, switching and recovery. It also includes local accounts, an independent simulation history, calendar, comparisons, per-rep reports, PDF/CSV/JSON export, privacy controls, light/dark themes and responsive layouts.

## 6. Fixes verified during release review

The [issue register](AUDIT_REPORT.md) maps each finding to its verification. Further review reproduced intermediate starting-angle errors, incomplete paired-limb checks, an overly broad calibrated return, a missing container schema, a focus-mode cue hidden by a shared CSS class and a Windows connection-close traceback. The corrected paths were retested. Empty setup records remain in history and no longer contribute an active day or exercise best. Guided movements expose all three preview stages and a static hold shows its single illustration.

## 7. Tests executed

Used pytest, Ruff, pip check, strict TypeScript, ESLint, Vitest, React Testing Library, Playwright, axe, PDF extraction and visual inspection. A new GitHub clone at `8291bb0` installed using the Windows setup script with browser tests. Its native launcher initialized an isolated database and served a healthy model and frontend. The browser completed the three-rep demo with non-loopback traffic blocked. That checkout was then fast-forwarded for the focus-mode regression. Later checks used the rebuilt working tree. [Reproduction commands](TESTING.md) and [CI workflow](../.github/workflows/ci.yml) are included.

## 8. Exact results

| Check | Observed result |
|---|---|
| Python | 321 tests passed. Ruff lint and format checks passed for 25 files. pip check found no broken requirements. |
| Frontend | 46 tests passed across four files. Type checking, lint and production build passed. |
| Browser | 13 end-to-end tests passed. Covered real model execution on controlled pixels, speech requests with a stub, intentional faults, interruption, reconnect, saved activity, exports and an unavailable page bundle. |
| Visual | One layout suite passed. 168 viewport images across 12 screens, seven sizes and two themes. Zero reported problems or browser exceptions. No axe violations in the 48 views scanned under the selected tags. |
| Data | Read-only rehearsal matched all original rows before and after migration, backup and restart. Original file hash unchanged. All 37 existing foreign-key findings were preserved and no new findings were introduced. |
| Native install | Clean Windows GitHub checkout, isolated Python and npm dependencies, verified model, Vite production output, API health, 26 catalog entries and offline demo passed. |
| Linux and Docker | Linux native verification passed on GitHub Actions at `356b967`. The container health check passed at `dc6235f` after including the schema. [Current branch checks](https://github.com/ka4382/AI-Physio-Real-Time-Rehabilitation-Pose-Assessment-System/actions/workflows/ci.yml?query=branch%3Acodex%2Fassessment-studio) provide commit-specific status. |

A representative demo finished with three reps, two in range and one saved torso correction. The 67% displayed for that set describes only those simulated outcomes. The missing-pose case cleared the overlay and the stationary camera fixture earned zero reps. The tests confirmed track release.

The final browser review opened all 26 exercise detail pages. The 23 moving illustrations exposed 69 selectable stages, each with distinct SVG output within its movement. The three static holds showed a single position. A tab spanning a rebuild could request an obsolete module and lose the page. The new recovery view was exercised with an intentionally missing module. Reloading retained the original run ID and a single history entry. A second test restored Analytics on a phone-sized viewport.

## 9. Performance

[Benchmark methodology and distributions](PERFORMANCE.md) cover the controller, filter, storage, display scheduling and working browser path. The 120-second Chrome test returned 3,240 assessments at 26.99 FPS with 32.4 ms median worker-to-acknowledgement latency. A 90-second sample reached 17.64 FPS with a median of 53.9 ms. Both observed at most one inference and one outstanding request with zero expired replies. Inference on a generated still is a controlled engineering test.

## 10. Screenshots

[Landing page](screenshots/home.jpg) · [Exercise library](screenshots/library.jpg) · [Local model on generated input](screenshots/local-tracking.jpg) · [Simulated correction](screenshots/coaching.jpg) · [Mobile](screenshots/mobile.jpg) · [Session](screenshots/session.jpg) · [Analytics](screenshots/analytics.jpg)

## 11. Remaining limitations

One projected pose cannot reliably establish depth, contact, identity, force, pain or therapeutic benefit. Only 12 exercises score repetitions. Three time a projected hold, eight count calibrated movement and three use guided visibility timers. The saved session file, reports and backups require local disk protection. A crash can discard an incomplete movement or time since the last checkpoint. Unowned historical records are preserved without guessing an owner. The current service is designed for one trusted computer.

## 12. Hardware checks still required

Check sustained moving-person tracking on physical cameras, occlusion and device switching, speaker audibility and local voice availability, actual phone rotation and touch, screen readers and macOS installation. Automated browser checks cannot establish clinical accuracy, full accessibility conformance or consistent 24–30 FPS on other machines. Use the [manual checklist](TESTING.md).

## 13. Install and start

From the repository root with Python 3.11 and Node 24 LTS on Windows run

```powershell
.\setup.ps1
.\start.ps1
```

On Linux and macOS run

```bash
./setup.sh
./start.sh
```

Open [the local app](http://127.0.0.1:8765) and choose **Try demo**, then **Start set**. Initial setup requires internet access. Subsequent local operation requires the Python server.

## 14. Release readiness

Ready for a local, camera-free technical demonstration. The tested software paths have no known unresolved critical issue. Complete the device checks before promising a live hardware demonstration. Additional evaluation and independent clinical validation would be required for medical use. The [interview script](DEMO_SCRIPT.md) explains how to show the system and its limits in 90 seconds.
