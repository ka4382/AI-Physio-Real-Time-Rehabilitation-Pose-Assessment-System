# Implementation status

Work started at `86acbcf`. Milestones are published to the working branch `codex/assessment-studio` only. Keep tests isolated from the existing database and exclude personal academic materials. The runtime uses separate locked dependencies.

- [x] 0. Inventory, instructions, original working tree, SQLite read-only integrity and package checks.
- [x] 1. Reproduce the old feedback path, record baseline and finish issue register.
- [x] 2. FastAPI transport, validated contracts, owner-scoped store and Alembic copy migration. Read-only rehearsal compared every original row with backup and restart, including existing FK findings.
- [x] 3–4. Geometry, side-aware exercise definitions, noise gating, timed holds, calibrated motion and deterministic landmark evaluation. Initial suite passed 272 tests. Device setup and live browser integration remain.
- [ ] 5. Unified feedback, on-device speech and synchronized overlays.
- [ ] 6. Responsive application, settings and local accounts.
- [ ] 7. Demo, inspection, routines, analytics, reports and recovery.
- [ ] 8–9. Measure local runtime and review privacy and lifecycle controls.
- [ ] 10–11. Unit, integration, end-to-end, accessibility and screenshot checks.
- [ ] 12. Clean setup, startup, CI and distribution.
- [ ] 13–14. Documentation, recruiter walkthrough, diff and release verification.

Checkpoint after transfer to FastAPI — 309 tests pass including the 26-entry controller matrix, API, isolation, reports and legacy-account fixtures. The auto-demo now keeps mobility cycles complete by default. Partial cycles remain selectable. Empty deletion requests fail validation. Socket integration tests use the actual loopback origin.

## Progress at 14:43 UTC

Next action is to complete the browser routes, then exercise camera, speech, overlay and recovery against this server with an isolated PHYSIO_DB. The local model checksum passed. Library, routine, live control, camera and speech modules are written but have not yet been browser-verified.

| Phase | Remaining work | Estimated minutes |
|---|---|---:|
| 0–1 | Baseline and audit complete | 0 |
| 2 | Final contract review | 5–10 |
| 3–4 | Browser vision validation | 10–20 |
| 5 | Feedback tests | 15–25 |
| 6 | Complete and style UI | 25–40 |
| 7 | Demo, analytics and report screens | 15–25 |
| 8–9 | Profiling and privacy review | 15–25 |
| 10–11 | Browser QA and corrections | 35–55 |
| 12 | Setup and CI | 10–15 |
| 13–14 | Documentation and final checks | 20–25 |

Initial overall estimate at 14:43 UTC is 2.5–4 hours. This is a forecast, not measured effort. Physical webcam and speaker validation are separate.
