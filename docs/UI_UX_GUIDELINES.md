# UI and UX guidelines

**Phase 6 · 30 December 2026.** Lead with Send and Receive. On connection remove the setup fields, duplicate device cards, technical panel and troubleshooting links. Keep a peer label, the current action, progress, recovery and Disconnect. Show diagnostics only in the development view or Settings.

Provide status text and native progress independent of animation. Never announce every chunk. Keep Cancel available through verification, use 100% only after the completion handshake and distinguish a browser save request from a disk write. Names use isolated text. History remains off.

Keep technical connection tests and round-trip measurements inside the development view. Announce acknowledgement only on a matched reply. Never display addresses, tokens, SDP, candidates or speculative throughput there.

## Implemented design system

The two-tone Flick Share wordmark uses a locally drawn paper plane with two trailing strokes. The same icon is the favicon. The home illustration carries files from a phone to a laptop. The receiver and motion screens use separate small illustrations. All assets are local SVGs with no font requests or tracking.

- The Tailwind v4 theme in `assets/css/input.css` defines a local Inter, Segoe UI and system font stack, 24 px panel corners, 14 px control corners and 48 px control height at the default root size. Icon buttons are 44 px. The standard icon is 20 px. Visible focus uses a 3 px outline with offset. Use the existing utility spacing scale and shared shell before adding bespoke dimensions.
- The maximum shell width is 1,136 px. Task pages are capped at 688 px with 16 px minimum gutters. At 48 rem the home and receive views switch to two columns. Below 61 rem the main navigation becomes a fixed bottom bar with Home, Send, Receive, History and More. More opens a native dialog for Settings and Help. Reserve space for the bar and device safe area. On short screens content scrolls vertically.
- Use one h1 per page and concise subheadings. The home headline scales from 36 px on small phones to 77.6 px on large screens. Task headings range from 32 to 42.4 px. Names wrap in isolated text spans. Controls and labels must remain readable at narrow widths and zoom.
- `assets/css/pages.css` covers home, selection, settings, history, help and preview layouts. Micro-interactions use short transitions. Reduced motion removes transitions and animations.

## Color and accessibility

Semantic CSS variables feed Tailwind utility colors and component styles. The light palette uses a cool background and stronger indigo for legibility. Dark colors preserve the same hierarchy. The local `theme.js` runs before CSS to apply the chosen Light, Dark or System preference. System follows OS changes. Native radio groups in Settings and the header dialog stay synchronized. If saving fails, the current page still changes and a message explains the limitation.

| Tokens | Light | Dark |
| --- | --- | --- |
| Page / surface / raised | `#F8F9FF` / `#FFFFFF` / `#FFFFFF` | `#0F1427` / `#181F36` / `#212941` |
| Ink / secondary / muted | `#171933` / `#505773` / `#626886` | `#F4F5FF` / `#C1C7E0` / `#AEB6D5` |
| Line / input border | `#E1E3F0` / `#858BA5` | `#343C58` / `#818AA8` |
| Primary / text on primary | `#5645DD` / `#FFFFFF` | `#AFA6FF` / `#161334` |
| Secondary action / accent text / focus | `#FFFFFF` / `#5240D5` / `#4138C3` | `#222942` / `#B6AFFF` / `#D7D2FF` |
| Success / warning / error text | `#126340` / `#814506` / `#AD283B` | `#8DE9BF` / `#FFDA92` / `#FFACB8` |
| Disabled ink / background | `#666C82` / `#EEF0F7` | `#B0B6CE` / `#303750` |

Solid-color relative luminance checks gave primary button text contrast of 6.38 to 1 in light mode and 8.26 to 1 in dark mode. Body text on the page measured 16.34 and 16.83 to 1. The lowest checked text pairs, including disabled controls, were 4.57 and 5.83 to 1. Target [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/). These calculations and keyboard checks do not constitute a formal audit.

## Reusable components

Under `templates/components/`, `header`, `footer`, `brand`, `navigation` and `nav_link` provide orientation. `icon` reads the local symbol sprite. `action` renders a link, a dialog opener or a disabled example. Native buttons use the shared `icon-button` style. `dialog_heading` includes a labeled close action. `theme_switcher` is a native radio fieldset. `page_title`, `note`, `empty`, `error` and the shared status style communicate state in words. The base layout has a live notification region for selection feedback.

`file_picker` and `file` support local selection. `code_entry` provides the explicitly unsubmitted manual input. `device`, `shake`, `sensitivity`, `sample_files`, `progress` and `history_item` represent planned flows. Display examples only in the labeled preview. Keep the actual History page empty until a later phase implements opt-in persistence.

## Screen and state inventory

**Target behavior.** Send offers selected files and Settings supports appearance. Receive creates an invitation. Send starts with connection options. File selection becomes available once the receiver approves and the file channel is ready. The preview route offers example states without any connection, real progress or saved results.

| Screen | Experience and exit |
| --- | --- |
| 1. Home | Give **Send Files** and **Receive Files** equal clarity. Explain the two-device requirement in one line. Keep secondary links quiet. |
| 2. Send | Start with Connect Device and Scan QR code. Allow nearby discovery or a pasted code with clear validation. Hide selection while waiting for approval or reconnecting. Ask before opening the camera. Distinguish automatic live scanning from capturing and confirming one photo. Keep the decline and image selection options visible. |
| 3. Receive | Display a scannable high-contrast QR with quiet space, readable manual code, time remaining and an end-session control. Replace expired invitations only on request. |
| 4. Pairing | Distinguish waiting, joining and establishing a connection. Provide a way back, a generic invalid-code message and a retry time when limited. |
| 5. Connected | Show the peer's device label, actual readiness and **Disconnect**. Disable sending while the channel is unavailable and explain why. |
| 6. Selection | Enable the native file picker and drop area only on a ready connection. Show names, sizes, types, remove buttons, count and total. Lock the selection during transfer. After verification keep the receipt, clear the selection and make Browse files available for the next batch. |
| 7. Shake instructions | A valid selection prepares motion automatically for an eligible paired sender. Show **Shake once to send**, platform permission guidance, **Turn off shake** and the alternative **Send** action. Practice lives in Settings only. |
| 8. Incoming offer | In review mode focus the offer title, show the sender, names, types and sizes, then Accept files or Reject. With an explicit automatic grant, show progress without another prompt. |
| 9. Progress | Show current file, batch progress, measured speed, ETA when stable, verification stage and **Cancel**. Explain waiting for the other device. |
| 10. Completed | Show verified results per file, **Save** on the receiver, **Send more** if still connected, and **Disconnect**. Distinguish received from saved. |
| 11. Failure | Identify what stopped, what remains available and what to do next. Example copy is “Connection lost. Keep both tabs open and pair again.” Separate rejection and cancellation from errors. |
| 12. History | Explain local scope, opt-in and the empty state. Show direction, time, name, size and outcome. Confirm clear history and explain that downloaded files remain. |
| 13. Settings | Offer System, Light and Dark, device label, motion preference, sensitivity and history controls. A saved preference must never silently arm motion. |
| 14. Help | Cover expired invites, denied motion, network restrictions, file limits, foreground use, privacy and retrying safely. |

## Temporary pairing

Use editable device labels and coarse device categories. Render untrusted names as isolated text. On Receive, show a private, high-contrast QR with quiet zone, six digits, copy feedback and the remaining time. Hide both invitation methods on claim. Show the joining name, self-report warning and distinct Accept and Reject actions. On Send, keep the existing selection during entry and polling. Use an explicit request even when a link was scanned. On refresh recover membership, never redisplay the original invitation secrets.

Announce state transitions through the shared toast and live status heading. The countdown is a timer, avoiding repeated live announcements. Waiting pulses and brief entrances follow actual state and respect reduced motion. Both sides show device names and categories, paired status, actual peer and transfer readiness and Disconnect. Present expiry, rejection, errors and retry explicitly.

## Throw and catch

[Flight cards](ANIMATION_PHYSICS.md) use light and dark theme tokens, a file symbol, an isolated label and total size. Show one stack per bundle. Manual controls stay reachable on permission denial. Honor reduced motion. Announce readiness and verification separately. Preserve **Missing a download?** for blocked browser saves. See the [physical review](PHASE_6_REPORT.md#phone-and-laptop).

## Interaction checks

Use semantic buttons, labels, headings and a logical tab order. Keep focus visible and move it to important state headings or error summaries when appropriate. Return focus after dialogs. Make dismissal safe and keyboard accessible. Associate errors with fields. Announce meaningful milestones through a live region and give progress elements accessible names. Avoid announcing every chunk or countdown tick.

Test narrow screens, zoom, landscape, touch, keyboard-only use, screen readers, reduced motion and all themes. Use native selection as the drag alternative and manual Send as the gesture alternative. During UI-only work, label unavailable actions and keep demonstrations separate from live connection and success indicators.
