# Verification guide

Use a fresh checkout with Python 3.11 and Node 24 LTS. The browser suites start their own service, use random temporary SQLite files, turn off implicit legacy imports and refuse to reuse an existing server. They test the compiled frontend. Rebuild after editing application code. Run the browser commands sequentially because they share a default port.

## Windows PowerShell

```powershell
.\setup.ps1 -BrowserTests
.\.studio\Scripts\python.exe -m pip check
.\.studio\Scripts\python.exe -m ruff check app.py backend scripts
.\.studio\Scripts\python.exe -m ruff format --check app.py backend scripts
.\.studio\Scripts\python.exe -m pytest -q
npm.cmd --prefix frontend run check
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend run e2e
npm.cmd --prefix frontend run visual
```

## Linux and macOS

```bash
./setup.sh --browser-tests
.studio/bin/python -m pip check
.studio/bin/python -m ruff check app.py backend scripts
.studio/bin/python -m ruff format --check app.py backend scripts
.studio/bin/python -m pytest -q
npm --prefix frontend run check
npm --prefix frontend run lint
npm --prefix frontend test
npm --prefix frontend run build
npm --prefix frontend run e2e
npm --prefix frontend run visual
```

On minimal Linux runners install Chromium system dependencies with `frontend/node_modules/.bin/playwright install --with-deps chromium --only-shell`. This may require OS package permissions. [Continuous integration](../.github/workflows/ci.yml) uses Bash, Python 3.11, Node 24, headless Chromium and a separate Docker Compose startup check.

## What the tests establish

| Area | Evidence |
|---|---|
| [Exercise engine](../backend/tests/test_engine.py) | Per-exercise constructed sequences, both sides, holds, calibration, partial and static inputs, noise, missing or obscured points, tracking loss, alternating returns and rule-specific faults. |
| [Controller](../backend/tests/test_sessions.py) | Every entry through a complete session, stale commands, set boundaries, pause, switching, side changes and immediate neutral feedback on loss. |
| [API and storage](../backend/tests/test_api.py) | Validated requests, ownership, origins, revoked sessions, migration, backup, concurrent writes, socket lifecycle, redacted errors and exports. |
| [Browser units](../frontend/tests) | Component behavior, weighted analytics, local dates, camera track cleanup and speech priority, cancellation, cooldown, watchdog and fallback. |
| [Camera flow](../frontend/tests/e2e/camera.spec.ts) | Permission denied, absent and busy devices. A canvas supplies real pixels to the bundled MediaPipe worker. Check orientation controls, visible knee, disappearance, reacquisition, zero stationary reps, loopback requests and track release. |
| [Coaching flow](../frontend/tests/e2e/coaching.spec.ts) | Three simulated squats, one recorded adjustment, text and mocked speech match, PDF/CSV download, history persistence, analytics, interruption, duplicate tab, reset, switch, timed work, focus mode and landscape fullscreen. |
| [Studio flow](../frontend/tests/e2e/studio.spec.ts) | Missing page bundle and same-run reload, setup-only activity exclusion, service recovery, missing movement, empty history, mobile navigation, no-date registration, profile persistence, data export, deletion and a saved multi-step routine. |

For a focused check use `npm --prefix frontend run e2e -- camera.spec.ts`. Set `TEST_PORT` to another free port if 8876 is occupied. The [timing harness](PERFORMANCE.md) runs separately. When diagnosing failures, inspect the local traces in `frontend/test-results` and the server log before rerunning a test.

### Visual checks

[Layout verification](../frontend/tests/visual/layout.spec.ts) captures 12 screens in light and dark at 1920 × 1080, 1440 × 900, 1366 × 768, 1024 × 768, 768 × 1024, 390 × 844 and 360 × 800. It checks document width, visible control bounds, a 23 CSS pixel minimum size guard and uncaught browser errors. The 1440 and 360 widths also run axe with the WCAG 2.0 A/AA, 2.1 A/AA and 2.2 AA tags. Inspect the 168 captures, PDF and `results.json` in `tmp/visual`. These checks cannot certify WCAG conformance. Review the actual composition, zoom, touch size, keyboard navigation and assistive technology separately.

### Existing data

With a trusted legacy file, `.\.studio\Scripts\python.exe -m scripts.check_migration` uses `database/physio.db` as a read-only source. Optionally supply the path to a different source as the last argument. A fresh GitHub checkout contains no personal database. The script compares every original table row and existing foreign-key finding against the migrated copy and backup, then verifies a second startup. Keep the original, backups and exports off GitHub.

### Manual device checks before a live session

1. Confirm the browser has a local voice. In Settings try **Test speaker**, volume, speed and mute. Listen for a single intelligible prompt on the exercise device. Verify cancellation on pause, exercise switch and exit.
2. Use a consenting participant and a non-sensitive background. Confirm the camera activates only after selection, the camera picker works and the light turns off after exit. Verify permission refusal, a competing camera application and unplug/reconnect behavior.
3. Follow the camera placement guide. Try each anatomical side in mirrored and normal preview. Check a stationary start, partial movement, normal return, occlusion and a sustained hold. Compare observations to a manual record. Stop if uncomfortable.
4. Try a real portrait and landscape device, OS zoom, keyboard-only navigation and a screen reader. Check both themes, reduced motion, large text, focus mode, fullscreen and dialog focus.
5. With internet access unavailable and the local server running, reload the app, check speech fallback, record a short session and open the downloaded PDF and CSV. Verify history after restart.

The automated suite exercises software behavior. It does not validate patient outcomes, prescribe a safe range of motion or quantify accuracy on a representative population.
