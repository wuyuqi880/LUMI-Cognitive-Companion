import { CognitiveService } from '../../src/main/cognitive/store.ts'
import { simpleThresholdPriority } from '../../src/main/cognitive/engine.ts'

/**
 * Reproducible offline PoC. No task is saved by default.
 * Run with "--confirm" to explicitly save the preview in an in-memory database.
 */
const now = new Date('2026-12-19T08:00:00+08:00')
const service = new CognitiveService(':memory:')
const task = {
  title: 'Finish Cognitive Computing design report',
  dueAt: '2026-12-20T20:00:00+08:00',
  importance: 5,
  workloadHours: 9
}

try {
  console.log('LUMI Phase 2 — Cognitive Proof of Concept')
  console.log('Timestamp:', now.toISOString(), '(fixed for repeatable evaluation)')
  console.log('Input:', JSON.stringify(task))
  const result = service.preview(task, now)
  if (!result.ok) {
    console.error('Validation failed:', result.issues)
    process.exitCode = 1
  } else {
    const decision = result.preview.decision
    console.log('Rule+Fuzzy priority:', decision.priority, decision.score + '/100')
    console.log('Threshold baseline:', simpleThresholdPriority(result.preview.draft, now))
    console.log(
      'Strongest activated rules:',
      JSON.stringify(
        [...decision.activatedRules].sort((a, b) => b.strength - a.strength).slice(0, 3),
        null,
        2
      )
    )
    console.log('Explanation:', decision.explanation)
    console.log('Requires confirmation:', result.preview.requiresConfirmation)
    console.log('SQLite tasks BEFORE confirmation:', service.store.listTasks().length)

    if (process.argv.includes('--confirm')) {
      const saved = service.confirm(result.previewId, now)
      console.log('CONFIRMED: saved task ID', saved.id)
      console.log('SQLite tasks AFTER confirmation:', service.store.listTasks().length)
      console.log('Stored decision traces:', service.store.listDecisionTraces(saved.id).length)
    } else {
      console.log('PREVIEW ONLY: nothing saved. Add --confirm to explicitly save.')
    }
  }
} finally {
  service.close()
}
