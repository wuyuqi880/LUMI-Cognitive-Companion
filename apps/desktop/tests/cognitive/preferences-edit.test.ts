import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
const tempBase = join(process.cwd(), '.lumi-test-temp')
mkdirSync(tempBase, { recursive: true })
import { CognitiveService } from '../../src/main/cognitive/store.ts'
import {
  DEFAULT_PREFERENCES, isQuietTime, shouldDeliverReminder, validatePreferences, decideReminder
} from '../../src/main/cognitive/preferences.ts'

const now = new Date('2026-12-19T01:00:00Z')
const draft = (name: string, hours = 26, importance = 4): { title: string; dueAt: string; importance: number; workloadHours: number } => ({
  title: name,
  dueAt: new Date(now.getTime() + hours * 3_600_000).toISOString(),
  importance,
  workloadHours: 6
})
function create(service: CognitiveService, input: ReturnType<typeof draft>): string {
  const prepared = service.preview(input, now)
  assert.equal(prepared.ok, true)
  if (!prepared.ok) throw new Error('Preview failed')
  return service.confirm(prepared.previewId, now).id
}

test('edit preview/cancel never mutate task data or decision history', () => {
  const service = new CognitiveService(':memory:')
  try {
    const id = create(service, draft('Original assignment'))
    const previous = service.store.getTask(id)
    const prep = service.previewEdit(id, draft('Revised assignment', 46, 5), now)
    assert.equal(prep.ok, true)
    if (prep.ok) service.cancel(prep.previewId)
    assert.deepEqual(service.store.getTask(id), previous)
    assert.equal(service.store.listDecisionTraces(id).length, 1)
  } finally { service.close() }
})

test('edit confirmation keeps task identity, status, and appends a real trace', () => {
  const service = new CognitiveService(':memory:')
  try {
    const id = create(service, draft('Original assignment'))
    service.store.setReminder(id, 30)
    service.store.setCompleted(id, true)
    const prepared = service.previewEdit(id, draft('Revised assignment', 48, 5), now)
    assert.equal(prepared.ok, true)
    if (!prepared.ok) return
    const updated = service.confirm(prepared.previewId, now)
    assert.equal(updated.id, id)
    assert.equal(updated.title, 'Revised assignment')
    assert.equal(updated.importance, 5)
    assert.equal(updated.remindMinutes, 30)
    assert.equal(updated.status, 'completed')
    assert.equal(service.store.listDecisionTraces(id).length, 2)
    assert.equal(service.store.listTasks().length, 1)
    assert.throws(() => service.confirm(prepared.previewId, now), /Unknown/)
  } finally { service.close() }
})

test('edit checks duplicates against other tasks and does not persist a conflict', () => {
  const service = new CognitiveService(':memory:')
  try {
    const original = create(service, draft('Original assignment'))
    create(service, draft('Other assignment'))
    const preview = service.previewEdit(original, draft('Other assignment'), now)
    assert.equal(preview.ok, false)
    if (!preview.ok) assert.ok(preview.issues.some(item => item.ruleId === 'POL-007'))
    assert.equal(service.store.getTask(original).title, 'Original assignment')
    assert.equal(service.store.listDecisionTraces(original).length, 1)
  } finally { service.close() }
})

test('stale edit cannot overwrite a newer confirmed change', () => {
  const service = new CognitiveService(':memory:')
  try {
    const id = create(service, draft('Original assignment'))
    const stale = service.previewEdit(id, draft('First revision', 48), now)
    const fresh = service.previewEdit(id, draft('Second revision', 50), now)
    assert.equal(stale.ok, true)
    assert.equal(fresh.ok, true)
    if (!stale.ok || !fresh.ok) return
    service.confirm(fresh.previewId, now)
    assert.throws(() => service.confirm(stale.previewId, now), /changed since preview/)
    assert.equal(service.store.getTask(id).title, 'Second revision')
  } finally { service.close() }
})

test('preferences validate defaults, supported durations, and exact quiet hours', () => {
  assert.deepEqual(validatePreferences(DEFAULT_PREFERENCES), DEFAULT_PREFERENCES)
  assert.throws(() => validatePreferences({ ...DEFAULT_PREFERENCES, defaultReminderMinutes: 31 }), /supported/)
  assert.throws(() => validatePreferences({ ...DEFAULT_PREFERENCES, quietHoursEnabled: true, quietHoursStart: '22:00', quietHoursEnd: '22:00' }), /different/)
  const night = { ...DEFAULT_PREFERENCES, quietHoursEnabled: true }
  const atLocalStart = new Date(); atLocalStart.setHours(22, 0, 0, 0)
  const atLocalEnd = new Date(); atLocalEnd.setHours(8, 0, 0, 0)
  assert.equal(isQuietTime(atLocalStart, night), true)
  assert.equal(isQuietTime(atLocalEnd, night), false)
})

test('preferences persist in SQLite and control the default reminder of new tasks', () => {
  const directory = mkdtempSync(join(tempBase, 'lumi-pref-'))
  const filename = join(directory, 'pref.sqlite')
  const value = { ...DEFAULT_PREFERENCES, defaultReminderMinutes: 30, quietHoursEnabled: true }
  try {
    const first = new CognitiveService(filename)
    first.store.savePreferences(value, now)
    assert.equal(first.store.getPreferences().defaultReminderMinutes, 30)
    first.close()
    const second = new CognitiveService(filename)
    try {
      assert.deepEqual(second.store.getPreferences(), value)
      const id = create(second, draft('Persisted preferences test'))
      assert.equal(second.store.getTask(id).remindMinutes, 30)
    } finally { second.close() }
  } finally {
    rmSync(directory, { force: true, recursive: true, maxRetries: 8, retryDelay: 120 })
  }
})

test('quiet hours defer a reminder until allowed and receipt avoids repeating it', () => {
  const service = new CognitiveService(':memory:')
  try {
    const id = create(service, draft('Quiet-hours test', 2))
    const beforeWindow = new Date(now.getTime() + 50 * 60_000)
    const upcoming = new Date(now.getTime() + 75 * 60_000)
    assert.equal(service.store.dueReminders(beforeWindow).length, 0)
    service.store.setReminder(id, 60)
    const quiet = { ...DEFAULT_PREFERENCES, quietHoursEnabled: true, quietHoursStart: '00:00', quietHoursEnd: '23:59' }
    service.store.savePreferences(quiet)
    assert.equal(service.store.dueReminders(upcoming).length, 0)
    service.store.savePreferences({ ...quiet, quietHoursEnabled: false })
    assert.equal(service.store.dueReminders(upcoming).length, 1)
    service.store.markReminded(id, upcoming)
    assert.equal(service.store.dueReminders(upcoming).length, 0)
  } finally { service.close() }
})

test('reminder catch-up is bounded and completed tasks are not announced', () => {
  const task = { dueAt: new Date(now.getTime() + 3_600_000).toISOString(), remindMinutes: 60, status: 'pending' as const }
  assert.equal(shouldDeliverReminder(task, { ...DEFAULT_PREFERENCES }, now), true)
  assert.equal(shouldDeliverReminder(task, { ...DEFAULT_PREFERENCES }, new Date(now.getTime() + 11 * 3_600_000)), true)
  assert.equal(shouldDeliverReminder(task, { ...DEFAULT_PREFERENCES }, new Date(now.getTime() + 15 * 3_600_000)), false)
  assert.equal(shouldDeliverReminder({ ...task, status: 'completed' }, { ...DEFAULT_PREFERENCES }, now), false)
  assert.equal(shouldDeliverReminder(task, { ...DEFAULT_PREFERENCES, notificationsEnabled: false }, now), false)
})

// Phase C: workload-slack pressure scenarios, with focus and quiet-hours safety.
test('workload slack can trigger silent reminder without interrupting focus unnecessarily',()=>{
  const t=new Date(2026,11,20,10), dueAt=new Date(+t+6*3600000).toISOString()
  const prefs={...DEFAULT_PREFERENCES,focusUntil:new Date(+t+2*3600000).toISOString()}
  const task={title:'Fictional assignment',dueAt,remindMinutes:420,status:'pending' as const,importance:4,workloadHours:5}
  assert.equal(decideReminder(task,prefs,t).rule,'CTX-09')
  assert.equal(decideReminder({...task,workloadHours:1},prefs,t).action,'defer')
  assert.equal(decideReminder(task,{...prefs,quietHoursEnabled:true,quietHoursStart:'09:00',quietHoursEnd:'12:00'},t).action,'defer')
})
