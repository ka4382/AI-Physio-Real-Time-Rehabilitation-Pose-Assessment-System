# Implementation status

The local studio release candidate is on `codex/assessment-studio`, starting from `86acbcf`. The [release report](FINAL_RELEASE_REPORT.md) records the results and remaining limitations. The [audit register](AUDIT_REPORT.md) covers A01–A23. The [branch workflow](https://github.com/ka4382/AI-Physio-Real-Time-Rehabilitation-Pose-Assessment-System/actions/workflows/ci.yml?query=branch%3Acodex%2Fassessment-studio) reports results per commit.

## Delivery checklist

| Phase | Completed work | Local ETC |
|---|---|---:|
| 0 | Original working tree, tracked source, local evidence and database inventory. Preserved the four-line change in the historical requirements file. | 0 min |
| 1 | Reproduced startup, registration, tracking, feedback, timing and logging issues. Audited all original exercise entries. | 0 min |
| 2 | FastAPI service, WebSocket leases, owner isolation, validated contracts, Alembic copy migration and backup rehearsal. | 0 min |
| 3 | Local MediaPipe browser worker, correct image proportions, side selection, confidence checks, filters, loss recovery and cleanup. | 0 min |
| 4 | All 26 exercises have deterministic controller and rule coverage. Explicit limits separate 12 scored repetitions, 3 holds, 8 calibrated signals and 3 guided timers. | 0 min |
| 5 | Unified event, local-only speech scheduler, affected joints, angle arcs, neutral tracking loss and cancellation. 18 speech tests and mocked browser playback passed. | 0 min |
| 6 | Responsive studio screens, local profiles, settings, both themes, keyboard and focus controls. Fixed a hidden coaching cue in focus mode. | 0 min |
| 7 | Demo, inspector, saved routines, recovery, activity reporting and PDF, CSV and JSON exports. Setup-only records stay out of activity totals. | 0 min |
| 8 | Measured the old loop, controller, SQLite, smoothing and browser path. Generated-input Chrome tests reached 17.64 FPS and 26.99 FPS. | 0 min |
| 9 | Restricted localhost service, scoped tokens, origin and input limits, storage conflict handling, redacted errors and clean Windows socket shutdown. | 0 min |
| 10 | 321 pytest, 46 Vitest and 13 Chromium end-to-end tests passed. Production build, TypeScript, ESLint and Ruff passed. | 0 min |
| 11 | 168 captures, 12 screens, seven sizes, two themes and 48 axe scans passed. Inspected the PDF and the exercise illustrations, including 69 selectable stages. | 0 min |
| 12 | Clean Windows install from GitHub, native launch and offline demo. Linux verification and Docker Compose health checks exercised in GitHub Actions. | 0 min |
| 13 | Replaced README, attached seven real application captures and published all engineering guides, changelog and interview demonstration. | 0 min |
| 14 | Rechecked original database integrity, Git scope, catalog, local links and release evidence. Added regression coverage for reload after a frontend upgrade. | 0 min |

Overall local implementation ETC is **0 minutes**. Each push starts a separate GitHub check. See the linked workflow for the exact revision and outcome. The branch has no public deployment or merge.

## Verification boundaries

- The original SQLite file was opened read-only. Rehearsal compared source, backup, migrated copy and restart row by row. Its hash and existing foreign-key findings were unchanged. No orphan was assigned an invented owner.
- Chromium supplied generated pixels to the real model and used a local speech stub for playback checks. Simulations and camera records are separate. Automated results do not establish clinical validity, full accessibility conformance or guaranteed throughput.
- Physical webcam and speaker checks, mobile hardware, screen readers and macOS require the [device checklist](TESTING.md). Their duration depends on the devices available. For a demonstration now, use the [camera-free walkthrough](DEMO_SCRIPT.md).
- To resume, inspect the current diff and latest workflow first. Use the isolated test environment and preserve any local coursework, legacy data and user edits.
