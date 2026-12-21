# LUMI Phase D — implementation and acceptance (2026-12-20)

Scope: local development on top of Phase C and Home chat synchronization. GitHub base remains de2db49; no push, no installation over the existing app, no access to the user's real task database or secrets. Existing home/companion design retained.

## Implemented
- D1: Explicit, local-only English/Mandarin task rename, importance, workload, reminder adjustment, deletion and date change. Validated confirmation preview, stale/expired change rejection, exact title or selected-task resolution. Existing task reasoning traces and priority recalculation retained. Delete/reminder changes require confirmation.
- D2: Voice transcription containing Mandarin characters is reviewed before submission. Manually saved conversations are encrypted using Electron safeStorage (OS-protected storage); 20 archives maximum, 200 messages per archive, review/delete, 30/90-day retention or keep until deleted. Restoring a transcript clears old model context and drafts, and does not re-execute messages. No automatic conversation archiving. Retention pruning on archive open/startup.
- D3: Local task JSON export through explicit native confirmation and file picker, including task and reasoning/reminder history and preferences. Clear all tasks requires explicit confirmation; related records cascade. Export is readable, not encrypted; deletion is logical, not secure disk erase. Chat archive, memory, and API key are separate. Existing SQLite tasks remain unencrypted at rest; SQLCipher or a separately backed-up, tested encrypted migration is pending.
- D4: Reasoning > Environment: serial picker with explicit user choice; valid NDJSON, labelled simulation, temperature/humidity/light, fuzzy membership and active rules, weighted-max discomfort score. Invalid/stale/disconnected samples do not produce live decisions. Uncalibrated LDR is not treated as measured lux for recommendations. Reported BH1750 data is not a calibration guarantee. No automatic device control. No physical device connected or calibrated during this phase.
- D5: Reasoning > Reminder demo: isolated fictional clock with normal/focus/quiet contexts; actual local decision engine, no system clock or real task/notification changes.

## Automated evidence
- npm run test:cognitive: 81 passed, 0 failed (72 existing + 9 new tests).
- npm run typecheck and Electron production build: passed.
- Electron developer-build and packaged-app isolated-profile UI smoke: passed (Home chat sync, settings, local route, fake test credential, local TTS, confirmation, compact layout, environment simulation and demo clock, encrypted archive save/list/delete and invalid input). No real account or personal data used.
- Phase C fixed synthetic dataset regression (docs/evaluation/phase-c/phase-d-regression.json): NLU end-to-end 200/200; title 100/100; date/time 100/100; multi-turn 30/30; privacy routing 49/50, zero labelled-private samples sent to mock cloud; one benign query conservatively kept local. No generalized 100% accuracy or privacy guarantee. Decision latency median 0.02ms, p95 0.05ms (local deterministic synthetic run; not overall voice/cloud latency). Reminder fixed-time baseline 60/100, threshold baseline 100/100, proposed 100/100 on this test dataset; no claim of superiority over threshold baseline.
- Windows x64 unsigned installer output: apps/desktop/.lumi-test-temp/phase-d-installer/desktop-1.0.0-setup.exe. Package scan for embedded secret patterns and private files passed on initial Phase D build. Models remain separate from installer and require local setup.

## Remaining acceptance / known limitations
- Real microphone, human Mandarin/mixed-language transcription, natural voice style and interruption, and real Gemini API/Live quota/availability need testing with a consenting user; no fabricated human accuracy or voice emotion recognition.
- Real ESP32/BH1750 sensor calibration, hardware connectivity and Phase E integration remain unverified.
- Database-at-rest encryption migration for existing original SQLite records remains pending; encrypted chat archive is not full disk/database encryption. Export intentionally plaintext with warning. Deletion is not forensic erasure. Privacy screen is conservative and cannot guarantee detection of sensitive content.
- Archive restores visible transcript only; prior model history/draft actions are not restored.
- No GitHub upload in this phase. No overwrite of existing installation. Build is unsigned.

## Final rebuild verification
- Final Windows installer (121,257,519 bytes) completed successfully, unsigned. Final package scan: 1,551 entries, secret pattern check pass, private file check pass (including encrypted archive extension).
- Final packaged UI smoke passed, including archive plaintext absence check, retention setting, preview, restore without task mutation, and delete; screenshots inspected for Environment and Saved chats. Isolated evidence: apps/desktop/.lumi-test-temp/advanced-ui-1797768632901/.


## Phase D follow-up — Reasoning recovery and Home environment visibility (2026-12-20)
- Removed the Reminder demo renderer dependency on the new preload IPC bridge; the view now runs the same pure reminder policy locally, with a guarded error state. The exact cause of the user's original disappearing window was not directly observed.
- Added a Reasoning error boundary so unexpected rendering errors remain scoped to the view, and protected task traces from stale asynchronous selection responses.
- Replaced empty task trace panels with explanatory guidance and direct Create a task / Try reminder demo actions. Dashboard Insight and calendar reasoning open Task priorities.
- Reminder demo now uses a clearly labeled fictional task, situation choices, a virtual clock and a decision explanation; it neither writes tasks nor sends real notifications.
- Home shows the shared Environment state above Today’s Focus, with temperature, humidity, light and a View details link. Unconnected, invalid or stale sensors do not display fabricated current measurements; simulation is explicitly labeled. Detailed environment controls stay in Reasoning.
- Verification: cognitive suite 81/81; production build succeeded; isolated Electron advanced smoke passed; repeated with a staged preload where reminderDemo is absent, also passed. The tests included environment synchronization/disconnection, all demo outcomes, reset, navigation, and unchanged task database. UI screenshots visually inspected. No physical sensor measurements were validated.
- Fresh unsigned Windows package: apps/desktop/.lumi-test-temp/phase-d-refined-installer/desktop-1.0.0-setup.exe. Package verification passed (secret patterns/private files absent from archive). Existing installed or running instances were not replaced. No GitHub push in this follow-up.


## Phase D3 — Data & Privacy completion (2026-12-20)
This follow-up supersedes the earlier D3 plaintext-export and pending-at-rest-encryption notes above. It does not change the scope or evidence of D1, D2, D4 or D5.

### Implementation
- Style & Settings > Privacy & Data: actual local storage counts and encryption status; Private/Smart modes; saved-chat navigation and retention; long-term memory view/edit/delete; password-protected category backup and restore; cloud activity metadata and separate clear operations.
- The app continues to use SQLite for tasks, preferences, decision traces and reminder receipts. The live SQLite image runs in memory; the durable image is encrypted using Electron safeStorage with Windows OS-protected encryption, rather than SQLCipher. Writes are persisted atomically and verified; on failure, the in-memory transaction is rolled back. Startup fails closed on missing encryption support or a corrupt vault.
- Legacy SQLite migration is read-only until an authenticated encrypted image has been written, decrypted and checked for integrity. The old file is removed only if it is unchanged and migration succeeds. Conflicting legacy/encrypted files and unclean SQLite journals are rejected. Actual user profile migration has not been executed; close all old instances before launching the new version under the same profile.
- Portable .lumibak backups use password-derived keys (scrypt with salt), AES-256-GCM authentication, random IVs, a minimum 12-character password, bounded reads and validated logical snapshots. Tasks (including related records/preferences), archived chats and memories can be backed up/restored separately. The restore is a confirmed category replacement, not a merge. No API keys or usage logs are included; invalid/corrupted/wrong-password backups do not alter the existing dataset.
- Targeted clear operations include tasks with related records, saved chats, long-term memory, current conversation, API key, and cloud activity log. Clearing activity does not reset today's request count, including across restart. Settings and record counts refresh following restore or clear.
- Private mode keeps processing local and rejects cloud requests. Smart-mode cloud sends still require appropriate consent and local screening; Live microphone streaming has separate explicit consent. Raw voice is processed temporarily, not retained for this purpose. Sensitivity detection is not a guarantee; a private mode must be selected before confidential audio is captured.
- Git and packaging exclusions updated for encrypted vaults/backups, SQLite journals and default readable export paths.

### Verification
- Cognitive suite: 91/91 passed (10 new D3 tests). Covers migration/reopen, corruption/failed-write rollback, backup tampering, wrong password, invalid restore and scoped data operations.
- Actual Windows Electron safeStorage smoke passed, last evidence: apps/desktop/.lumi-test-temp/privacy-electron-1797773103554. Validated migration/reopen, three portable backup categories, wrong-password rejection, no task plaintext/key in backup, offline routing, non-resettable counter after log clearing/restart, and scoped key removal with memory preserved. Synthetic profile only; mock cloud activity, no real API requests or credentials.
- Production build and targeted packaged Electron UI smoke passed, evidence: apps/desktop/.lumi-test-temp/privacy-ui-1797773088864. Verified privacy state, one task/chat/memory, mode selection, backup password controls, compact 876x595 layout without horizontal overflow, saved-chat navigation and count refresh, General settings; screenshots visually reviewed. Native destructive/save/open file dialogs were not manually exercised in this UI run; the underlying operations were integration-tested.
- Fresh unsigned Windows x64 installer: apps/desktop/.lumi-test-temp/phase-d3-installer/desktop-1.0.0-setup.exe (121,269,809 bytes). Package scan: 1,551 archive entries; embedded secret pattern and private file checks passed. Packaged application successfully launched in isolated profile.
- The earlier broad advanced UI test was interrupted by Chromium background audio playback and a screenshot timeout. Its prior Phase D pass remains recorded above; this is not a fresh full-suite pass. Actual microphone, cloud speech and hardware acceptance remain separate.

### Limits and release status
OS encryption protects stored files but does not defend against malicious software already running as the same Windows user, OS paging, or earlier copies of plaintext. Logical deletion and migration are not forensic erasure. Backups are portable only with their password, and old backups are not automatically deleted. No real private data or API keys were accessed, no installed app was overwritten, and no changes were pushed to GitHub.
