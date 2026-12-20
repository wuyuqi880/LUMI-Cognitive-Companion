# LUMI — Advanced Conversational Intelligence & Privacy
Date: 2026-12-20 (local)
Branch: feat/voice-conversation-context | baseline 6c34a36 | working tree only; no push.

## Implementation
- Local-first routing: private tasks and history remain local; default Hybrid, explicit per-message consent for approved public Gemini chat, Offline blocks cloud, Online optionally enables Live. Regex privacy screening is defense in depth, not a guarantee.
- Gemini 3.5 Flash-Lite text; Gemini 3.8 Flash-Lite TTS optional; Gemini Live 1 stream (explicit raw microphone consent, 3-minute cap, interruption, no remote task mutations). Cloud use depends on project eligibility and quota.
- Windows OS encryption for Gemini key and explicit long-term memory; clear/edit memory and reset chat. Existing local task SQLite remains unchanged and is not encrypted by this phase.
- Existing Whisper/Qwen reused; Kokoro local multilingual TTS installed on D: with hash-verified runtime/model and system voice fallback. No private audio sent to cloud in push-to-talk.
- Recognize speech and prepare tasks, clarification, confirmation, contextual editing and existing Fuzzy/Rule engine; cloud function call can draft fictional tasks only; no model has direct database write permission.
- Personality, voice/pace, response length, daily app request cap, usage metadata, safe errors, local fallback; no automatic paid fallback. Key excluded from source/commits.
- Existing dashboard and desktop UI preserved; Chat and Style & Settings updated.

## Verified
- npm run typecheck — PASS.
- npm run test:cognitive — 49/49 PASS (includes 11 new AI integration tests using fake transports).
- npm run build — PASS.
- node tests/cognitive/advanced-ui-smoke.mjs — PASS (isolated profile, settings, encrypted fake credentials and memory, offline barrier, real local TTS IPC, voice draft then confirmation, Chat controls).
- Kokoro English and Mandarin WAV generation passed; sound quality requires human listening. Screenshot inspection completed for desktop chat/settings.

## Remaining acceptance
- Enter the new key directly in the password field on the local app, test the text API using a fictional greeting; do not copy the key into chats, logs or Git.
- Real cloud chat, TTS and Live microphone/interrupt tests not yet performed. Check provider's entitlement/rate limits; no billing enabled by this development.
- Voice semantic analysis uses transcript/context; signal statistics are not validated emotion detection. Local rules do not cover every possible natural-language phrasing. Text responses currently arrive as a whole rather than token streaming. No research accuracy/latency benchmarks reported by this phase.
- Keep GitHub untouched until user accepts. Existing unrelated untracked user documents were not modified.

## Follow-up: greeting routing and audio playback
- User's saved Gemini credential connection test recorded status OK (test metadata only; no key inspected).
- Fixed greeting shortcut so explicitly approved public greetings route to Gemini; unapproved greetings remain local.
- Allowed only local blob audio in renderer CSP and corrected playback fallback handling. Added local/remote reply provenance label for rule replies.
- 50/50 cognitive tests, production build, isolated Electron UI smoke all PASS. Smoke asserts actual Chromium muted WAV playback advances currentTime, not merely synthesis output.
- User needs restart, select explicit next-message cloud consent, review transcription and send. Real microphone/live and cloud TTS acceptance still pending. No GitHub upload.

## Follow-up: actual speech/chat feedback and date-first reminder
- Verified non-secret settings metadata: Hybrid, Playful, Aoede, cloud speech disabled; only real cloud connection test recorded at time of inspection, no cloud chat/TTS calls.
- Fixed date-first spoken reminder that was split incorrectly and could reach Qwen: “Remind me tomorrow, I have a party at 5pm.” now prepares one local draft for confirmation; unresolved explicit reminders are handled locally without a promise of scheduling.
- Added two tests; 52/52 cognitive tests and production build PASS. Existing user task DB not modified; prior spoken reminder not retroactively created.
- Pending UX: optional explicit session-level public chat authorization (default private), clearer local vs cloud speech selection and safe fixed-phrase preview, true TTS/Live entitlement and audio verification, broad NLU and conflict tests, full experiment/acceptance. No push.


## Phase A + Phase B — implementation and acceptance (2026-12-20)

### A — conversation and voice
- Replaced one-turn cloud consent with explicit, revocable session consent. Hybrid remains private by default. Local Whisper transcription is reviewed before any approved public text goes to Gemini. Reset, settings/key changes and session end revoke the cloud session and clear its cloud context. Private/event/reminder paths stay local; cloud receives neither the task DB nor private memory.
- Added actual SSE incremental text delivery, separated personality from Gemini voice style and voice selection, added fixed fictional phrase previews for Gemini and local Kokoro, and applied local voice ID/pace. Cloud speech remains opt-in; local/system speech fallback retained.
- Live explicitly warns that raw mic audio is streamed to Google, stays Online-only, stops after three minutes, displays both transcripts and microphone activity, clears queued playback on interruption, and links speaking/listening to pet UI. Live has no task write tools.
- Real cloud diagnostics on user's device, only synthetic fictional prompts, existing saved key used via OS-protected storage without printing it: text passed (5 incremental events; 219 chars; 5247 ms); TTS passed (339440-byte WAV; 3223 ms); Live handshake passed (3574 ms); synthetic audio round trip passed (216962 audio bytes, input/output transcription chars 24/71, completed turn). Separate interruption attempt connected but no reply audio was received within 24 s, so live barge-in is NOT real-world validated. Mock interruption protocol regression passed. Diagnostics called provider directly and are not included in in-app usage counter. No billing setting changed. No actual microphone opened during diagnostics.

### B — cognitive integration and local memory
- Improved bilingual task phrases, polite and date-first/trailing reminder commands. Wider explicit task requests use exact-source extraction (deterministic calendar pattern first, then local Qwen title extraction with source and command-wrapper checks). Dates are parsed deterministically, ambiguous data prompts clarification, drafts are not silently saved by an LLM. Confirmed tasks become contextual references for subsequent edits. Existing automatic creation preference remains separately controlled.
- Detect same deadline and approximate workload-window overlaps with pending tasks; warnings are visible before confirmation, not asserted as exact calendar conflicts. Fuzzy/Rule decision logic retained; duplicates and stale edits remain guarded.
- Local explicit remember/list/forget instructions, editable encrypted local memory, optional 30/90-day pruning with explicit user selection (default no automatic expiry). Local contextual cues improved. Existing task SQLite remains unencrypted; privacy filtering cannot guarantee identification of all sensitive language.

### Verification
- 64/64 cognitive regressions PASS (including 1 mocked Live interruption). Production typecheck/build PASS. Isolated Electron smoke PASS: protected fake credentials and memory, offline barrier, consent on/off, two real Kokoro preview outputs, muted Chromium WAV playback, confirmation before task persistence, UI controls.
- Synthetic local Qwen structured output test returned a source substring; real model can return an overly broad phrase, rejected/clarified by production validation. Not a measurement of NLU accuracy.
- Evidence under ignored .lumi-test-temp; no credential printed or copied to Git. No real task DB writes, no commit or push. Keep approved desktop appearance.
- Pending: human microphone and listening/voice-style acceptance, real continuous Live interruption acceptance, broad formal unseen-expression and privacy evaluation, baseline comparison and reporting (Phase C). Original SQLite data at rest protection is a separate migration, not done in this phase.


## Follow-up: unified Live transcript and in-page mode switching
- Removed the separate bottom Live transcript container. User and assistant transcription chunks now append to normal chat bubbles, with a per-turn cursor, ordering for delayed user transcription, interruption label and preservation when Live closes or mode changes. Live text is visual session history only; it is not automatically forwarded to the private task engine or another cloud session.
- Chat header now has Offline/Hybrid/Online and Private chat/Gemini chat selectors. Mode choices apply immediately via existing settings IPC, revoke cloud text consent and stop any Live session through the main-process settings gate. Active Live displays Live audio (cloud). Offline disables cloud text selection. Selecting Gemini requires explicit per-session approval.
- Replaced native text/Live permission prompts with themed in-app dialogs; cancel does not grant consent or start a microphone. Removed old bottom cloud checkbox, retained concise status, Live controls, AI settings and Clear chat.
- 66/66 regression tests PASS, production build PASS. Isolated Electron UI smoke PASS: switched all three modes via selectors, verified revocation and dialog cancel/confirm, inserted synthetic Live event chunks into actual renderer and verified unified feed retention; inspected normal and 876x595 viewport screenshots. No new real cloud audio request or personal data access. Real microphone re-acceptance remains with user. No commit/push.


## Follow-up: Smart Mode and simplified chat presentation
- Consolidated operating mode and public-text permission selectors into Smart Mode (legacy hybrid/online both map here) and Private Mode (offline). Settings uses the same two labels. Existing saved key, memory, task database and settings remain intact.
- Smart routes explicit task actions and private/ambiguous text locally; a conservative positive bilingual public-request rule is enforced in both conversation service and the cloud boundary. First eligible public text prompts for explicit session consent. Declining switches to Private Mode and processes that already-submitted message locally. Approved eligible text chats automatically; local voice tasks remain local and eligible speech transcription is reviewed before cloud submission. Cloud failure falls back locally. Screening is heuristic, not guaranteed anonymity; uncertain cases may be routed locally even when non-sensitive.
- Live can be started directly from Smart Mode using independent compact button adjacent to composer; offline blocks it in main process, and raw microphone consent remains separate and explicitly identifies Google. Live remains unsuitable for private requests. No automatic cloud or microphone activation.
- Removed repeated model/vendor names from normal chat bubbles, including streaming/transcript labels. Model provenance remains internal; configuration, provider disclosure and activity metadata remain in AI settings and project documentation. Generic live interruption/failure and cloud-consent status remain visible.
- 68/68 automated regressions PASS, build PASS, isolated Electron UI smoke PASS (Smart/Private switching, first-use consent decline -> local greeting, local task draft/cancel, Live permission cancel, synthetic unified timeline without model labels, normal + 876x595 layout). No new real cloud calls or microphone session during these tests; actual provider quality and real Live interaction need human re-acceptance. No commit/push.
