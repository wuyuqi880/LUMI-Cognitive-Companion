# LUMI companion collection and interaction refinement — 21 December 2026

## Implemented
- Original matte 2.5D artwork: Bunny Bot, Star Cat and Mochi Cloud, based on the established LUMI character designs.
- Independently selectable keyboards: Lavender Cream, Matcha Milk and Midnight Blue; matching mouse and nine combinations. The panel, thumbnails and desktop pet share artwork and choices.
- Reuses the bundled KuroCat state, keycap geometry, paw animation and native keyboard relay instead of replacing the motion engine. KuroCat attribution and original MIT license remain in THIRD_PARTY_NOTICES.md.
- Local Windows scan-code relay and focused-pet DOM keyboard handling; repeat deduplication and release. Follow typing is enabled by default, can be changed from Characters or the pet context menu, and is saved locally.
- The hook only runs in pet mode with Follow typing enabled; stop on return or disable. A parent-process watchdog exits the helper if Electron terminates. No typed text history is collected or uploaded; upstream floating letter badges are suppressed.
- Click pet, Open LUMI button, right-click menu or focused Escape returns to the panel. Movie mode retains glasses and popcorn.
- Retained compact homepage environment card during microphone transitions and restored previous panel geometry.

## Verification
- TypeScript and Electron production build: PASS.
- Cognitive regression suite: 91/91 PASS.
- Interaction UI smoke: PASS, including three pet appearances, right-click and single-click return, persistent return control, geometry, compact home card during microphone opening and minimum-window layout.
- Companion smoke: PASS, all nine combinations; confirmed native Windows hook startup; simulated key presses, repeat filtering, releases, appearance persistence, Follow typing off/on and focused keyboard handling, and movie mode.
- Final visual evidence: apps/desktop/.lumi-test-temp/pet-art-1797816274019/ (isolated test profile, screenshots only to be used as appropriate; do not commit the test profiles).
- Prior interaction evidence: apps/desktop/.lumi-test-temp/interaction-ui-1797816027996/.

## Limitations
- Artwork is a lightweight 2.5D Canvas rendering, not a mesh-based 3D model.
- Native hook startup and automated animation are verified, but physical typing in a second foreground application needs manual user acceptance. No real user keystrokes were injected for testing.
- Source and local production build updated; no GitHub push and no new Windows installer in this stage. Restart an older running development instance to see the new build.
