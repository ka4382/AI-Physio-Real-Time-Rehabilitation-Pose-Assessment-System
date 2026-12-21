# Implementation status

Work is local on `codex/assessment-studio`, starting at `86acbcf`. Do not push, publish, run tests against the existing database or stage personal academic materials. The modified root requirements.txt belongs to the user. The new app will have its own locked dependencies.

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

Next action is to exercise browser camera, speech, overlay and recovery against this server with an isolated PHYSIO_DB.
