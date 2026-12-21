# Changelog

## 2.0.0 · Studio release candidate

The working branch builds on `86acbcf`. This entry describes the candidate in the repository. No release tag or hosted service is implied.

### Movement and feedback

- Run MediaPipe pose detection in a browser worker. Render video locally and send only normalized landmark data and dimensions to the local Python service.
- Move the 23 original catalog entries and three previously separate movement handlers into one registry. Distinguish 12 assessed repetitions, three continuous holds, eight calibrated motions and three guided timers.
- Require a visible, stable starting position. Handle both anatomical sides, alternating motion, interrupted holds, incomplete returns and sustained faults across a full rep.
- Share one assessment event between coaching text, highlights, audio and recorded outcomes. Neutralize missing or expired tracking and cancel outdated speech.

### Studio and reports

- Add a no-camera demonstration, technical inspector, responsive themes, favorite movements, routine editor, target settings and rest timers.
- Add active-session recovery, focus and fullscreen controls, device preferences and a local speech test.
- Calculate history, comparison, calendar and chart values from saved activity. Keep demo activity separate and exclude unassessed cycles from form rates.
- Generate session PDF and CSV downloads, a history CSV and a profile JSON export.

### Reliability and migration

- Replace shared Flask camera and broadcast state with owner-scoped FastAPI routes, a single stream per run and transactional SQLite checkpoints.
- Copy the historical SQLite source on first use, snapshot existing data before upgrading and preserve pre-existing inconsistencies without guessing ownership.
- Fix registration without a birth date, contradictory completion feedback, missing-pose success, false static reps, pause timing, duplicate session starts and cross-profile access.
- Fix focus mode hiding a live cue, Windows socket teardown errors and the missing legacy schema in the initial container build.
- Preserve empty setup records without awarding activity credit, expose all guided preview stages and offer same-run recovery after a client update.

### Developer workflow

Use the new setup scripts and isolated dependencies. Previous root requirements and Python services remain historical references. The new API, cookie and WebSocket contracts replace the old Flask endpoints. See [deployment and migration](docs/DEPLOYMENT.md), [verification](docs/TESTING.md), [measured performance](docs/PERFORMANCE.md) and [remaining limitations](docs/FINAL_RELEASE_REPORT.md).
