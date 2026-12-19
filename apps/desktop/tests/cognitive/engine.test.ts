import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs'
const tempBase = join(process.cwd(), '.lumi-test-temp')
mkdirSync(tempBase, { recursive: true })
import { join } from 'node:path'
import {
  inferPriority,
  previewTask,
  simpleThresholdPriority
} from '../../src/main/cognitive/engine.ts'
import { CognitiveService } from '../../src/main/cognitive/store.ts'

const now = new Date('2026-12-19T08:00:00+08:00')
const task = (days: number, importance = 4, workloadHours = 5): {
  title: string
  dueAt: string
  importance: number
  workloadHours: number
} => ({
  title: 'Finish report',
  dueAt: new Date(now.getTime() + days * 86_400_000).toISOString(),
  importance,
  workloadHours
})

test('future valid task produces a traceable numeric recommendation', () => {
  const result = previewTask(task(1, 5, 9), [], now)
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.ok(result.preview.decision.score >= 0 && result.preview.decision.score <= 100)
  assert.equal(result.preview.requiresConfirmation, true)
  assert.match(result.preview.decision.explanation, /FZ-/)
  assert.ok(result.preview.decision.activatedRules.length > 0)
})

test('deadline and importance materially influence priority', () => {
  const urgent = inferPriority(task(0.5, 5, 12), now)
  const later = inferPriority(task(21, 1, 1), now)
  assert.ok(urgent.score > later.score)
  assert.equal(urgent.priority, 'Very High')
  assert.equal(later.priority, 'Low')
})

test('workload changes fuzzy score for otherwise identical inputs', () => {
  const small = inferPriority(task(2, 3, 1), now)
  const large = inferPriority(task(2, 3, 16), now)
  assert.notEqual(small.score, large.score)
})

test('every activated fuzzy rule has a real ID, consequent and bounded strength', () => {
  const result = inferPriority(task(4, 4, 6), now)
  for (const rule of result.activatedRules) {
    assert.match(rule.ruleId, /^FZ-(NEAR|SOON|FAR)-(LOW|MEDIUM|HIGH)-(SMALL|MEDIUM|LARGE)$/)
    assert.ok(rule.strength > 0 && rule.strength <= 1)
    assert.ok(['Low', 'Medium', 'High', 'Very High'].includes(rule.consequent))
  }
})

test('rejects ambiguous timezone, expired deadlines, missing title and malformed importance', () => {
  const invalid = [
    { ...task(2), dueAt: '2026-12-21T10:00:00' },
    { ...task(-1) },
    { ...task(2), title: ' ' },
    { ...task(2), importance: 9 }
  ]
  const rules = ['POL-003', 'POL-004', 'POL-002', 'POL-005']
  for (let i = 0; i < invalid.length; i++) {
    const result = previewTask(invalid[i], [], now)
    assert.equal(result.ok, false)
    if (!result.ok) assert.ok(result.issues.some((x) => x.ruleId === rules[i]))
  }
})

test('rejects identical task title + deadline without changing the database', () => {
  const duplicate = previewTask(task(2), [task(2)], now)
  assert.equal(duplicate.ok, false)
  if (!duplicate.ok) assert.ok(duplicate.issues.some((x) => x.ruleId === 'POL-007'))
})

test('preview and cancel never save to SQLite', () => {
  const service = new CognitiveService(':memory:')
  try {
    const outcome = service.preview(task(2), now)
    assert.equal(outcome.ok, true)
    if (!outcome.ok) return
    assert.equal(service.store.listTasks().length, 0)
    service.cancel(outcome.previewId)
    assert.throws(() => service.confirm(outcome.previewId, now), /Unknown/)
    assert.equal(service.store.listTasks().length, 0)
  } finally {
    service.close()
  }
})

test('confirmed task is persisted alongside decision trace', () => {
  const service = new CognitiveService(':memory:')
  try {
    const result = service.preview(task(2), now)
    assert.equal(result.ok, true)
    if (!result.ok) return
    const saved = service.confirm(result.previewId, now)
    assert.equal(service.store.listTasks().length, 1)
    assert.equal(service.store.listDecisionTraces(saved.id).length, 1)
    assert.throws(() => service.confirm(result.previewId, now), /Unknown/)
    const again = service.preview(task(2), now)
    assert.equal(again.ok, false)
  } finally {
    service.close()
  }
})

test('expired preview cannot be committed', () => {
  const service = new CognitiveService(':memory:')
  try {
    const result = service.preview(task(2), now)
    assert.equal(result.ok, true)
    if (!result.ok) return
    assert.throws(
      () => service.confirm(result.previewId, new Date(now.getTime() + 16 * 60_000)),
      /expired/
    )
    assert.equal(service.store.listTasks().length, 0)
  } finally {
    service.close()
  }
})

test('data survives closing and reopening a real SQLite file', () => {
  const directory = mkdtempSync(join(tempBase, 'lumi-poc-'))
  const filename = join(directory, 'lumi-test.sqlite')
  try {
    const first = new CognitiveService(filename)
    const result = first.preview(task(3), now)
    assert.equal(result.ok, true)
    if (result.ok) first.confirm(result.previewId, now)
    first.close()
    const second = new CognitiveService(filename)
    try {
      assert.equal(second.store.listTasks().length, 1)
      assert.equal(second.store.listDecisionTraces(second.store.listTasks()[0].id).length, 1)
    } finally {
      second.close()
    }
  } finally {
    rmSync(directory, { recursive: true, force: true, maxRetries: 8, retryDelay: 120 })
  }
})

test('simple threshold baseline stays distinct from the fuzzy rules', () => {
  assert.equal(simpleThresholdPriority(task(0.5), now), 'Very High')
  assert.equal(simpleThresholdPriority(task(15), now), 'Low')
})
