# Feedback from observation to playback

A frame produces one [decision](../backend/app/engine/evaluator.py). The [session](../backend/app/session.py) uses its completion to append a rep or interval, tracks distinct correction episodes and returns a snapshot. A frame cannot overwrite a completed result after the fact.

## What the screen means

| State | Visible cue | Audio policy |
|---|---|---|
| Missing, uncertain, off screen or lost | Gray tracking guidance, no skeleton or score | A sustained loss can prompt repositioning after 450 ms |
| Setup, countdown or movement instruction | Blue directional cue | Silent |
| Adjustment | Amber instruction and affected joint | A persistent correction can interrupt praise |
| Deviation recorded during a cycle | Red check-form cue and highlighted segments | Same correction text as the screen |
| Completed in-range rep or observed hold | Green labeled result | Only a correct completion can trigger praise |
| Guided time or calibrated movement | Blue, explicitly unscored | No praise for an unscored result |

A visibility percentage is the minimum required landmark visibility reported by the model. It is neither a probability of correct technique nor a diagnostic score. Arcs follow the filtered point coordinates. The numerical values additionally use a three-sample median and may lag the geometry slightly.

## A single clocked event

The event carries an ID, session, exercise, sequence, UTC millisecond timestamp, expiry, phase, severity, posture, message, affected indices, confidence, tracking state, progress, continuous time, rule and optional completion. The current visible status can be neutral while a final outcome is being logged at a set boundary. That completion is delivered once. On alternating exercises the final frame retains the side just assessed.

Only running states can generate automatic audio. Events expire after 800 ms. Expired assessments are discarded. The view suppresses stale overlays and stops speech when fresh states stop arriving. Pause, reset, a change of context, mute and connection teardown cancel pending audio.

## Browser speech

[SpeechCoach](../frontend/src/feedback/speech.ts) filters voices by [localService](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService), prefers an English voice and respects a saved voice, volume, rate and cooldown. This allows playback on the same computer as the camera. A server-side offline TTS engine would require separate routing, cancellation and audio transport. Browser support varies, especially on mobile and machines without installed voices.

- At most one utterance plays and one current cue can wait. A generation counter invalidates late callbacks.
- Sequence checks discard duplicates. Repeated matching frames refresh a pending cue rather than creating another one. Recovery cancels an outdated correction.
- Priority goes to corrections, then tracking loss, speaker test and praise. Higher-priority corrections can bypass a lower-priority cooldown. The default is three seconds. Praise requires at least twelve seconds between announcements.
- The watchdog cancels a stalled utterance after twelve seconds. A blocked engine shows **Playback blocked** and offers a user-initiated speaker test. No local voices gives **Text only**. Muting or zero volume cancels active speech. Visual cues remain available.

## Verification

[Speech timer tests](../frontend/tests/speech.test.ts) cover overlap, cancellation, duplicate and stale events, late callbacks, unavailable voices and controls. [Coaching tests](../frontend/tests/e2e/coaching.spec.ts) compare the mocked utterance with the rendered correction during the same simulated movement. [Camera tests](../frontend/tests/e2e/camera.spec.ts) remove and restore actual input pixels. These tests cannot establish audibility, pronunciation or real-world position accuracy. Use the [manual checklist](TESTING.md) on the demonstration device.
