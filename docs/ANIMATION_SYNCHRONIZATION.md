# Coordinating two screens

The [file protocol](FILE_TRANSFER_PROTOCOL.md) uses the existing authenticated, reliable, ordered v1 control channel. Every cue has a fresh envelope UUID, a matching batch `id` and a UUIDv4 `flight`. The exact JSON payload fields are below. All numeric fields are integers. Reject malformed, extra and out-of-range fields. Each control fits 1,024 bytes except the separate manifest offer.

| Operation | Fields besides op, id and flight | Handling |
| --- | --- | --- |
| THROW | direction up/right/left/down, power and speed 0–100, spin −1 or 1, kind image/video/audio/pdf/word/archive/file/bundle, count 1–10, profile full/soft/still, rtt 0–1000 ms | Sender consumes one accepted batch before callbacks and emits departure. Receiver requires the matching ready job and checks kind and count against the accepted list. |
| THROW_ACK | None | Receiver sends once, starts the receive queue and marks incoming. Sender requires the current launch ID and a live deadline. A missing ACK stops the job without sending bytes. |
| FLIGHT | elapsed 0–5000 ms | Sender sends the measured control interval and starts the original transfer engine immediately. The receiver schedules presentation once. Loss of this decorative timing update leaves the byte path intact. |

A locally approved automatic grant replaces repeated prompts. It still requires one matching READY per offer before THROW. A late, duplicate or unrelated flight ID cannot start another job. Retired IDs, deadlines and the ordered control channel bound replay. A different transfer requires fresh identifiers. Cancellations and terminal failures end the animation. The existing transfer and verification events remain authoritative.

## Time and failure

Each device uses its own performance clock. Let E be the launch control round trip, R the clamped recent heartbeat RTT, and C the receiver's interval since THROW. Estimate transit as `min(120, (E + R) / 4)` ms. Schedule arrival after `departure duration + 32 − max(C,E) − transit` ms. Negative delay starts now and shortens arrival by at most 32%. Skip a presentation more than a full landing late. Missing timing falls back to a static catch after 850 ms. The receiver's preference can reduce movement independently. Gesture-to-initiation includes the extra automatic offer exchange when applicable.

[Diagnostics](PHASE_6_REPORT.md#windows-verification) can show first frame, control RTT, launch to activation, cue processing time, scheduling result, duration, frames, estimated fps, longest interval and estimated misses against 16.67 ms. `flick:animation` events stay local. Browser tests inspect correlated flight IDs, geometry, progress and downloaded bytes. These clocks cannot establish an exact real-world gap between screens. Use an external simultaneous view for that judgment.
