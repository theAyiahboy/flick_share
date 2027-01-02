# Motion and gesture recognition

## Permission and practice

Use [trusted HTTPS on the phone](HTTPS_DEVICE_TESTING.md). Loopback on the laptop does not secure a phone's HTTP connection. `gesture.mjs` checks `isSecureContext`, DeviceMotionEvent, its permission method and actual readings separately. The orientation, audio and vibration checks report API presence only. Some browsers require a user action for [motion permission](https://developer.mozilla.org/en-US/docs/Web/API/DeviceMotionEvent/requestPermission_static). A prior grant may avoid another browser prompt. The app does not request access at page load, ask repeatedly after denial or change browser preferences. After denial use manual sharing, or change the site permission yourself and reload. No camera permission is required for a flick.

**Select, then shake.** A sender's existing request to pair or tap on Browse files can request browser permission. These actions do not attach a sensor listener. With a current automatic grant, a valid selection starts a short foreground capture. In review mode the matching receiver approval starts it. No separate enable button or practice step is required. After **Shake once to send**, maintain a firm grip, move gently back and forth once, then stop. Never let go of the phone. A second selection waits out the 1.2 second cooldown. **Turn off shake** stops capture and persists the opt-out. The Send button remains available. Changing direction or sensitivity restarts stabilization for the eligible selection.

**Practice shake** is optional in Settings. The practice page has no transfer target. A successful practice updates the calibration scalar only. Reset sharing defaults clears training. Denying browser permission still leaves manual Send available.

## Sample processing

[Device motion](https://developer.mozilla.org/en-US/docs/Web/API/DeviceMotionEvent) supplies acceleration in m/s² and optional rotation in degrees per second. Prefer complete finite linear samples. Otherwise subtract a gravity estimate from acceleration including gravity using an exponential 400 ms time constant. Rotate x/y by the screen angle and smooth acceleration with a 24 ms time constant. Use local monotonic intervals. Ignore missing axes, non-increasing times and stale comparable timestamps. A gap over 160 ms restarts stabilization. A screen rotation disarms. The orientation event API is informational. No magnetometer, camera tracking or absolute position is needed.

| State | Rule |
| --- | --- |
| Idle or checking | Require a foreground user action for permission. Stop on denial, unsupported context or invalidated request. |
| Stabilizing | Require at least 450 ms below 1.15 m/s² and, when present, 38 °/s. |
| Armed | Start at 65% of the peak threshold with positive jerk at least 21 m/s³. Reject prolonged low-level movement. |
| Tracking | Project samples on the starting axis. Require a forward impulse and a single braking phase, then at least 95 ms of quiet. Allow a single return impulse after braking for a deliberate shake. Require at least 100 ms since onset, 45 ms of braking, braking impulse ≥0.14 and return impulse ≥0.09. Reject continued oscillation, gross impacts, excess rotation or inconsistent direction. |
| Cooldown | One accepted event stops capture and clears the active ID. Suppress repeat input for 1,200 ms. A new job needs a fresh launch authorization. |

The recognition window is at most 550 ms with 70–410 ms active and at least five samples. Require peak ≤18 m/s², forward impulse ≥0.18, braking ratio 0.19–1.9 and alignment ≥0.78. Confidence combines peak (28%), alignment (24%), braking (22%), jerk (14%) and rotation (12%). Require ≥0.80 and all hard limits. A missing gyroscope contributes zero. Treat these as engineering heuristics pending device tuning. Raw magnitude above 24 m/s² or rotation above 420 °/s resets detection.

Low, normal and high sensitivity use provisional peak thresholds 5.3, 4.1 and 3.2 m/s² multiplied by practice peak divided by 6.2, clamped to 0.8–1.2. Relative power is peak/12 and relative speed is projected forward impulse/0.85, both capped at 1. Direction follows the dominant screen axis. Depth-dominant gestures map to up. No claim of absolute launch velocity or physical distance.

## Lifecycle, privacy and diagnostics

A 300 ms watchdog checks for no initial sample after 3.5 seconds or loss after 1.25 seconds. A capture expires after 45 seconds. Hiding, leaving, changing orientation, cancellation and replacement release listeners. A job-specific guard rechecks eligibility during capture and on launch. A hidden page cancels an unlaunched consent or automatic request. Loss of authorization stops the transfer.

Local storage `flick.sharing.v1` contains allowlisted preferences, a calibration factor and a training flag. Shake-to-send defaults on, with normal sensitivity, automatic direction and full animation. Sound, vibration and the local reduction override default off. Storage denial falls back to memory. Never store samples, file handles, an automatic pairing grant or browser permission. The paired browser receives only [bounded launch metadata](ANIMATION_SYNCHRONIZATION.md) and the existing file protocol. No motion stream leaves this page.

Use Settings or [development diagnostics](PHASE_6_REPORT.md#windows-verification) for context, permission, actual readings, frequency, recent magnitudes, state, confidence, recognition time, calibration and last result. Reading updates are throttled to about 150 ms. Confirm deliberate and ordinary movement on real phones before drawing conclusions from the synthetic tests.
