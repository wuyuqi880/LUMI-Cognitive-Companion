import { randomUUID } from 'node:crypto'
import { DEFAULT_PREFERENCES, validatePreferences, shouldDeliverReminder, validReminderMinutes, decideReminder, type ReminderContext, type UserPreferences } from './preferences.ts'
import { DatabaseSync } from 'node:sqlite'
import {
  previewTask,
  type TaskDraft,
  type TaskPreview,
  type PriorityDecision,
  type ValidationIssue
} from './engine.ts'

export type TaskRecord = TaskDraft & {
  id: string
  status: 'pending' | 'completed'
  createdAt: string
  remindMinutes: number
  priority?: string
}
export type RecordedDecision = {
  id: string
  taskId: string
  createdAt: string
  decision: PriorityDecision
}

type TaskRow = {
  id: string
  title: string
  due_at: string
  importance: number
  workload_hours: number
  status: 'pending' | 'completed'
  created_at: string
  remind_minutes: number
  priority?: string
}
const fromRow = (row: TaskRow): TaskRecord => ({
  id: row.id,
  title: row.title,
  dueAt: row.due_at,
  importance: row.importance,
  workloadHours: row.workload_hours,
  status: row.status,
  createdAt: row.created_at,
  remindMinutes: row.remind_minutes,
  priority: row.priority
})

export class CognitiveStore {
  readonly db: DatabaseSync
  constructor(filename: string) {
    this.db = new DatabaseSync(filename)
    this.db.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        due_at TEXT NOT NULL,
        importance INTEGER NOT NULL CHECK (importance BETWEEN 1 AND 5),
        workload_hours REAL NOT NULL CHECK (workload_hours BETWEEN 0.5 AND 40),
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','completed')),
        created_at TEXT NOT NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS tasks_unique_title_due
        ON tasks (lower(title), due_at);
      CREATE TABLE IF NOT EXISTS app_preferences (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        data_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS reminder_context_events (
        id TEXT PRIMARY KEY,
        task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        decision_json TEXT NOT NULL,
        delivered_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS decision_traces (
        id TEXT PRIMARY KEY,
        task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        score REAL NOT NULL,
        priority TEXT NOT NULL,
        method TEXT NOT NULL,
        trace_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `)
    const columns = this.db.prepare('PRAGMA table_info(tasks)').all() as { name: string }[]
    if (!columns.some((column) => column.name === 'remind_minutes')) {
      this.db.exec('ALTER TABLE tasks ADD COLUMN remind_minutes INTEGER NOT NULL DEFAULT 60')
    }
    if (!columns.some((column) => column.name === 'reminded_at')) {
      this.db.exec('ALTER TABLE tasks ADD COLUMN reminded_at TEXT')
    }
  }

  getPreferences(): UserPreferences {
    const row = this.db.prepare('SELECT data_json FROM app_preferences WHERE id = 1').get() as { data_json: string } | undefined
    return row ? validatePreferences(JSON.parse(row.data_json)) : { ...DEFAULT_PREFERENCES }
  }

  savePreferences(input: unknown, now: Date = new Date()): UserPreferences {
    const value = validatePreferences(input)
    this.db.prepare(`INSERT INTO app_preferences (id, data_json, updated_at) VALUES (1, ?, ?)
      ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`)
      .run(JSON.stringify(value), now.toISOString())
    return value
  }

  getTask(taskId: string): TaskRecord {
    const row = this.db.prepare(`SELECT tasks.*,
      (SELECT priority FROM decision_traces WHERE task_id = tasks.id ORDER BY created_at DESC LIMIT 1) AS priority
      FROM tasks WHERE tasks.id = ?`).get(taskId) as TaskRow | undefined
    if (!row) throw new Error('Task not found.')
    return fromRow(row)
  }

  listTasks(): TaskRecord[] {
    return (this.db.prepare(`SELECT tasks.*,
      (SELECT priority FROM decision_traces WHERE task_id = tasks.id ORDER BY created_at DESC LIMIT 1) AS priority
      FROM tasks ORDER BY due_at ASC`).all() as TaskRow[]).map(fromRow)
  }

  listDecisionTraces(taskId: string): RecordedDecision[] {
    const rows = this.db
      .prepare('SELECT * FROM decision_traces WHERE task_id = ? ORDER BY created_at')
      .all(taskId)
    return rows.map((row) => ({
      id: String(row.id),
      taskId: String(row.task_id),
      createdAt: String(row.created_at),
      decision: JSON.parse(String(row.trace_json)) as PriorityDecision
    }))
  }

  saveConfirmed(preview: TaskPreview, now: Date = new Date(), reminderMinutes = this.getPreferences().defaultReminderMinutes): TaskRecord {
    if (!validReminderMinutes(reminderMinutes)) throw new Error('Invalid reminder duration.')
    const taskId = randomUUID()
    const traceId = randomUUID()
    const createdAt = now.toISOString()
    this.db.exec('BEGIN IMMEDIATE')
    try {
      this.db
        .prepare(
          `
        INSERT INTO tasks (id, title, due_at, importance, workload_hours, created_at, remind_minutes)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `
        )
        .run(
          taskId,
          preview.draft.title,
          preview.draft.dueAt,
          preview.draft.importance,
          preview.draft.workloadHours,
          createdAt,
          reminderMinutes
        )
      this.db
        .prepare(
          `
        INSERT INTO decision_traces (id, task_id, score, priority, method, trace_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `
        )
        .run(
          traceId,
          taskId,
          preview.decision.score,
          preview.decision.priority,
          preview.decision.method,
          JSON.stringify(preview.decision),
          createdAt
        )
      this.db.exec('COMMIT')
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
    return {
      id: taskId,
      ...preview.draft,
      status: 'pending',
      createdAt,
      remindMinutes: reminderMinutes,
      priority: preview.decision.priority
    }
  }

  /** Transactional update: preserve identity + status, reset the reminder receipt,
   * and append a new explainable trace. The Preview/Confirm service controls access.
   */
  updateConfirmed(taskId: string, preview: TaskPreview, now: Date = new Date()): TaskRecord {
    const previous = this.getTask(taskId)
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const updated = this.db.prepare(`UPDATE tasks
        SET title = ?, due_at = ?, importance = ?, workload_hours = ?, reminded_at = NULL
        WHERE id = ?`).run(preview.draft.title, preview.draft.dueAt,
          preview.draft.importance, preview.draft.workloadHours, taskId)
      if (updated.changes !== 1) throw new Error('Task not found.')
      this.db.prepare(`INSERT INTO decision_traces
        (id, task_id, score, priority, method, trace_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .run(randomUUID(), taskId, preview.decision.score, preview.decision.priority,
          preview.decision.method, JSON.stringify(preview.decision), now.toISOString())
      this.db.exec('COMMIT')
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
    const saved = this.getTask(taskId)
    if (saved.status !== previous.status) throw new Error('Task status changed unexpectedly.')
    return saved
  }

  setCompleted(taskId: string, completed: boolean): TaskRecord {
    const result = this.db.prepare("UPDATE tasks SET status = ? WHERE id = ?")
      .run(completed ? 'completed' : 'pending', taskId)
    if (result.changes !== 1) throw new Error('Task not found.')
    const row = this.db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId) as TaskRow
    return fromRow(row)
  }

  removeTask(taskId: string): void {
    const result = this.db.prepare('DELETE FROM tasks WHERE id = ?').run(taskId)
    if (result.changes !== 1) throw new Error('Task not found.')
  }

  setReminder(taskId: string, minutes: number): TaskRecord {
    if (!validReminderMinutes(minutes)) {
      throw new Error('Unsupported reminder setting.')
    }
    const result = this.db.prepare('UPDATE tasks SET remind_minutes = ?, reminded_at = NULL WHERE id = ?')
      .run(minutes, taskId)
    if (result.changes !== 1) throw new Error('Task not found.')
    return fromRow(this.db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId) as TaskRow)
  }

  /** Only pending future tasks; at most one local notification per task and schedule. */
  dueReminders(now: Date = new Date()): TaskRecord[] {
    const rows = this.db.prepare("SELECT * FROM tasks WHERE status = 'pending' AND remind_minutes <> 0 AND reminded_at IS NULL").all() as TaskRow[]
    const preferences = this.getPreferences()
    return rows.map(fromRow).filter((task) => shouldDeliverReminder(task, preferences, now))
  }

  getReminderContext(taskId: string, now: Date = new Date()): {current: ReminderContext; delivered: {context: ReminderContext; at:string}[]} {
    const task=this.getTask(taskId)
    const delivered=this.db.prepare('SELECT decision_json, delivered_at FROM reminder_context_events WHERE task_id = ? ORDER BY delivered_at DESC LIMIT 10').all(taskId)
      .map(row=>({context:JSON.parse(String(row.decision_json)) as ReminderContext,at:String(row.delivered_at)}))
    const receipt=this.db.prepare('SELECT reminded_at FROM tasks WHERE id = ?').get(taskId) as {reminded_at: string|null}
    const current: ReminderContext=receipt.reminded_at ? {action:'off',rule:'CTX-09',explanation:'This reminder has already been delivered for the current schedule.'} : decideReminder(task,this.getPreferences(),now)
    return {current,delivered}
  }
  markReminded(taskId: string, now: Date = new Date(), context?: ReminderContext): void {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result=this.db.prepare('UPDATE tasks SET reminded_at = ? WHERE id = ? AND reminded_at IS NULL').run(now.toISOString(), taskId)
      if(result.changes===1 && context)this.db.prepare('INSERT INTO reminder_context_events (id,task_id,decision_json,delivered_at) VALUES (?,?,?,?)').run(randomUUID(),taskId,JSON.stringify(context),now.toISOString())
      this.db.exec('COMMIT')
    }catch(error){this.db.exec('ROLLBACK');throw error}
  }

  close(): void {
    this.db.close()
  }
}

export type PreparedPreview =
  { ok: false; issues: ValidationIssue[] } | { ok: true; previewId: string; preview: TaskPreview }

type PendingTask = { preview: TaskPreview; issuedAt: number; editTaskId?: string; originalSnapshot?: string }
export class CognitiveService {
  private readonly pending = new Map<string, PendingTask>()
  readonly store: CognitiveStore

  constructor(dbPath: string) {
    this.store = new CognitiveStore(dbPath)
  }

  preview(input: unknown, now: Date = new Date()): PreparedPreview {
    const existing = this.store.listTasks()
    const outcome = previewTask(input, existing, now)
    if (!outcome.ok) return outcome
    for (const [key, item] of this.pending) {
      if (now.getTime() - item.issuedAt > 15 * 60_000) this.pending.delete(key)
    }
    if (this.pending.size >= 50) this.pending.delete(this.pending.keys().next().value as string)
    const previewId = randomUUID()
    this.pending.set(previewId, { preview: outcome.preview, issuedAt: now.getTime() })
    return { ok: true, previewId, preview: outcome.preview }
  }

  previewEdit(taskId: string, input: unknown, now: Date = new Date()): PreparedPreview {
    const original = this.store.getTask(taskId)
    const existing = this.store.listTasks().filter(task => task.id !== taskId)
    const outcome = previewTask(input, existing, now)
    if (!outcome.ok) return outcome
    const previewId = randomUUID()
    this.pending.set(previewId, {
      preview: outcome.preview, issuedAt: now.getTime(), editTaskId: taskId,
      originalSnapshot: JSON.stringify([original.title, original.dueAt, original.importance, original.workloadHours])
    })
    return { ok: true, previewId, preview: outcome.preview }
  }

  /** No task can be written without a live, explicit preview/confirmation token. */
  confirm(previewId: string, now: Date = new Date(), reminderMinutes?: number): TaskRecord {
    if (reminderMinutes !== undefined && !validReminderMinutes(reminderMinutes)) throw new Error('Invalid reminder duration.')
    const prepared = this.pending.get(previewId)
    if (!prepared) throw new Error('Unknown or already-used preview. Preview the task first.')
    this.pending.delete(previewId)
    if (now.getTime() - prepared.issuedAt > 15 * 60_000)
      throw new Error('Preview expired. Please preview again.')
    if (prepared.editTaskId) {
      const original = this.store.getTask(prepared.editTaskId)
      const snapshot = JSON.stringify([original.title, original.dueAt, original.importance, original.workloadHours])
      if (snapshot !== prepared.originalSnapshot) throw new Error('Task changed since preview. Review the updated task first.')
    }
    const existing = this.store.listTasks().filter(x => x.id !== prepared.editTaskId)
    const updated = previewTask(prepared.preview.draft, existing, now)
    if (!updated.ok) throw new Error(updated.issues.map((x) => x.message).join(' '))
    return prepared.editTaskId
      ? this.store.updateConfirmed(prepared.editTaskId, updated.preview, now)
      : this.store.saveConfirmed(updated.preview, now, reminderMinutes)
  }

  cancel(previewId: string): void {
    this.pending.delete(previewId)
  }

  close(): void {
    this.pending.clear()
    this.store.close()
  }
}
