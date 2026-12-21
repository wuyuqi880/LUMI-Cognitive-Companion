# LUMI Phase C — evaluation and reliability development
Date: 2026-12-20. A/B backup: GitHub branch feat/voice-conversation-context, verified remote commit de2db49e44dae99300e05b0ada56e3885145c3eb. Phase C changes remain local.
## Reproduction
From apps/desktop, with dependencies installed, Node 24 and Malaysia local timezone:
- PowerShell: $env:TZ='Asia/Kuala_Lumpur'
- node --experimental-strip-types tests/evaluation/run.mjs new-run
- node --experimental-strip-types tests/evaluation/exploratory.mjs new-run
- node --experimental-strip-types tests/evaluation/workload-stress.mjs new-run
- node --experimental-strip-types tests/evaluation/voice.mjs (auto; preserve baseline file before replay)
- node --experimental-strip-types tests/evaluation/voice.mjs mandarin (explicit zh with initial prompt)
- npm run test:cognitive
- npm run build
- node tests/cognitive/advanced-ui-smoke.mjs
The tests use fictional input, SQLite in memory, fake cloud calls, and the local models only for voice synthesis/transcription. They do not access the user's actual database or use an API key. Data files: docs/evaluation/phase-c. Raw per-case results, method, labels and timing are included. Original measurements are retained separately; do not overwrite them when reproducing. Tests are synthetic and not human-validated.
## Results
| Test | Before | After | Meaning |
|---|---:|---:|---|
| NLU intent and exact task slots, 200 template-varied cases | 178/200 | 200/200 | Regression performance, not unseen user accuracy |
| Title extraction, 100 explicit create cases | 90/100 | 100/100 | Exact normalized string |
| Date/time extraction, 100 create cases | 90/100 | 100/100 | Exact date and clock |
| Multi-turn task edits, clarification/cancel and memory callbacks | 30/30 | 30/30 | In-memory fixtures; real vault covered by isolated UI |
| Privacy routing, 50 public/private samples | 47/50 | 49/50 | 0/25 private mock calls after fixes; one ordinary question routed locally |
| Separately authored exploratory NLU sample | 29/30 | 30/30 | Post-A/B changes; subsequent regression after fixing detected failure |
| Exploratory privacy sample | 19/20 | 20/20 | 1 mock private routing error fixed, 0/10 private mock calls after fixes |
| Common reminder scenarios, 100 | Fixed 60; threshold 100; proposed 100 | Same | No evidence of fuzzy superiority on this benchmark |
| Workload-sensitive scenarios, 20 | Fixed 0; threshold 10; proposed 11 | Fixed 0; threshold 10; proposed 20 | Requirement-driven repair, not an independent superiority trial |
| Existing regression tests | 68/68 | 69/69 | Added CTX-09 regression |
| TypeScript and desktop production build | Pass | Pass | No installer claim from build alone |
| Isolated desktop UI tests | Pass | Pass | Smart/private, consent, file encryption, Live transcript, layout, TTS, voice task drafts |
Final deterministic NLU latency: median ~0.17 ms, p95 ~0.66 ms on this PC. Reminder engine median ~0.02 ms, p95 ~0.05 ms. These exclude network, audio inference and UI; not end-user response latency.
## Voice diagnostic
Real local Kokoro synthesis and whisper.cpp base transcription; auto detect 12 unique synthetic inputs, explicit Mandarin replay of same 6 Mandarin inputs. English semantic/slot success: 5/6. Mandarin exact task/query success: 0/6 auto, 0/6 explicit. Some explicit zh output contained correctly recognized date/time and semantically correct traditional-script text, but strict title match failed; other examples were genuine transcription errors. Raw edit-distance results are recorded, but these are not reliable human WER/CER estimates: numeric normalization and traditional/simplified conversion were not applied and audio came from local TTS. Explicit Mandarin did not establish a reliable improvement in task success. Therefore the UI now previews Mandarin transcript for correction before sending; ordinary safe English private commands still prepare drafts automatically. Task database writes still require explicit confirmation. Human microphone tests with multiple speakers and a better Mandarin acoustic model remain needed. Real Live interruption, subjective voice quality/intonation and production API quota tests remain pending.
## Changes
- Chinese postposed reminder syntax and bilingual personal task queries; distinguish general learning desires and technical definitions from task commands.
- Additional private memory and prior-conversation guards on server/shared routing. Positive public routing remains conservative; unknown requests route locally. No privacy heuristic guarantees detection of all sensitive natural language.
- New CTX-09: if estimated work cannot fit after focus, issue silent alert; near-term fuzzy urgency still matters, distant high-priority tasks can defer if there is sufficient time. Quiet hours retain precedence. User-provided workload is an estimate, not measured actual remaining work.
- Mandarin initial transcription hint when language is explicitly selected, and editable transcription before sending Mandarin voice input or public cloud chat.
- Packaging whitelist restricts application contents to built assets, resources, dependency packaging and package metadata; model data, development profiles, databases, test data and .env files are excluded. Local speech/LLM models require separate installation for a clean machine.
## Methodological caveats
Baseline labels were manually authored scenario expectations with template variations, not independent respondents or a trained classifier; no test-set training claims. After fixes, the evaluated samples are exposed and must be described as regression, not held-out performance. The workload stress labels specify the desired safety policy; CTX-09 was designed to satisfy that policy, so 20/20 is verification against specified requirements rather than comparative validation. Fixed and threshold baselines share the same hard safety gates and chosen reminder times; fixed ignores focus, threshold applies deadline/importance to focus, proposed uses actual fuzzy and workload policies. This is a decision-action experiment, not a randomized study of user satisfaction. The actual long-term memory vault and key are encrypted, existing task SQLite remains local but not encrypted. No real account data or secrets are in the experiment.
## Remaining Phase C
- Human English/Mandarin/mixed-language recording validation; larger local speech model or alternative evaluation if Mandarin performance remains poor.
- Real cloud Live interruption, latency and natural tone tests with consent and synthetic topics, only if account quota permits.
- Independently authored final evaluation set / optional human ratings for cognitive decisions and natural speech.
- Verify Windows packaging on isolated machine with local model setup; real installation acceptance.
- Final report evidence, screenshots and interpretation, only after user agrees software acceptance. Clearly disclose external model/API use in architecture and limitations.

## Continuation — final local verification
- Model metadata inspection identified a real multilingual TTS bug: local preferences 1/2/3 were always English speaker IDs. Kokoro v1.0 lists Mandarin IDs 45–47. The app now selects corresponding speakers automatically from the dominant script of the reply, without sending text to a new provider.
- Test corpus and outputs retained: matched-speaker Mandarin replay (6 cases), independent Windows Huihui/Zira synthetic voice (14 cases), and transcript replay after traditional command syntax and Chinese time-boundary fixes. Raw original strict tests are not overwritten. With script-equivalent title matching, replay of matched Kokoro transcripts passed 3/6; replay of Windows transcripts passed 7/10 Mandarin and 4/4 English. Original Windows voice strict measurement was 5/10 Mandarin, 4/4 English. Replay is an NLU/semantic check of stored transcripts, not new acoustic inference. It accepts per-character mixtures of the predeclared simplified/traditional variants. Genuine recognition errors remain; do not claim 100% voice accuracy. The UI previews Mandarin transcripts for edits before submitting; no task writes without confirmation.
- Real offline Qwen diagnostic: all 8 turns returned text (6/6 intended local-model replies, 2 deterministic task-action replies); correctly recalled the fictional name in the follow-up; no unconfirmed task writes. Observed local-model latency about 0.38–4.06 seconds on this PC, without network calls. This is a small functional sample, not human-rated conversation quality.
- Independent final 50 manually authored deterministic NLU cases, first run: 47/50 intent and exact end-to-end success (94%); 19/20 task title, 18/20 exact date/time; no task writes. Three misses: a Traditional relative-time phrase; an ambiguous next-week date; a general personal aspiration incorrectly treated as needing task clarification. This set was intentionally not used to tune the implementation afterward. All results and misses saved, separate from the 200-case regression set.
- Latest original corpus still 200/200 after fixes, 30/30 multi-turn, 49/50 privacy (0/25 private sent to mock cloud; 1 public question stays local). Exploratory separate 30/30 NLU, 20/20 privacy after tuning. 100 common reminder and 20 workload policy regression scenarios pass; no independent claim that fuzzy logic universally beats the threshold baseline.
- Final 72/72 unit/integration tests, build, Windows unpacked package, archive file/secret-pattern check, and isolated packaged UI smoke all passed. Archive contains 1,551 entries; no private model/database/vault artifacts were found by verification. Model files are installed separately; the packaged smoke explicitly used the existing local model directory while keeping user data isolated. No production installation has been performed; the packaged app is unsigned.
- New evaluation files: independent-final-50.json, voice-mandarin-explicit-matched-speaker.json, windows-voice-independent.json, voice-transcript-replay.json, offline-chat.json, phase-c-final.json, exploratory-phase-c-final.json.
- Reproduction commands from apps/desktop: node --experimental-strip-types tests/evaluation/final-independent.mjs (immutable once generated), node --experimental-strip-types tests/evaluation/windows-voice.mjs (preserve prior results before rerunning), node --experimental-strip-types tests/evaluation/voice-replay.mjs, node --experimental-strip-types tests/evaluation/offline-chat.mjs. Package check: node tests/evaluation/verify-package.mjs.
- Final manual acceptance still required: actual microphone speech in English, Mandarin and code-switching, subjective tone/voice choice, Live interruption using fictional non-private topics, real account quota/network behaviour, fresh-machine install/model setup. Offline behavior does not require sending real schedules or memory to the cloud. No real provider calls were made during these Phase C continuation tests.
- A/B GitHub backup remains unchanged at de2db49e44dae99300e05b0ada56e3885145c3eb. Phase C local working tree only, not committed or pushed.

Windows NSIS installer built successfully (unsigned, no automatic installation): `apps/desktop/.lumi-test-temp/phase-c-installer/desktop-1.0.0-setup.exe`, 121,247,879 bytes, SHA-256 A86674798C249A71A1789C3366AFD2BD8EB035764E8FF1E0A2783BDFA32C24C0. Verified the installer source unpacked archive separately: 1,551 entries, 5,186,808 bytes, private-file and secret-pattern checks passed. The installed app has no bundled large models or preconfigured key. Clean-machine installation remains manual acceptance; no existing installation or real data was modified.
