# Departure and landing

The [gesture](MOTION_GESTURE_ARCHITECTURE.md) drives a visual illusion. Devices cannot infer each other's actual placement. In automatic direction, manual input defaults to up. Position overrides describe the destination relative to the sender.

| Sender exits | Receiver enters | Travel |
| --- | --- | --- |
| Top | Bottom | Up |
| Right | Left | Right |
| Left | Right | Left |
| Bottom | Top | Down |

`throw-ui.mjs` draws a themed card with an inline SVG, file type, total size and isolated name. Images, video, audio, PDF, Word and archives use different symbols. Unknown files use a plain sheet. A bundle stacks sheets with a count. No peer HTML, content preview or image decoder is needed.

## Motion model

- During recognition the card pulls back slightly. On launch measure the rectangle once. The distance to clear the relevant viewport edge includes the entire card plus 90 CSS pixels. Use a fixed-position overlay during flight and restore layout at rest.
- `flight.mjs` evaluates a normalized pose from elapsed time in each animation frame. Departure takes `round(360 − 0.98 × speed + mass)` ms. Arrival takes `round(513 − 0.58 × speed + mass)` ms before lateness adjustment. Speed is 0–100. Mass adds 32 ms for a bundle or 16 ms for video. These visual weights avoid unrealistic delays proportional to file size.
- The first 18% winds up. The remaining fraction k accelerates as `k²(0.8 + 0.2k)` with a short opposing pull. The arc, perspective tilt, scale and fading shadow imply lift. Spin carries a signed lean from 10 to 26 degrees across the boundary. Horizontal gestures override spin to agree with their direction.
- The receiver glides from outside the opposite edge. Over 57% of arrival the remaining distance follows `0.8z² + 0.2z` as z falls to zero. A bounded damped spring `exp(−4.8s) sin(10s) (1−s)` drives overshoot, compression and residual rotation over the remaining fraction s. The impact ring decays and the card settles centered.
- Subtle motion reduces arc and tilt. Local or OS reduced motion, no animation, a hidden page, unavailable frame scheduling or an obsolete timing cue can use a static result. No continuous trail, blur filter or particle layer was needed. The moving shadow, bundle stack and impact ring give depth with a single moving card. No third-party animation runtime.
- Cancellation clears timers and transforms. A different job releases the last visual reference. Landing is independent of confirmation. Only verified completion can play success.

## Feedback and access

Status messages and native progress remain independent of the decorative surface. Use Send at any sensitivity. Set Animation to No animation for a static transfer. Optional short Web Audio sweeps use a user-activated audio context. A tap may be needed on each device. Optional [vibration](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/vibrate) depends on device support and policy. Neither haptics nor audio is required. Page exit closes feedback. Check actual quality in the [physical review](PHASE_6_REPORT.md#phone-and-laptop).
