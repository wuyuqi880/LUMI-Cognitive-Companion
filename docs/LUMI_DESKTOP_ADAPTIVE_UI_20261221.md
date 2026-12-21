# LUMI — Desktop Companion Interaction & Adaptive Calendar
**Date:** 2026-12-21
**Scope:** Local development, no GitHub push or installer release.

## Implemented
- Desktop pet window geometry controlled by Electron main: drag, 50–180% proportional scale, eight resize edges, Ctrl+wheel, display work-area clamping, saved position/size, always-on-top toggle.
- Optional left/right edge docking; shrinks into a 28 × 76 logical-pixel native handle when cursor remains outside, restores via hover/click. Docking pauses while menus or quick panels are in use. Quiet/silent reminders do not force expansion.
- Right-click menu: Open LUMI, Quick chat, Quick reminder, Switch companion, Keyboard & accessories, Resize, Follow typing, Always on top, Auto-hide at screen edge, Movie mode, Minimize, Close.
- Quick chat reuses conversation state, local microphone and cloud consent. Quick reminder reuses existing cognitive task review, confirmation, database and reminder preferences.
- Click character portrait to detach. Native drag-out checks actual cursor position outside main window, or screen edge when maximized. Returning restores previous window geometry/maximized state.
- Three original LUMI companions and three interchangeable keyboards. Mouse and keyboard visibility independent; typing reaction toggle retained. Saved appearance preferences local. Removed partial theme-color UI; fixed lavender product palette, new Switch Keyboard panel and Settings.
- Calendar takes available vertical space; all month rows, including 42 date cells, visible. Compact day cells show task counts with task titles in selected-day details; details independently scroll. Companion pane auto-collapses in narrow calendar and can be reopened. Month navigation updates selected date.
- No cloud/privacy/rule engine behavior intentionally changed. Tests use isolated profiles, fictional data and no real cloud credentials.

## Verification
- npm run build: TypeScript node/web + Electron Vite build passed.
- npm run test:cognitive: 91/91 passed.
- interaction-ui-smoke: three characters, click/menu return, geometry, home voice layout passed.
- pet-art-smoke: nine combinations, synthetic keyboard reactions, native hook startup, movie mode, persistence passed.
- advanced-ui-smoke and privacy-ui-smoke: passed, updated expected navigation label to Settings.
- adaptive-ui-smoke: click portrait, 150% resize, accessory state, quick chat send/reply and shared history, quick reminder actual database save, both dock directions, native handle restore, keyboard persistence, normal/small/maximized calendar, manual companion expansion, 42 dates, restored maximized state and Settings passed. Final evidence: apps/desktop/.lumi-test-temp/adaptive-ui-1797818703614. At 876 × 595 CSS viewport, six rows were each about 46.8px high and 12px date typography; all month cells stayed inside the main area.

## Remaining manual acceptance
- Physical pointer drag of portrait outside the main window on Windows, physical window-edge drag resize and multi-monitor docking, physical keyboard usage in another application. Native window commands, synthetic interaction and screen-clamping logic were exercised, but these physical gestures still need user acceptance.
- No new installed EXE generated. Restart existing app to run built version. Prior unsaved active session was not forcibly terminated.
