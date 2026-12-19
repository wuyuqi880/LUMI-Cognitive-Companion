import { randomUUID } from 'node:crypto'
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
}
const fromRow = (row: TaskRow): TaskRecord => ({
  id: row.id,
  title: row.title,
  dueAt: row.due_at,
  importance: row.importance,
  workloadHours: row.workload_hours,
  status: row.status,
  createdAt: row.created_at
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
  }

  listTasks(): TaskRecord[] {
    return (this.db.prepare('SELECT * FROM tasks ORDER BY due_at ASC').all() as TaskRow[]).map(
      fromRow
    )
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

  saveConfirmed(preview: TaskPreview, now: Date = new Date()): TaskRecord {
    const taskId = randomUUID()
    const traceId = randomUUID()
    const createdAt = now.toISOString()
    this.db.exec('BEGIN IMMEDIATE')
    try {
      this.db
        .prepare(
          `
        INSERT INTO tasks (id, title, due_at, importance, workload_hours, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `
        )
        .run(
          taskId,
          preview.draft.title,
          preview.draft.dueAt,
          preview.draft.importance,
          preview.draft.workloadHours,
          createdAt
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
      createdAt
    }
  }

  close(): void {
    this.db.close()
  }
}

export type PreparedPreview =
  { ok: false; issues: ValidationIssue[] } | { ok: true; previewId: string; preview: TaskPreview }

type PendingTask = { preview: TaskPreview; issuedAt: number }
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

  /** No task can be written without a live, explicit preview/confirmation token. */
  confirm(previewId: string, now: Date = new Date()): TaskRecord {
    const prepared = this.pending.get(previewId)
    if (!prepared) throw new Error('Unknown or already-used preview. Preview the task first.')
    this.pending.delete(previewId)
    if (now.getTime() - prepared.issuedAt > 15 * 60_000)
      throw new Error('Preview expired. Please preview again.')
    const updated = previewTask(prepared.preview.draft, this.store.listTasks(), now)
    if (!updated.ok) throw new Error(updated.issues.map((x) => x.message).join(' '))
    return this.store.saveConfirmed(updated.preview, now)
  }

  cancel(previewId: string): void {
    this.pending.delete(previewId)
  }

  close(): void {
    this.pending.clear()
    this.store.close()
  }
}
