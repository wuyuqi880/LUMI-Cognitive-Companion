# LUMI product roadmap - approved 2026-12-27

Goal: a private, reliable, explainable study/work companion. Retain the existing cognitive engine, desktop pet, scheduling, photo memories and journal. Keep academic deliverables separate from optional product growth. Do not redefine M1-M4: see LUMI_MOBILE_PLAN_20261226.md and LUMI_U7_M1_M4_20261227.md.

## P0 - foundation (B1-B3)
| ID | Feature | Incremental implementation | Acceptance |
|---|---|---|---|
| B1 | True desktop/mobile sync | Version the encrypted record schema; bridge desktop water records first, then tasks/reminder IDs, habits and focus history. Implement migration/backup, offline outbox, tombstones, conflict UI for simultaneous edits, local-only default, opt-in background sync. Existing photos/journals/shared reminders are already connected to the manual protocol. Use fake REST before real credentials. | Two isolated clients create/edit/delete offline then reconnect, no duplicate or lost data, failed passphrase cannot upload, restore works, live test on Windows and iPhone after authorization. |
| B2 | First-run and install | Guided welcome: local-only by default, choose theme/pet, optional notification, local models with size/disk check, skip settings, demo data separate. Produce Windows installer and PWA install guidance; test clean Windows profile, no developer tools required. | Fresh machine reaches first task and reminder, offline model missing explains recovery, update preserves settings/data. HTTPS deployment, signing and distribution only after user approval. |
| B3 | Reliable reminders | Extend existing local decision engine: durable due queue, delivery receipts, retries, catch-up, snooze, quiet hours and focus/movie suppression; reconcile on Windows tray/background start. Mobile while-open fallback plus optional service worker Web Push through HTTPS, with opt-in device authorization and minimal payload. | Deduplication across restart, sleep/wake, time change and offline reconnect; explain why delivered/delayed. Real iPhone closed-app push only when installed, granted and tested; cannot guarantee OS delivery. |

## P1 - daily utility and retention (B4-B6)
| ID | Feature | Incremental implementation | Acceptance |
|---|---|---|---|
| B4 | Smart daily plan | Home Today plan: derive available time slots from tasks/calendar, deadline, workload, fuzzy priority, preferences, breaks and fixed appointments. Show top 3 priorities, proposed blocks and reasons, user can edit/reject/confirm atomically; never move calendar automatically. | No conflicts, durations fit, deadline and overtime handled, explainability and baseline comparison. |
| B5 | Companion growth | Local growth ledger for completing tasks/focus/habits; optional daily check-in, small unlockable reactions/accessories, no penalty for missed days, no purchasable randomness. Reuse existing 3 characters and render states. | Idempotent points, undo adjusts ledger, opt-out/disable animations, no extra device metadata. |
| B6 | Weekly/monthly insights | Aggregate actual completedAt/focus session duration/water/habit/journal mood by local day; show weekly/monthly focus trends, task completion and habits/mood counts; explain data coverage and not medical assessment. | Date boundaries, DST/timezone, deleted/undone records and empty days, export aggregate and verify against timeline. |

## P2 - differentiation and ecosystem (B7-B8)
| ID | Feature | Incremental implementation | Acceptance |
|---|---|---|---|
| B7 | Journal export and memories | Render stationery, photos and movable text boxes into printable PDF or PNG locally; original resolution, choose date range, optional omit private metadata, On This Day from existing journal/photos without cloud. | Export portrait/landscape, text wrapping, mixed photo aspect ratios, no clipping and no network usage. |
| B8 | External calendar | Start with local ICS import/export with preview, stable source UID, recurrence, all-day and timezones. Optional provider-specific authorization later; read-only first, explicit confirmation for each write. | Re-import deduplicates; recurrence/exception and all-day tests, revoke access, no external writes in default mode. |

## Order and gates
1. Complete B1 and B3 reliability before enabling automatic sync (B2 clean install can progress in parallel); finish original M3/M4 implementation and local verification without publishing.
2. B4 then B6 using existing cognitive and activity data; B5 can follow after durable event ledger. No research result claims without measured outcomes.
3. B7 then B8; preserve current journal data and export locally. Do not add calendar OAuth until basic ICS is robust.
4. For the course: retain rule-based/fuzzy provenance, reasoning explanations, independent baseline evaluation, reproducible installer/demo, responsible AI, final report and release evidence. No features should displace evaluation.
5. All features require migration/backup, desktop and mobile compatibility, small-window checks, keyboard/accessibility, empty/error/offline states, and logged acceptance. No deployment, paid services, uploads or external credentials without approval.

## Approval and implementation log
- 2026-12-27: User approved B1-B8 roadmap, starting B1-B3 after uploading the U1-U10 baseline to the existing GitHub development branch. M1-M4 retain their original definitions. M1/M2 locally verified; M3/M4 local implementation partial and included in B1/B3 completion. HTTPS deployment, credentials and physical-device verification remain separate gates.

- Reliability follow-up: B1 automatic session retry, conflict/CAS protection and mobile encrypted additive backup implemented locally; B2 model storage check and local PWA smoke completed; B3 mobile task notifications and desktop native receipt retry improved. 107 desktop and 9 mobile automated tests passed. B1-B3 local verification advanced; live M3 sync, physical M1/M2 device acceptance and M4 closed-app push are still gated. B4 (smart daily planning) is the next local product phase under the approved roadmap.

- 2026-12-27: B4-B6 implemented and locally verified on desktop and mobile PWA; see LUMI_B4_B6_20261227.md for scope, evidence, acceptance limitations and next B7-B8. Physical mobile validation/live sync/push remain gated; no external publication or upload.

- 2026-12-28: B7-B8 implemented and locally verified, including original photo archive, DST/cross-zone calendar identity, mobile storage and imported-event removal. See LUMI_B7_B8_20261228.md for tests, global review, remaining M1-M4 gates and limitations. B1-B8 local implementation complete. Recovered original user-confirmed batch definitions (2026-12-27 conversation): third batch = final M1-M4 acceptance including real mobile devices, encrypted sync and background push; fourth batch = global UI, interaction, performance, safety and course requirements acceptance. See LUMI_BATCH3_BATCH4_ACCEPTANCE_20261228.md for local evidence and remaining external gates. No external publication or upload.
