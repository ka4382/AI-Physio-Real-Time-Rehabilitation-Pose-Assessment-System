# Implementation status

Work started at `86acbcf`. Milestones are published to the working branch `codex/assessment-studio` only. Keep tests isolated from the existing database and exclude personal academic materials. The runtime uses separate locked dependencies.

- [x] 0. Inventory, instructions, original working tree, SQLite read-only integrity and package checks.
- [x] 1. Reproduce the old feedback path, record baseline and finish issue register.
- [x] 2. FastAPI transport, validated contracts, owner-scoped store and Alembic copy migration. Read-only rehearsal compared every original row with backup and restart, including existing FK findings.
- [x] 3–4. Geometry, side-aware exercise definitions, noise gating, timed holds, calibrated motion and deterministic landmark evaluation. Browser integration ran the real local model on controlled pixels.
- [x] 5. Integrated feedback, device-local speech scheduler and shared overlay. Hardware verification remains separate.
- [x] 6. Built the responsive application, settings and local accounts. Visual QA continues under phase 11.
- [x] 7. Implemented demo, inspection, routines, analytics, reports and recovery. Browser workflow verification continues under phase 10.
- [x] 8. Measured the controller, storage and the local browser pipeline. Chrome processed 1,589 frames in 90 seconds at 17.64 FPS on a controlled 960 × 720 stream with one worker. The 24–30 FPS processing target remains hardware dependent.
- [x] 9. Verified profile isolation, cookie flow, bounded requests, storage error handling, resource cleanup and log redaction. The native launcher listens on loopback.
- [x] 10. Backend, frontend and three end-to-end suites passed in GitHub Actions at `356b967`. Repeat after changes.
- [x] 11. Reviewed both themes and all seven sizes. The rerun captured 168 viewport screenshots, checked document width and controls, and scanned 48 views with axe. No violations under the selected automated rules. Landscape fullscreen has a separate test.
- [x] 12. Clean Windows setup succeeded. Bash setup and browser checks passed on Linux CI. The first Docker build omitted the SQL schema. The isolated container started and reported a healthy built app and model at `dc6235f`.
- [ ] 13. Published seven screenshots, architecture, feedback, exercise rules, API and deployment guides. Remaining work is the testing, performance and demonstration material, troubleshooting and README.
- [ ] 14. Clean GitHub install, local launch and code review in progress. See the live checkpoint below.

## Progress at 15:58 UTC

A new clone at `8291bb0` installed using `.\setup.ps1 -BrowserTests`. Production build, dependency checks, lint, formatting, 321 Python tests and 44 Vitest tests passed. The native launcher reported a healthy UI and local model, 26 exercises and a complete three-rep demo with external requests blocked. Two reps were in range. The controlled camera test exposed a selector that could match both a setup panel and the coaching cue. A separate regression test confirmed that focus mode hid the live cue. The setup styles now have a dedicated class. Retesting both paths.

The 120-second local Chrome measurement reached 26.99 FPS on a generated still with 3,240 replies and no expired results. The 90-second run reached 17.64 FPS. Actual webcam and speaker verification remains device-dependent. No private database or coursework was added. The original four-line root requirements change remains outside this branch.

| Phase | Next step | ETC in minutes |
|---|---|---:|
| 0–5 | Verified migration, rules and feedback in the automated environment | 0 |
| 6–7 | Check focus mode and side selection after the style fix | 1–2 |
| 8–9 | Document performance, scope and limitations | 2–4 |
| 10–11 | Retest all Chromium flows and both themes | 3–5 |
| 12 | Check the final build on GitHub Actions | 3–6 after final push |
| 13 | Finish recruiter and operator guides | 5–8 |
| 14 | Audit closure, review Git diff and confirm remote | 4–7 |

Overall ETC is 13–20 minutes with overlapping verification. No deployment or merge is planned.
