# AI-Physio · Real-time rehabilitation pose assessment

Practice a movement, see the joints behind each coaching cue and review every repetition. AI-Physio processes video in your browser and works offline after setup.

[90-second walkthrough](docs/DEMO_SCRIPT.md) · [Exercise rules](docs/EXERCISE_ENGINE.md) · [Performance](docs/PERFORMANCE.md) · [Release evidence](docs/FINAL_RELEASE_REPORT.md)

![AI-Physio tracking a side view of a squat and showing the measured knee and hip with the current correction](docs/screenshots/local-tracking.jpg)

*Running application with the local MediaPipe model. The camera test supplied a generated still through a browser video stream. The image demonstrates the interface and inference pipeline.*

## Try it without a webcam

Install **Python 3.11**, **Node.js 24 LTS** with npm and Git. The first setup downloads pinned packages and the local vision model. No paid API or account is required.

```bash
git clone --branch codex/assessment-studio https://github.com/ka4382/AI-Physio-Real-Time-Rehabilitation-Pose-Assessment-System.git ai-physio
cd ai-physio
```

**Windows PowerShell**

```powershell
.\setup.ps1
.\start.ps1
```

**Linux or macOS**

```bash
./setup.sh
./start.sh
```

1. Open [127.0.0.1:8765](http://127.0.0.1:8765) in a recent Chromium-based browser and choose **Try demo**.
2. Select **Start set**. Watch the automatic sequence count three simulated squats. The second has a torso deviation. Open **Inspect assessment** for the active rule, phase and landmark coordinates.
3. Expand **Rep details**, download a PDF or CSV and open **Analytics**. The two in-range reps produce 67% for this simulated set. Demo results have their own history.
4. To use a webcam, choose **Start assessment**, select an exercise, set a target and choose **Camera setup**. Check the visible side and camera guide. Test audio before starting. Use **Save & exit** to leave and release the camera.

The launcher also serves the [health check](http://127.0.0.1:8765/api/health). See [installation and storage](docs/DEPLOYMENT.md) or [troubleshooting](docs/TROUBLESHOOTING.md) if setup fails.

## Inside the studio

| [Exercise library](docs/screenshots/library.jpg) | [Live correction](docs/screenshots/coaching.jpg) |
|---|---|
| ![Search, filters and illustrated movements](docs/screenshots/library.jpg) | ![Simulated squat with a highlighted hip and a matching torso cue](docs/screenshots/coaching.jpg) |
| **[Session breakdown](docs/screenshots/session.jpg)** | **[Activity trends](docs/screenshots/analytics.jpg)** |
| ![Summary of a simulated three-rep set](docs/screenshots/session.jpg) | ![Analytics calculated from saved demonstration activity](docs/screenshots/analytics.jpg) |

[Home screen](docs/screenshots/home.jpg) · [Phone-sized coaching view](docs/screenshots/mobile.jpg)

- **Plan a session.** Search by region, category or difficulty. Save favorites and build routines with sides, sets, goals and rest intervals.
- **Follow a movement.** Use the mirrored preview, joint highlights, angle arcs, countdown, focus mode and fullscreen. Missing tracking clears the assessment and interrupts incomplete work.
- **Hear the correction.** A local speech scheduler prioritizes corrections, suppresses repeated messages and cancels stale speech. Text remains available when a device has no supported local voice.
- **Review the evidence.** Compare matching sessions, inspect rep outcomes and correction frequencies, change the chart interval or resume a saved set. Export a session as PDF or CSV and the current profile as JSON.

## What gets assessed

The library has **26 movements**. The app distinguishes 12 rule-based repetitions, 3 timed holds, 8 calibrated movement signals and 3 guided timers.

| Category | Repetitions | Holds | Calibrated motion | Guided time |
|---|---|---|---|---|
| Lower body | Squat, Straight Leg Raise, Side Leg Lift, Sit-to-Stand | Wall Sit | Clamshells, Calf Raises | — |
| Upper body | Wall Push-Up, Bicep Curl, Arm Raise, Wall Slides | — | Shoulder Rolls, Chin Tucks, Pendulum Swings | Shoulder Blade Squeeze |
| Core & back | Glute Bridge, Bird Dog, Dead Bug | Plank | Superman | Pelvic Tilts |
| Mobility | Heel Slides | Child’s Pose | Ankle Circles, Neck Stretch | Cat-Cow Stretch |

A rep needs a stable start, a target and a return. A sustained deviation earlier in the movement still counts at completion. Holds require uninterrupted time within a supported range. Calibrated motion records cycles against a demonstrated signal. Guided timers measure visibility and time only. The form percentage divides in-range repetitions by assessed repetitions. Unscored cycles and timed work stay separate.

See the [full matrix of points, bands and limitations](docs/EXERCISE_ENGINE.md). The checks describe projected movement in one camera view. A single camera cannot reliably establish depth, floor contact, load, pain or subtle spinal motion. These software rules have no clinical validation. AI-Physio cannot diagnose, prescribe treatment or replace a qualified professional.

## How it works

```mermaid
flowchart LR
    A[Camera] --> B[Browser video]
    B --> C[MediaPipe worker]
    C -->|Landmarks and dimensions| D[Local WebSocket]
    D --> E[Filter and measure]
    S[Simulated landmarks] --> E
    E --> F[Exercise state machine]
    F --> G[Assessment event]
    G --> H[React overlay and local speech]
    G --> I[(SQLite checkpoints)]
    I --> J[History, charts and reports]
```

1. A browser worker runs [MediaPipe Pose Landmarker Lite](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker?tab=Web) in video mode. The original preview stays in the browser. One worker slot and one pending frame keep the stream bounded.
2. Python checks required point visibility, filters jitter and computes 2D joint geometry in native image proportions. A per-session state machine uses a monotonic clock for dwell and elapsed time.
3. The server returns a sequence-numbered event with the current observation, joint indices and any completed outcome. The text, overlay and speech scheduler share it. SQLite checkpoints preserve completed work through reconnects.

| Layer | Technology |
|---|---|
| Browser | React 19, strict TypeScript, Vite, CSS, SVG, Lucide, Recharts and local fonts |
| Vision and speech | MediaPipe Tasks Vision, WebAssembly, Web Workers, browser camera API and local speech synthesis |
| Local service | FastAPI, Pydantic, Uvicorn, WebSockets, SQLAlchemy, Alembic and SQLite |
| Reports and checks | ReportLab, pytest, Ruff, Vitest, Testing Library, ESLint, Playwright, axe and GitHub Actions |

[Architecture](docs/ARCHITECTURE.md) · [Feedback engine](docs/FEEDBACK_ENGINE.md) · [HTTP and WebSocket API](docs/API.md)

### Measured performance

On a Windows 11 laptop with an Intel Core 7 150U, headless Chrome processed a 960 × 720 generated still stream through the real CPU worker and local API. The 120-second sample reached **26.99 FPS** with a median worker-to-reply latency of **32.4 ms**. A separate 90-second run reached **17.64 FPS** and **53.9 ms**. Each observed at most one pending frame and zero expired replies. Camera hardware, lighting and system load can change the result. [Method, percentiles and reproduction commands](docs/PERFORMANCE.md).

### Privacy and recovery

Video and microphone audio are never sent to Python. The application requests video only. Landmark coordinates are processed in memory. Local SQLite stores profiles, plans, exercise results, timestamps and corrections. A browser cookie identifies the guest or signed-in account. Register locally before clearing cookies if you want to keep guest access.

A first launch can import an existing `database/physio.db` by copying it to a separate location before migration. Backups, original data and exports remain separate from deletion in Settings. Protect these unencrypted files with OS access controls. This is a single-computer, single-worker application. It has no public hosting or multi-tenant configuration.

## Development and testing

The native launcher serves the production build. For frontend development leave it on port 8765 and start Vite in a second terminal with `npm --prefix frontend run dev`. Open [127.0.0.1:5173](http://127.0.0.1:5173). Rebuild the served application with `npm --prefix frontend run build`. On Windows use `npm.cmd`.

```powershell
.\setup.ps1 -BrowserTests
.\.studio\Scripts\python.exe -m pytest -q
npm.cmd --prefix frontend run check
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run e2e
npm.cmd --prefix frontend run visual
```

For Bash use `./setup.sh --browser-tests`, `.studio/bin/python` and `npm`. [Testing](docs/TESTING.md) covers isolation, CI and hardware checks. [Deployment](docs/DEPLOYMENT.md) includes Docker Compose, environment variables and recovery. The root `requirements.txt` and historical Python services belong to the academic prototype. The current runtime uses `backend/requirements.txt` and `frontend/package-lock.json`.

## Roadmap

- Measure rep and hold behavior against independently annotated, consented movement recordings under varied lighting and camera angles.
- Verify more browser, camera, voice, screen reader and physical phone combinations.
- Measure sustained performance during longer real sessions on low-power devices.

[Audit](docs/AUDIT_REPORT.md) · [Implementation checklist](docs/IMPLEMENTATION_STATUS.md) · [Changelog](CHANGELOG.md) · [MIT license](LICENSE)

Copyright © 2026 Karthik Aljapur. Third-party libraries, fonts and model assets retain their respective licenses.
