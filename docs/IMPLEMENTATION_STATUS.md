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
- [ ] 13–14. Publish measured documentation and example captures. Complete the final independent review and rerun from a clean clone.

## Progress at 15:49 UTC

The live model used generated test pixels. Missing frames returned neutral guidance, tracking recovered and camera tracks stopped. The local speech scheduler passed 18 timer tests, and mocked speech matched the visible browser correction. Real-world speaker and webcam checks remain separate. The first full browser test covered three simulated squat reps with two in range, one adjustment, reload, deletion and exports. Mobile account and timed routine tests passed. The four-line change to the root requirements file remains outside the rebuild.

| Phase | Next step | ETC in minutes |
|---|---|---:|
| 0–7 | Fixed eight reproduced range and paired-limb regressions, 321 backend tests pass | 0 |
| 8–9 | Record timings and review resource bounds | 5–10 |
| 10–11 | Review final screenshots and tests | 5–10 |
| 12 | Repeat clean launch after final changes | 4–8 |
| 13 | Publish the walkthrough, screenshots and reference guides | 10–20 |
| 14 | Verify source, local data, test results and remote commit | 6–10 |

Overall ETC is 25–40 minutes with overlapping work. Resume with release documentation and the final clean-clone checks. No deployment or merge is planned.
