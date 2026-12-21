# A 90-second interview demo

Start the [local build](DEPLOYMENT.md) ahead of time. Use a fresh browser profile with no personal history. Open the [home page](http://127.0.0.1:8765) and this [architecture diagram](ARCHITECTURE.md) in separate tabs. Check a local voice if sound is available. Keep [the captured tracking screen](screenshots/local-tracking.jpg) handy for a camera-free presentation.

| Time | Action | Suggested narration |
|---|---|---|
| 0–10 s | Show the home page and select **Try demo**. | “I built a local exercise coach. A real session processes video on this device. This walkthrough feeds simulated landmarks through the same exercise rules.” |
| 10–20 s | Select **Inspect assessment**. Point to the joint list, observation and tracking information. Leave **Automatic sequence** selected. | “The service checks visibility and uses the camera aspect ratio to compute joint angles. The inspector exposes the signal behind each cue.” |
| 20–38 s | Press **Start set**. Point at the countdown, knee angle, motion phase, highlighted hip and counter. Allow the three squats to finish. | “A squat has to leave a stable start, reach depth and return. Look at the second rep. The torso cue stays part of the result even after the skeleton stands up. The voice and overlay use the same event.” |
| 38–54 s | Expand **Rep details**. Show the adjustment and **Export PDF**. | “The automatic sequence produced two in-range reps out of three. That percentage describes this set. It tells us nothing about clinical accuracy. The report is built from the saved events.” |
| 54–66 s | Choose **Analytics**. Open a metric or time interval, then compare **My sessions**. | “I keep simulations separate so a demonstration never improves a person's recorded camera history. Unscored cycles also stay out of the form percentage.” |
| 66–78 s | Show the tracking capture. If a consenting demonstrator and camera are already prepared, show the live camera inspector instead. | “The local model runs in a worker. This capture shows real inference on a generated still. Only landmarks and dimensions go to Python. The browser draws the skeleton over the video.” |
| 78–90 s | Show the architecture diagram and point to SQLite and the stream. | “One outstanding frame keeps the queue bounded. A transactional checkpoint protects completed work. I test the state machines with controlled sequences and the real browser path with Playwright.” |

If the run takes longer, open the [captured session](screenshots/session.jpg) and [analytics](screenshots/analytics.jpg) to stay within the time slot. Describe them as captures from a simulated run.

## If there is time for a technical follow-up

- Choose **Tracking lost** in a new demo. The live skeleton clears and counting stops. Choose **In range** to reacquire. Ask the interviewer to watch what happens to a partial rep.
- Switch to **Plank** and show continuous time. Contrast it with **Cat-Cow Stretch**, which times visibility without claiming to measure spinal articulation.
- For a camera demonstration, use **Start assessment**, choose the movement and visible side, read the placement instructions and open **Camera setup**. Show **Model inference** and **Processed FPS** only once tracking is live. Save and exit to release the camera.
- Explain the [measurements](PERFORMANCE.md) with the tested hardware, the generated input and the difference between inference and server latency. A moving person under ordinary lighting remains a separate validation task.
