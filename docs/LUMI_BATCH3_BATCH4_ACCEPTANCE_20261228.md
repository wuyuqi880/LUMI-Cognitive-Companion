# LUMI batch 3 and batch 4 acceptance — 2026-12-28

## Scope and status
Recovered original user-confirmed batch definitions from the 2026-12-27 conversation:
- Batch 3: M1–M4 final acceptance: physical mobile testing, encrypted sync, background push.
- Batch 4: global acceptance: design consistency, interaction, performance, security and course requirements.

B7–B8 second batch is locally implemented and committed as 363c63c. This follow-up does not redefine M1–M4 or claim the external gates have passed. Work was on the existing Windows repository; isolated synthetic profiles and fixtures only, no user data changes or upload, no remote push, publication or purchase.

## Batch 3: original M1–M4
| Stage | Local implementation/acceptance | External acceptance still required |
|---|---|---|
| M1 responsive independent PWA | Production build, manifest, service worker, 320/390 px application and offline shell | Authorized HTTPS hosting (original plan Cloudflare Pages); install on real iPhone Safari, orientation and camera permissions |
| M2 offline photo/life | IndexedDB, offline cached ONNX classification and cutout, originals, journal/activities; storage estimate/persistence UI and asynchronous date capture fix | Actual iPhone camera/library permissions, memory/storage constraints, offline model availability, browser eviction and consent; no guarantee persistent storage is granted |
| M3 two-way encrypted local-first sync | Mocked pair, encryption, fail-closed wrong secret, add/edit/delete, CAS/conflicts, recovery, invalid activity rejected before request; cross-zone ICS identity tests | Authorized private Supabase project/schema, credential/device pairing, verify live reconnect/conflict, opt-in actual data; use synthetic data first |
| M4 notifications/interaction | Local while-open mobile reminders, shared reminder and desktop tray/native receipts; local dedup, defer/catch-up and retry coverage | Closed-PWA push subscription/receiver and service integration still need an authorized HTTPS/VAPID deployment and integration test; real iPhone permission and OS delivery when backgrounded, across devices. Do not claim push is delivered when closed. |

Physical mobile validation, live sync and closed-app push are blocked, not completed. No real devices, accounts, or external infrastructure were provisioned during this run. The full original plan remains in LUMI_MOBILE_PLAN_20261226.md and LUMI_PRODUCT_ROADMAP_20261227.md.

## Batch 4: UI, interaction and engineering
- Desktop 118 cognitive tests, production build/typecheck; mobile 10 tests and production build passed. Existing 2-skin × 8-page × 2-size regression plus companion/quick surfaces, immersive, privacy and productivity passed. Isolated 320/390px PWA regression covered B4–B8, offline shell and on-device model inference. See B7/B8 log.
- Fixed date inputs and checkbox overflow in compact export/import panel using flexible grid, explicit checkbox sizing and wrapping; import preview scrolls into view. Added geometry regression for 876 × 595 viewport; latest source smoke passed, evidence: apps/desktop/.lumi-test-temp/exchange-ui-1798395484679. A first retry timed out awaiting Electron debug startup; increased wait and diagnostic; subsequent source and packaged run passed (packaged evidence exchange-ui-1798395564436).
- Checked high-risk local archive/backup, wrong password, no private request in mocked cases, deletion and restore; all-day imports use independent date rather than local offset. Existing task data does not become fully encrypted by these fixes; no claim of complete security or comprehensive penetration testing. Export files are local and may contain private text and original EXIF. User controls destination.
- Packaged archive privacy checker now recognizes current LUMI.exe and explicitly permits only two bundled publicly licensed vision-model files at the expected resource paths, verifies their bytes against source, and keeps private data/secret-pattern guards. Current unpacked package: 2,137 archive entries, 8,608,394 bytes, checks passed. Pattern-based scan is not a guarantee of secret absence. Packaged B7/B8 regression passed. Packaged advanced UI smoke also passed (home chat, consent, task drafts, confirmation/cancellation, local TTS, environment simulation, vault/backup, offline block, compact privacy and chat controls); stale archive-close test selector corrected to the existing accessible button. Evidence: advanced-ui-1798395719878. Unsigned Windows NSIS installer built successfully (no install): apps/desktop/.lumi-test-temp/batch4-installer/LUMI-1.0.0-setup.exe, 261,772,303 bytes, SHA-256 4FCF04D0F2986A57AAA29C88040DAE6769754046791954D443FEC8212F30FB76. No installation on the existing profile, no signing or distribution. Clean-machine installation and model setup are pending.

## Performance and cognitive evaluation
Fresh deterministic replays (original independent evidence untouched): docs/evaluation/phase-c/batch4-regression-20261228.json and workload-stress-batch4-stress-20261228.json.
| Metric | Result | Interpretation |
|---|---:|---|
| Template NLU regression | 200/200 | Exact title/date 100/100 each; not independent user accuracy |
| Multi-turn interaction | 30/30 | Synthetic |
| Privacy routing | 49/50 | No private mock cloud calls out of 25; one public request kept local |
| Common reminders (fixed / threshold / proposed) | 60/100, 100/100, 100/100 | No superiority over threshold here |
| Workload-sensitive reminders (fixed / threshold / proposed) | 0/20, 10/20, 20/20 | Requirement-driven synthetic policy verification |
| NLU latency median / p95 | about 0.20 / 0.55 ms | Excludes UI, audio and model/network |
| Reminder decision median / p95 | about 0.02 / 0.05 ms | Same exclusions |

Prior separate independent final set: 47/50 (94%), not modified or used to retune. Existing Mandarin voice weaknesses and human microphone/real-world user testing remain; refer to phase-c/README.md for original voice evidence and limitations. No independent proof of universal fuzzy superiority, no usability-study claim. Reproduction: from apps/desktop, node --experimental-strip-types tests/evaluation/run.mjs batch4-regression-20261228 and node --experimental-strip-types tests/evaluation/workload-stress.mjs batch4-stress-20261228; use a new run ID to preserve these outputs.

## Actual course requirements audit
Read the original 8-page SCSE3103_Cognitive_Computing_Project_Instruction_ver1.0.docx (sections 4–10), not only the previous summary. Due dates: prototype/final report and presentation 21 Jan 2027. Section 4 lists eight requirement categories, not eight unrelated features.

| Section 4 requirement | Evidence and remaining work |
|---|---|
| End-to-end | Task input, extraction, fuzzy/rule recommendation/reason, explicit approval, persisted reminder; isolated workflow tests. Prepare live normal and edge case demos. |
| Cognitive component | Rule-based context logic, fuzzy priority (deadline/importance/workload), NLP and human-in-loop flow; explainable reasoning core. |
| Data/knowledge layer | Existing rulebase, labelled cases, documentation, source/notice for local vision models; verify final data permissions, provenance and limitations in report. |
| Software architecture | Existing desktop/PWA, shared sync schema, local data and cognitive workflow; update final diagrams and setup steps to actual implementation. |
| Interface | Desktop/PWA builds and responsive regression; physical-device/clean-machine acceptance outstanding. |
| Evaluation | Baselines, metrics, raw results, error cases; preserve independent evidence, do not overclaim synthetic results. Human usability/voice tests outstanding. |
| Reliability/safety | Validation, local fallback, explicit confirmation, backup, conflict and offline checks; closed-app push and real cloud failure tests outstanding. |
| Responsible AI | Explainability, human oversight, local defaults, mock privacy checks; final statement about fairness, data consent, compute dependencies, limitations and authorized AI use still required. |

Course submission gates: tagged immutable release and repository URL, executable or deployment link if applicable, final report PDF (recommended 12–18 pages), evidence package, presentation PDF/PPTX and live demonstration (recommended 10 minutes plus 5 Q&A). All members must participate. Instruction says team size 3–4, while known LUMI team has two members; verify whether lecturer granted exception rather than assume compliance. Instructor's AI-use policy must be followed; include real tools (including ChatGPT development and Gemini if used), purpose/material, verification and responsible team member in each assessed document as applicable. Do not obscure real integrations. Maintain individual contribution evidence. No release tag/publication was made in this task. Hardware ESP32 and actual speech tests are still separate final gates if included in approved design. Core prototype substantially addresses the eight categories locally; full course compliance or grade cannot be certified until final submission and demo evidence is assembled.

## Product acceptance conclusion
Second batch complete locally. Third batch local readiness checked, real-device/live service gates remain. Fourth batch local UI, interaction, regression, packaging, safety and course audit completed subject to caveats above; final deliverables, technical live acceptance and release approval remain. No further unapproved features were introduced.
