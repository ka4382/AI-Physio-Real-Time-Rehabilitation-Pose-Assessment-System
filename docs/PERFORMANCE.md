# Performance measurements

The most recent 120-second Chrome session processed **3,240 frames at 26.99 FPS**. A separate 90-second run on the same laptop processed **1,589 at 17.64 FPS**. The 24–30 FPS target was reached in one of these runs. Budget for slower hardware and competing processes. These measurements do not establish movement recognition accuracy or a guaranteed frame rate.

## Test conditions

Windows 11, Intel Core 7 150U (10 cores, 12 logical CPUs), approximately 16 GB of RAM, Intel Graphics, Python 3.11.6 and a built local app. The browser test uses [a generated still in a canvas stream](../frontend/tests/media.ts) at 960 × 720 with a requested rate of 30 FPS. It runs the actual MediaPipe Tasks Vision 0.10.35 Pose Landmarker Lite CPU worker, the local WebSocket and the squat evaluator. The test changes no camera permissions. Stationary input must produce zero completed squats and the track must stop on exit.

The [browser benchmark](../frontend/tests/benchmark/timing.spec.ts) warms up for at least 20 running snapshots before collecting samples. FPS counts acknowledged frames between the first and last sample. Each time pair is median / 95th percentile in milliseconds. Total dispatch-to-reply starts with the worker request and ends when the matching state reaches the browser. It excludes frame acquisition, initial bitmap creation, smoothing delay, rendering and voice output.

| Measurement | Chrome 159.0.8154.112, 90 s | Same browser, 120 s |
|---|---:|---:|
| Canvas stream startup, ms | 215.7 | 98.6 |
| Worker model startup, ms | 843.9 | 468.4 |
| Acknowledged frames | 1,589 | 3,240 |
| Processing FPS | 17.64 | 26.99 |
| First / last quarter FPS | 17.44 / 18.97 | 23.50 / 27.53 |
| Worker inference, ms | 51.4 / 68.0 | 30.2 / 49.5 |
| WebSocket round trip including assessment, ms | 1.9 / 2.9 | 1.7 / 2.3 |
| Total dispatch-to-reply, ms | 53.9 / 71.2 | 32.4 / 51.9 |
| Animation callback spacing, ms | 16.7 / 16.8 | 16.7 / 16.8 |
| Median request / response, bytes | 2,021 / 2,422 | 2,021 / 2,423 |
| Main thread task time, seconds | 10.50 | 15.45 |
| Sampled JS heap at start / end, MiB | 7.13 / 6.88 | 8.51 / 14.82 |
| Workers / max simultaneous detections / max pending frames | 1 / 1 / 1 | 1 / 1 / 1 |
| Expired replies observed | 0 | 0 |

Chrome ran headless with GPU rendering enabled and reported Intel D3D11. Model inference remained on the CPU. The animation callback interval measures the display schedule. It does not measure a complete paint or the latency from body motion to screen. Heap samples include the benchmark's growing timing arrays and omit native allocations. The two runs do not establish a leak-free or thermally stable all-day session.

## Why the queue changed

An initial browser implementation waited for another animation callback after a server reply. Revision `4705aa5` can immediately submit a fresh camera frame when the slot reopens. The presentation timestamp suppresses duplicates. Both 20-second samples used headless Chromium 161.0.8219.4 and the same 960 × 720 input.

| Metric | Before | After |
|---|---:|---:|
| Samples | 265 | 355 |
| Processing FPS | 13.22 | 17.72 |
| Median inference, ms | 48.8 | 47.1 |
| Dispatch-to-reply median / p95, ms | 51.9 / 75.2 | 51.1 / 66.5 |
| Expired replies | 0 | 0 |

This is a single pair under variable system load. The browser never sends encoded video. React updates the coaching view from received snapshots and publishes inspector timing about once a second. The local video element handles presentation independently. A background tab pauses active assessment.

## Historical baseline

[The legacy harness](../scripts/legacy_baseline.py) uses a temporary archive of `86acbcf` with MediaPipe 0.10.9 and OpenCV 4.11.0. On 640 × 480 blank frames, after five warm-up frames, 100 samples gave a median detection time of 18.889 ms and median drawing and encoding time of 0.776 ms. One base64 frame occupied 17,394 bytes. Construction took 43.15 ms and the 105-frame loop used 2.406 seconds of process CPU time. This path used no person and a different runtime and resolution. It cannot support a direct speedup claim against current pose inference.

## Assessment, storage and feedback

[The controller harness](../scripts/benchmark.py) replays 7,200 synthetic ticks with a 30 Hz clock in an accelerated loop. Its 7,080 timed samples exclude the first 120 frames. Validation, filtering, evaluation and response serialization took a median **0.3277 ms**, p95 **0.5888 ms**. The first and last 900 medians were 0.2966 and 0.3034 ms. At 101 measured checkpoints SQLite writes took a median 1.4459 ms and p95 2.1094 ms. Reload preserved all 52 generated reps and the detailed summary.

The replay used 3.297 seconds of process CPU time over 3.506 seconds of wall time. Sampled resident memory went from 64.14 to 65.39 MiB, including timing buffers. This is an accelerated backend workload. A real-time session also uses the browser and vision worker.

The filtered knee first crossed 125° after the raw synthetic descent by 66.67 ms at 15 Hz, 83.33 ms at 24 Hz, 66.67 ms at 30 Hz and 50.00 ms at 60 Hz. The crossing is a timing probe. Smoothing delay varies with sampling, speed and direction.

A separate three-run Chromium probe selected **Show correction** in focus mode. A WebSocket listener timestamped the first torso correction, a local voice stub timestamped `speak`, and a DOM observer recorded the matching cue. Speech dispatch took 0.2, 0.1 and 0.1 ms. The text appeared in the DOM after 1.2, 1.0 and 1.1 ms. Each probe observed one speech request through the next half-second. These are short scheduling samples. Actual audio onset, rendering to a display, speaker quality and hardware capture remain unmeasured.

## Reproduce

Run [test setup](TESTING.md) first. Use a free Playwright test port. The browser benchmark writes timing summaries under ignored `tmp/`. It does not save the input frames or landmark series.

```powershell
.\.studio\Scripts\python.exe -m scripts.benchmark
$env:PHYSIO_SECONDS='120'
$env:PHYSIO_WIDTH='960'
$env:PHYSIO_CHROME='1'
npm.cmd --prefix frontend run benchmark
```

Omit `PHYSIO_CHROME` to run the installed Playwright Chromium shell. Chrome mode needs a local Chrome installation. A Bash equivalent is `PHYSIO_SECONDS=120 PHYSIO_WIDTH=960 PHYSIO_CHROME=1 npm --prefix frontend run benchmark`. The historical harness requires the full baseline Git object and its separate old Python environment. Keep it separate from `.studio`.
