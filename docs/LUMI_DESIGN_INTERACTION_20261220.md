# LUMI Design-stage interaction follow-up — 2026-12-20

## Changes (local working tree)
- Fixed home dashboard row sizing when voice feedback opens. The environment card remains a compact content-sized first row; the task and chat rows retain their own minimum sizes.
- Added a persistent Open LUMI control and right-click menu in desktop-pet mode, plus click-to-return for the rabbit, cat and cloud.
- Centralized and guarded mode transitions; stop active Live voice on mode transition; close the pet menu and handle failed transitions.
- Preserve the previous normal panel size/position on returning from pet mode; account for small Windows frameless/DPI rounding and explicit resize.
- Existing character artwork and broad visual design retained.

## Verification
- npm run test:cognitive: 91 passed, 0 failed.
- node tests/cognitive/interaction-ui-smoke.mjs: passed on Windows Electron using an isolated profile and fake microphone.
- Environment card measured 94.116 CSS px before and while microphone-opening feedback was visible.
- Automated test verifies all three characters via context menu and direct click, persistent return control, normal panel geometry within 12 CSS px rounding, and compact viewport environment card.
- Evidence: apps/desktop/.lumi-test-temp/interaction-ui-1797776326605/ (local, temporary screenshots).
- Physical interaction, real microphone/voice output, ESP32 and full end-to-end usability still require manual validation. Automated microphone test is not a real audio recognition test.

## Design report
- Use SCSE3103 Design rubric and original Proposal; report actual deterministic fuzzy/rule implementation, PoC evidence and independent evaluation plan separately from final results.
- Sample priority calculation (2 days, importance 4/5, workload 6 hours): 68.04 / 100, High.
- Current C/D and interaction changes remain local; no GitHub push or installation performed in this follow-up.
