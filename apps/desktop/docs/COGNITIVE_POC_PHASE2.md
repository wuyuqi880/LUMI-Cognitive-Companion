# LUMI — Phase 2 Cognitive PoC (working implementation)

Status: **implemented and under integration**, 19 December 2026.

This standalone proof of concept verifies the *team-designed cognitive algorithm*. It does **not** claim that general AI chat, multi-turn intent recognition, a reminder scheduler, or the physical ESP32 pet is already integrated.

## Run on Windows

Node.js 24+ and dependencies installed in `apps/desktop`:

```powershell
cd D:\LUMI\apps\desktop
npm ci
npm run test:cognitive
npm run demo:cognitive
npm run demo:cognitive -- --confirm
```

- Default demo is **preview-only** and does not save a task.
- `--confirm` explicitly authorises the sample write, then proves SQLite contains one task and one decision trace.
- The demo uses a fixed 19 December 2026 time and an **in-memory test database**; it never changes the user's actual tasks.
- The production Electron main process uses a private SQLite database at `app.getPath('userData')/lumi-tasks.sqlite`, not the repository.
- The renderer can later call the typed preload APIs `window.api.cognitivePreview`, `cognitiveConfirm`, `cognitiveCancel`, `cognitiveListTasks`, and `cognitiveListTraces`.

## Cognitive architecture

Input: structured task `{title, dueAt, importance, workloadHours}`. The deadline requires an explicit timezone. Dates in the past, missing fields, out-of-range importance/effort and exact duplicates are rejected by deterministic policy rules. The policy layer does **not** infer task facts from chat text.

Knowledge representation:

- **Task:** unique ID, title, dueAt, importance (1–5), workloadHours (0.5–40), status, createdAt.
- **DecisionTrace:** task ID, numerical score, priority, inference method, fired fuzzy rules, explanation and timestamp.
- **Pending preview:** randomly generated one-use token, kept in memory for at most 15 minutes.

Fuzzy model **Mamdani centroid v1**:

| Variable | Linguistic terms | Defined memberships |
|---|---|---|
| Deadline proximity (days) | Near / Soon / Far | Near shoulder (full ≤1; zero ≥3), Soon triangle (1,4,10), Far shoulder (zero ≤7; full ≥14) |
| Importance (1–5) | Low / Medium / High | Low shoulder (1,3), Medium triangle (1,3,5), High shoulder (3,5) |
| Workload (hours) | Small / Medium / Large | Small shoulder (1,4), Medium triangle (1,5,10), Large shoulder (7,12) |
| Priority output (0–100) | Low / Medium / High / Very High | Output shoulders/triangles: Low (15,40); Medium (25,48,68); High (56,76,91); Very High (80,96) |

Full rules: 3×3×3 = **27 IF/THEN combinations**. Rule firing is the minimum of antecedent membership degrees. Consequents are clipped, aggregated with maximum, and defuzzified using the discrete centroid across 0–100. Every activated rule has a stable `FZ-...` ID, strength and consequent. The score and dominant fired rule are included in the textual explanation.

**Do not claim these weights or memberships are experimentally optimal.** They are initial design hypotheses subject to lecturer/team review and baseline evaluation.

## Safeguards and limitations

- **POL-002:** title length; **POL-003:** valid timezone-aware date; **POL-004:** future deadline; **POL-005:** importance; **POL-006:** workload; **POL-007:** duplicate; **POL-008-CONFIRM:** preview then explicit confirmation.
- Preview, cancellation and expired confirmation never insert a task. Stored decisions are bound to tasks through a foreign key and atomic transaction.
- SQLite remains local; the app must not publish students' actual schedules.
- This Phase 2 PoC demonstrates **structured-input reasoning**, not yet full natural-language dialogue or scheduled reminder delivery.
- A simplified crisp threshold baseline is included for contrast; the fixed-time baseline and independently labelled evaluation scenarios still need to be prepared for the Design Report.
- Test suite currently focuses on correctness, policy validation, saving, expiry and restart persistence. It is **not** a measured real-user evaluation.

## Proposed screenshot evidence

1. Run `npm run demo:cognitive` to show score, activated rules, explanation and `SQLite tasks BEFORE confirmation: 0`.
2. Run `npm run demo:cognitive -- --confirm` to show explicit confirmation followed by one saved task and one persisted trace.
3. Run `npm run test:cognitive` to show real test pass/fail output.
4. Capture membership curves and the component/data-flow diagrams based on the documented implementation, not on invented results.

## Remaining before the Design deadline

- Agree on the exact membership functions, threshold ranges and rule matrix with both team members.
- Prepare Design PDF (6–10 pp body) with architecture, Knowledge Representation, cognitive method, data governance, evaluation/baselines, ethical controls, PoC link and actual evidence.
- Connect the PoC to the final redesigned Tasks and Reasoning UI, or retain the independently runnable CLI as explicitly labelled PoC.
- Integrate dialogue understanding, reminders, expanded CRUD and hardware only after Phase 2 essentials are secured.
