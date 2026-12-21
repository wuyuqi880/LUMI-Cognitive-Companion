# Desktop interaction polish — 21 December 2026
## Changes
- Quick Chat and New Task now use the same rounded lavender floating window chrome, aligned title controls and compact form spacing. The task editor is rendered directly rather than nested in an overlay; the main-window task editor shares the same form.
- Both floating windows support dragging their title bar and resizing on all eight edges/corners, have independent minimum sizes and remember their own bounds.
- Importance and reminder intervals use a custom accessible combobox with keyboard navigation, a lavender selection and a popup that adapts to nearby viewport edges.
- Pet dragging consumes native screen coordinates only on pointer movement with the left button held. Dock preview enters near the screen edge (approximately 16% of pet width, clamped 20–54 DIP, or 20% overlap) with a separate return threshold. Holding the mouse allows left/right preview transitions and restoration; release commits the dock. Hover does not expand. The tab displays a chevron only, 16 × 54 DIP; Windows enforces a 32 DIP native window minimum.
- Dragging and resizing do not change the chat, task, cognitive engine or privacy settings. Existing working-tree changes preserved; no GitHub push.

## Verification
- npm run build — TypeScript + main/preload/renderer build passed.
- npm run test:cognitive — 91 passed, 0 failed.
- node --experimental-strip-types --test tests/cognitive/pet-geometry.test.ts — 4 passed, 0 failed (edge entry, hysteresis, negative-coordinate display, independent resizing).
- node tests/cognitive/adaptive-ui-smoke.mjs — passed on the Windows laptop with isolated test profile; verified actual renderer pointer hit targets (CDP), Quick Chat send/local response, window move and resize, themed dropdown selection, task review/confirm/save, remembered task window dimensions, preview across both sides in the same gesture, click/drag recovery, no hover expansion, 16 DIP visible tab, and calendar layout.
- Evidence: apps/desktop/.lumi-test-temp/adaptive-ui-1797822170760 (screenshots kept local).
- Physical mouse feel and real multi-monitor/DPI use still need user acceptance: CDP verifies UI gesture dispatch and an isolated native window, but does not reposition the physical mouse. The date-time picker remains the native platform widget; other specified task selects are themed.

## Follow-up: drag capture and composite layout
- Disabled legacy global hover tracking and canvas drag capture in the LUMI host; retained typing reactions. Root pointer capture is released on pointerup, cancellation, blur, or a zero-button move. Removed native cursor polling.
- Centered the toolbar and artwork as a single responsive pet, increased edge and corner resize hit targets, and inset the dock tab border to prevent clipping.
- Rebuilt successfully; 91 cognitive tests, 4 geometry tests, adaptive UI smoke and all nine character/keyboard combinations passed. CDP verifies event handling, not physical mouse feel. Real microphone/keyboard and multi-monitor acceptance still need manual checks.
