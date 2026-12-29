# UI and UX guidelines

**Design direction for Phase 2 onward.** No interface or browser behavior was implemented in Phase 0. The proposed screens are states within a small set of Django pages. These names describe user tasks and do not reserve routes.

## Identity and layout

Use the Flick Share wordmark with **Select. Shake. Share.** on the home page. A simple pair of offset file shapes can suggest movement between two devices. Repeat that motif in the connection indicator, with a text label for every state. Keep attention on the selected files and the next decision.

- Start with one column, 16 px page padding and a 4/8 px spacing scale. Keep the primary action within thumb reach without hiding content, keyboard focus or device safe areas. Aim for touch targets at least 44 × 44 CSS pixels.
- On wider screens, put the QR invitation beside the code and instructions. During transfer, give the file list the larger column and keep peer identity, status and actions together. Use whitespace and dividers before adding cards.
- Prefer a system sans-serif stack, a 16 px body with roughly 1.5 line height and short, prominent headings. Use tabular numerals for codes and byte counts. Wrap long labels safely and preserve file extensions. Do not load external fonts by default.
- Use brief transitions to explain a state change. Honor reduced motion by removing movement and retaining visible status text. Avoid decorative animation loops, simulated progress, gradients that obscure text, glass panels, invented metrics and testimonials.

## Color and accessibility

Use `#F8FAFC` for light surfaces and `#0F172A` for dark surfaces. Reserve primary `#6366F1` and violet `#8B5CF6` for brand accents. Keep `#22C55E` and `#EF4444` as supporting status colors. Pair meaning with words and icons.

| Use | Proposed foreground / background | Calculated contrast |
| --- | --- | --- |
| Primary action | `#FFFFFF` / `#4338CA` | 7.90 to 1 |
| Light body | `#0F172A` / `#F8FAFC` | 17.06 to 1 |
| Dark link | `#C7D2FE` / `#0F172A` | 11.97 to 1 |
| Light success / error text | `#166534` or `#B91C1C` / `#F8FAFC` | 6.81 or 6.18 to 1 |
| Dark success / error text | `#86EFAC` or `#FCA5A5` / `#0F172A` | 12.71 or 9.41 to 1 |

These are relative luminance calculations for solid sRGB pairs. White on `#6366F1` measures about 4.47 to 1. Use the darker indigo above for normal white button text. Target [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/) with at least 4.5 to 1 for normal text and 3 to 1 for large text and necessary non-text controls. Verify final themes, focus rings and interaction states in browsers.

## Screen and state inventory

| Screen | Experience and exit |
| --- | --- |
| 1. Home | Give **Send Files** and **Receive Files** equal clarity. Explain the two-device requirement in one line. Keep secondary links quiet. |
| 2. Send | Offer manual code entry with paste and clear validation. Explain how to open the QR invitation using the phone camera. |
| 3. Receive | Display a scannable high-contrast QR with quiet space, readable manual code, time remaining and an end-session control. Replace expired invitations only on request. |
| 4. Pairing | Distinguish waiting, joining and establishing a connection. Provide a way back, a generic invalid-code message and a retry time when limited. |
| 5. Connected | Show the peer's device label, actual readiness and **Disconnect**. Disable sending while the channel is unavailable and explain why. |
| 6. Selection | Provide a native file picker and desktop drop area. Show names, size, type, remove buttons, count and total. Explain unsupported selections individually. |
| 7. Shake instructions | A deliberate **Enable shake** action explains permission and foreground use. Indicate armed state and **Turn off**. Keep **Send** available when eligible. |
| 8. Incoming offer | Present the peer label, file list, total and explicit **Accept** and **Decline** actions. Never preselect acceptance. Show a safe timeout result. |
| 9. Progress | Show current file, batch progress, measured speed, ETA when stable, verification stage and **Cancel**. Explain waiting for the other device. |
| 10. Completed | Show verified results per file, **Save** on the receiver, **Send more** if still connected, and **Disconnect**. Distinguish received from saved. |
| 11. Failure | Identify what stopped, what remains available and what to do next. Example copy is “Connection lost. Keep both tabs open and pair again.” Separate rejection and cancellation from errors. |
| 12. History | Explain local scope, opt-in and the empty state. Show direction, time, name, size and outcome. Confirm clear history and explain that downloaded files remain. |
| 13. Settings | Offer System, Light and Dark, device label, motion preference, sensitivity and history controls. A saved preference must never silently arm motion. |
| 14. Help | Cover expired invites, denied motion, network restrictions, file limits, foreground use, privacy and retrying safely. |

## Interaction checks

Use semantic buttons, labels, headings and a logical tab order. Keep focus visible and move it to important state headings or error summaries when appropriate. Return focus after dialogs. Make dismissal safe and keyboard accessible. Associate errors with fields. Announce meaningful milestones through a live region and give progress elements accessible names. Avoid announcing every chunk or countdown tick.

Test narrow screens, zoom, landscape, touch, keyboard-only use, screen readers, reduced motion and all themes. Use native selection as the drag alternative and manual Send as the gesture alternative. During UI-only work, label unavailable actions and keep demonstrations separate from live connection and success indicators.
