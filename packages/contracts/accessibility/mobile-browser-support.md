# Companion Chat mobile accessibility support

## Automated release matrix

The Wave 6 component suite mounts the real React components and CSS in:

| Support ID | Engine automation | Viewport | Touch | Screen reader release signoff |
| --- | --- | ---: | --- | --- |
| `android-chrome` | Playwright Chromium mobile context | 412×915 | enabled | TalkBack with current Android Chrome |
| `ios-safari` | Playwright WebKit mobile context | 390×844 | enabled | VoiceOver with current iOS Safari |

Run `npm run test:a11y`. Engine automation verifies semantic structure and axe WCAG 2.2 A/AA rules across normal/failure routes; deterministic keyboard order and visible focus; real keyboard/touch depth, answer, and Q&A handlers; all operable touch targets; 200% text reflow and clipping checks across normal, failure, offline, and recovery routes; reduced motion across normal/dynamic states; a persistent live region through retry/synchronization state updates; and focus transfer/removal of stale controls at mounted expiry.

## Real-device release gate

Browser engine emulation cannot certify speech output. Before launch, a release reviewer must record current physical-device results for both rows below. A failed or missing row blocks production accessibility signoff but does not invalidate deterministic engine checks.

| Device/OS/browser version | Assistive technology | Direct/closest/unavailable announcements | Safety/throttle/sync/expiry announcements | Focus after expiry | Result / reviewer / date |
| --- | --- | --- | --- | --- | --- |
| Current supported Android + Chrome | TalkBack | pending | pending | pending | pending |
| Current supported iPhone + Safari | VoiceOver | pending | pending | pending | pending |

The reviewer must confirm that harmful input is not spoken back, approved factual fragments are announced once, retry controls have meaningful names, and expiry moves focus to “Session ended” while stale exhibit/profile controls are absent.
