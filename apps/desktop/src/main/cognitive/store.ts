import { randomUUID } from 'node:crypto'
import { DEFAULT_PREFERENCES, validatePreferences, shouldDeliverReminder, validReminderMinutes, decideReminder, type ReminderContext, type UserPreferences } from './preferences.ts'
import { type TaskVault, assertDatabase } from './task-vault.ts'
import { dailyActivities, type PlanWindow, type DailyBlock } from '../../shared/daily-plan.ts'
import { readActivity, type Activity } from '../../shared/activity.ts'
import { readPlanItem, type PlanItem } from '../../shared/planner.ts'
import { validateTaskSnapshot, type TaskSnapshot } from './task-snapshot.ts'
import {type SyncRecord} from '../../shared/life-sync.ts'
import {applyCognitive, cognitiveRecord, reviseHeads, snapshotRecords} from './sync-bridge.ts'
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
  completedAt?: string
  createdAt: string
  remindMinutes: number
  reminderOffsets?: number[]
  priority?: string
  inProgress?: boolean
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
  completed_at?: string | null
  created_at: string
  remind_minutes: number
  reminder_offsets?: string|null
  sent_offsets?: string|null
  reminded_at?: string|null
  priority?: string
  in_progress?: number
}
const normalizedOffsets=(minutes:number|number[]):number[]=>{
  const offsets=Array.isArray(minutes)?minutes:minutes===0?[]:[minutes]
  if(offsets.length>20||offsets.some(n=>!validReminderMinutes(n)||n===0))throw new Error('Unsupported reminder setting.')
  return [...new Set(offsets)].sort((a,b)=>b-a)
}
const offsetsOf = (row: TaskRow): number[] => row.reminder_offsets ? JSON.parse(row.reminder_offsets) : row.remind_minutes===0?[]:[row.remind_minutes]
const sentOf = (row: TaskRow): number[] => row.sent_offsets ? JSON.parse(row.sent_offsets) : row.reminded_at?offsetsOf(row):[]
const fromRow = (row: TaskRow): TaskRecord => ({
  id: row.id,
  title: row.title,
  dueAt: row.due_at,
  importance: row.importance,
  workloadHours: row.workload_hours,
  status: row.status,
  ...(row.completed_at ? { completedAt: row.completed_at } : {}),
  createdAt: row.created_at,
  remindMinutes: row.remind_minutes, reminderOffsets: offsetsOf(row),
  priority: row.priority, ...(row.in_progress === 1 ? {inProgress:true} : {})
})

export class CognitiveStore {
  readonly db: DatabaseSync
  private readonly vault?: TaskVault
  constructor(filename: string, vault?: TaskVault) {
    this.vault=vault
    this.db = new DatabaseSync(vault ? ':memory:' : filename)
    try {
    const image=vault?.load()
    if(image)this.db.deserialize(image)
    this.configure()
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
      CREATE TABLE IF NOT EXISTS activities (id TEXT PRIMARY KEY, kind TEXT, start INTEGER, end INTEGER, ml INTEGER, title TEXT);
      CREATE TABLE IF NOT EXISTS cognitive_sync_bases(scope TEXT PRIMARY KEY, versions TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS cognitive_sync_heads(id TEXT PRIMARY KEY, record_json TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS planner (id TEXT PRIMARY KEY, data TEXT NOT NULL);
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
    if (!columns.some(column => column.name === 'in_progress')) {
      this.db.exec('ALTER TABLE tasks ADD COLUMN in_progress INTEGER NOT NULL DEFAULT 0 CHECK (in_progress IN (0,1))')
    }
    if (!columns.some(c=>c.name==='reminder_offsets')) this.db.exec('ALTER TABLE tasks ADD COLUMN reminder_offsets TEXT')
    if (!columns.some(column => column.name === 'completed_at')) {
      this.db.exec('ALTER TABLE tasks ADD COLUMN completed_at TEXT')
    }
    if (!columns.some(c=>c.name==='sent_offsets')) this.db.exec('ALTER TABLE tasks ADD COLUMN sent_offsets TEXT')
    if(vault)vault.initialize(this.db)
    }catch(error){this.db.close();throw error}
  }

  private configure():void {
    this.db.exec('PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF; PRAGMA temp_store=MEMORY; PRAGMA secure_delete=ON;')
    if(this.vault)this.db.exec('PRAGMA journal_mode=MEMORY;')
  }

  private durable<T>(action:()=>T):T{
    if(!this.vault)return action()
    const before=this.db.serialize()
    try{const result=action();this.vault.save(this.db.serialize());return result}
    catch(error){this.db.deserialize(before);this.configure();throw error}
  }

  storageStatus(){return this.vault?.status()??{encrypted:false,bytes:0,legacyRemaining:false}}
  listActivities():Activity[] {
    return this.db.prepare('SELECT * FROM activities ORDER BY rowid').all().map(readActivity)
  }

  private insertActivity(a:Activity):void {
    this.db.prepare('INSERT INTO activities VALUES(?,?,?,?,?,?)').run(a.id,a.kind,a.start,a.end,a.ml,a.title)
  }

  logActivity(value:unknown, now=new Date()):Activity[] {
    const input=value as Partial<Activity>
    if(input?.kind!=='water'&&input?.kind!=='target'&&input?.kind!=='activity')throw new Error('Unknown activity.')
    const manual=input.kind==='activity'
    // Water may be added to an earlier day; it is never dated in the future.
    const at=input.kind==='water'&&Number.isSafeInteger(input.start)&&Number(input.start)<now.getTime()?Number(input.start):now.getTime()
    const a=readActivity({id:randomUUID(),kind:input.kind,start:manual?input.start:at,
      end:manual?input.end:at,ml:manual?0:input.ml,title:manual?input.title:''})
    return this.durable(()=>{this.insertActivity(a);return this.listActivities()})
  }

  confirmDailyPlan(window:PlanWindow,blocks:DailyBlock[],now=new Date()):Activity[] {
    const p=this.getPreferences()
    const safe={...window,quietStart:p.quietHoursEnabled?p.quietHoursStart:undefined,quietEnd:p.quietHoursEnabled?p.quietHoursEnd:undefined,focusUntil:p.focusUntil}
    const rows=dailyActivities(this.listTasks(),this.listActivities(),safe,blocks,now.getTime(),()=>randomUUID().slice(0,8)).map(readActivity)
    return this.durable(()=>{
      this.db.exec('BEGIN IMMEDIATE')
      try{for(const row of rows)this.insertActivity(row);this.db.exec('COMMIT')}
      catch(error){this.db.exec('ROLLBACK');throw error}
      return this.listActivities()
    })
  }

  importCalendarActivities(value:unknown):Activity[] {
    if(!Array.isArray(value)||value.length>1000)throw Error('Invalid calendar preview.')
    const rows=value.map(readActivity)
    if(rows.some(a=>a.kind!=='activity'||!/^(?:icst-|icsd-(?:\d{8}-)?)[a-f0-9]{40}$/.test(a.id)))throw Error('Invalid imported calendar activity.')
    return this.durable(()=>{
      this.db.exec('BEGIN IMMEDIATE')
      try{const seen=new Set(this.listActivities().map(a=>a.id));for(const row of rows){if(!seen.has(row.id)){this.insertActivity(row);seen.add(row.id)}}this.db.exec('COMMIT')}
      catch(err){this.db.exec('ROLLBACK');throw err}
      return this.listActivities()
    })
  }

  removeActivity(id:string):Activity[] {
    return this.durable(()=>{
      this.db.prepare("DELETE FROM activities WHERE id=? AND kind IN ('water','activity')").run(id)
      return this.listActivities()
    })
  }

  listPlanner(): PlanItem[] {
    return this.db.prepare('SELECT data FROM planner ORDER BY rowid').all()
      .map(row => readPlanItem(JSON.parse(String(row.data))))
  }

  savePlan(value: unknown, remove = false): PlanItem[] {
    const item = readPlanItem(value)
    return this.durable(() => {
      if (remove) this.db.prepare('DELETE FROM planner WHERE id=?').run(item.id)
      else this.db.prepare('INSERT INTO planner(id,data) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data')
        .run(item.id, JSON.stringify(item))
      return this.listPlanner()
    })
  }

  snapshot():TaskSnapshot{

    return validateTaskSnapshot({
      activities:this.listActivities(),
      planner:this.listPlanner(),
      tasks:this.db.prepare('SELECT * FROM tasks ORDER BY id').all(),
      traces:this.db.prepare('SELECT * FROM decision_traces ORDER BY id').all(),
      reminders:this.db.prepare('SELECT * FROM reminder_context_events ORDER BY id').all(),
      preferences:this.db.prepare('SELECT * FROM app_preferences').all()
    })
  }
  syncBase(scope:string):Record<string,number>{
    const row=this.db.prepare('SELECT versions FROM cognitive_sync_bases WHERE scope=?').get(scope)
    return row?JSON.parse(String(row.versions)):{}
  }
  saveSyncBase(scope:string,records:SyncRecord[]):void{
    const versions=Object.fromEntries(records.map(r=>[r.id,r.updatedAt]))
    this.durable(()=>this.db.prepare('INSERT INTO cognitive_sync_bases(scope,versions) VALUES(?,?) ON CONFLICT(scope) DO UPDATE SET versions=excluded.versions').run(scope,JSON.stringify(versions)))
  }
  collectSyncRecords():SyncRecord[]{
    const heads=this.db.prepare('SELECT record_json FROM cognitive_sync_heads').all().map(r=>JSON.parse(String(r.record_json)) as SyncRecord)
    const next=reviseHeads(snapshotRecords(this.snapshot()),heads)
    if(JSON.stringify(heads)!==JSON.stringify(next))this.durable(()=>this.writeSyncHeads(next))
    return next
  }
  private writeSyncHeads(records:SyncRecord[]):void{
    const stmt=this.db.prepare('INSERT INTO cognitive_sync_heads(id,record_json) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET record_json=excluded.record_json')
    for(const r of records)stmt.run(r.id,JSON.stringify(r))
  }
  applySyncRecords(records:SyncRecord[]):void{
    const heads=new Map(this.collectSyncRecords().map(r=>[r.id,r]))
    const changed=records.filter(r=>cognitiveRecord(r)&&(!heads.has(r.id)||r.updatedAt>heads.get(r.id)!.updatedAt))
    if(changed.length)this.replaceSnapshot(applyCognitive(this.snapshot(),changed),changed)
  }
  replaceSnapshot(value:unknown, syncHeads:SyncRecord[]=[]):void{
    const data=validateTaskSnapshot(value)
    this.durable(()=>{
      this.db.exec('BEGIN IMMEDIATE')
      try{
        this.db.exec('DELETE FROM tasks; DELETE FROM app_preferences; DELETE FROM planner; DELETE FROM activities;')
        for(const a of data.activities??[])this.insertActivity(a)
        const insertPlan = this.db.prepare('INSERT INTO planner(id,data) VALUES(?,?)')
        for (const item of data.planner ?? []) insertPlan.run(item.id,JSON.stringify(item))
        const task=this.db.prepare('INSERT INTO tasks(id,title,due_at,importance,workload_hours,status,created_at,remind_minutes,reminded_at,in_progress,reminder_offsets,sent_offsets,completed_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)')
        for(const r of data.tasks)task.run(r.id,r.title,r.due_at,r.importance,r.workload_hours,r.status,r.created_at,r.remind_minutes,r.reminded_at,r.in_progress??0,r.reminder_offsets??null,r.sent_offsets??null,r.completed_at??null)
        const trace=this.db.prepare('INSERT INTO decision_traces(id,task_id,score,priority,method,trace_json,created_at) VALUES(?,?,?,?,?,?,?)')
        for(const r of data.traces)trace.run(r.id,r.task_id,r.score,r.priority,r.method,r.trace_json,r.created_at)
        const reminder=this.db.prepare('INSERT INTO reminder_context_events(id,task_id,decision_json,delivered_at) VALUES(?,?,?,?)')
        for(const r of data.reminders)reminder.run(r.id,r.task_id,r.decision_json,r.delivered_at)
        for(const r of data.preferences)this.db.prepare('INSERT INTO app_preferences(id,data_json,updated_at) VALUES(?,?,?)').run(r.id,r.data_json,r.updated_at)
        this.writeSyncHeads(syncHeads)
        assertDatabase(this.db);this.db.exec('COMMIT')
      }catch(error){this.db.exec('ROLLBACK');throw error}
    })
  }

  getPreferences(): UserPreferences {
    const row = this.db.prepare('SELECT data_json FROM app_preferences WHERE id = 1').get() as { data_json: string } | undefined
    return row ? validatePreferences(JSON.parse(row.data_json)) : { ...DEFAULT_PREFERENCES }
  }

  savePreferences(input: unknown, now: Date = new Date()): UserPreferences {
    return this.durable(()=>this.writePreferences(input,now))
  }

  private writePreferences(input: unknown, now: Date): UserPreferences {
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

  saveConfirmed(preview: TaskPreview, now: Date = new Date(), reminderMinutes: number|number[] = this.getPreferences().defaultReminderMinutes): TaskRecord {
    return this.durable(()=>this.writeConfirmed(preview,now,reminderMinutes))
  }

  private writeConfirmed(preview: TaskPreview, now: Date, reminderMinutes: number|number[]): TaskRecord {
    const offsets=normalizedOffsets(reminderMinutes)
    const taskId = randomUUID()
    const traceId = randomUUID()
    const createdAt = now.toISOString()
    this.db.exec('BEGIN IMMEDIATE')
    try {
      this.db
        .prepare(
          `
        INSERT INTO tasks (id, title, due_at, importance, workload_hours, created_at, remind_minutes, reminder_offsets)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `
        )
        .run(
          taskId,
          preview.draft.title,
          preview.draft.dueAt,
          preview.draft.importance,
          preview.draft.workloadHours,
          createdAt,
          offsets[0]??0, JSON.stringify(offsets)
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
      remindMinutes: offsets[0]??0, reminderOffsets:offsets,
      priority: preview.decision.priority
    }
  }

  /** Transactional update: preserve identity + status, reset the reminder receipt,
   * and append a new explainable trace. The Preview/Confirm service controls access.
   */
  updateConfirmed(taskId: string, preview: TaskPreview, now: Date = new Date(), reminders?:number[]): TaskRecord {
    return this.durable(()=>this.writeUpdate(taskId,preview,now,reminders))
  }

  private writeUpdate(taskId: string, preview: TaskPreview, now: Date, reminders?:number[]): TaskRecord {
    const previous = this.getTask(taskId)
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const updated = this.db.prepare(`UPDATE tasks
        SET title = ?, due_at = ?, importance = ?, workload_hours = ?, reminded_at = CASE WHEN due_at = ? THEN reminded_at ELSE NULL END, sent_offsets = CASE WHEN due_at = ? THEN sent_offsets ELSE NULL END
        WHERE id = ?`).run(preview.draft.title, preview.draft.dueAt,
          preview.draft.importance, preview.draft.workloadHours, preview.draft.dueAt, preview.draft.dueAt, taskId)
      if (updated.changes !== 1) throw new Error('Task not found.')
      if(reminders!==undefined)this.writeReminderOffsets(taskId,normalizedOffsets(reminders))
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
    return this.setWorkflow(taskId, completed ? 'done' : 'todo')
  }

  setWorkflow(taskId: string, workflow: 'todo' | 'doing' | 'done'): TaskRecord {
    return this.durable(() => {
      const done = workflow === 'done'
      const change = this.db.prepare(`
        UPDATE tasks SET status = ?, in_progress = ?,
          completed_at = CASE
            WHEN ? = 0 THEN NULL
            WHEN status = 'completed' THEN completed_at
            ELSE ?
          END
        WHERE id = ?
      `).run(done ? 'completed' : 'pending', workflow === 'doing' ? 1 : 0,
        Number(done), new Date().toISOString(), taskId)
      if (change.changes !== 1) throw new Error('Task not found.')
      return this.getTask(taskId)
    })
  }

  controlFocus(action:'start'|'pause'|'resume'|'reset'|'finish',seconds?:number, now:Date=new Date()):UserPreferences {
    const prefs=this.getPreferences()
    const remaining=prefs.focusUntil?Math.max(0,Math.ceil((Date.parse(prefs.focusUntil)-now.getTime())/1000)):prefs.focusPausedSeconds??0
    const persist=(next:UserPreferences,at:Date):UserPreferences=>this.durable(()=>{
      this.db.exec('BEGIN IMMEDIATE')
      try{
        const start=at.getTime()
        this.db.prepare("UPDATE activities SET end=max(start,?) WHERE kind='focus' AND end>?").run(start,start)
        if(next.focusUntil && Date.parse(next.focusUntil)>start)
          this.insertActivity({id:randomUUID(),kind:'focus',start,end:Date.parse(next.focusUntil),ml:0,title:'Focus'})
        const result=this.writePreferences(next,at)
        this.db.exec('COMMIT')
        return result
      }catch(error){this.db.exec('ROLLBACK');throw error}
    })
    if(action==='start'){
      if(typeof seconds!=='number'||!Number.isInteger(seconds)||seconds<60||seconds>10800)throw new Error('Choose 1 to 180 minutes.')
      return persist({...prefs,focusUntil:new Date(now.getTime()+seconds*1000).toISOString(),focusSeconds:seconds,focusPausedSeconds:null},now)
    }
    if(action==='pause'&&prefs.focusUntil&&remaining>0)return persist({...prefs,focusUntil:null,focusSeconds:prefs.focusSeconds??remaining,focusPausedSeconds:remaining},now)
    if(action==='resume'&&!prefs.focusUntil&&remaining>0)return persist({...prefs,focusUntil:new Date(now.getTime()+remaining*1000).toISOString(),focusPausedSeconds:null},now)
    if(action==='finish'&&remaining>0)return persist({...prefs,focusUntil:now.toISOString(),focusPausedSeconds:null},now)
    if(action==='reset')return persist({...prefs,focusUntil:null,focusSeconds:undefined,focusPausedSeconds:null},now)
    return prefs
  }

  exportTasks(){return {version:1,exportedAt:new Date().toISOString(),tasks:this.listTasks().map(task=>({task,traces:this.listDecisionTraces(task.id),reminders:this.getReminderContext(task.id).delivered})),preferences:this.getPreferences()}}
  clearTasks():void{this.durable(()=>this.db.exec('DELETE FROM tasks; DELETE FROM planner; DELETE FROM activities;'))}

  removeTask(taskId: string): void {
    this.durable(()=>this.writeRemove(taskId))
  }

  private writeRemove(taskId: string): void {
    const result = this.db.prepare('DELETE FROM tasks WHERE id = ?').run(taskId)
    if (result.changes !== 1) throw new Error('Task not found.')
  }

  setReminder(taskId: string, minutes: number | number[]): TaskRecord {
    const normalized=normalizedOffsets(minutes)
    return this.durable(()=>this.writeReminderOffsets(taskId,normalized))
  }
  private writeReminderOffsets(taskId:string,normalized:number[]):TaskRecord{
    const row=this.db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId) as TaskRow|undefined
    if(!row)throw new Error('Task not found.')
    const sent=sentOf(row).filter(n=>normalized.includes(n))
    this.db.prepare('UPDATE tasks SET remind_minutes=?, reminder_offsets=?, sent_offsets=?, reminded_at=NULL WHERE id=?').run(normalized[0]??0,JSON.stringify(normalized),JSON.stringify(sent),taskId)
    return this.getTask(taskId)
  }

  /** Each configured offset is persisted and acknowledged separately. */
  dueReminders(now: Date = new Date()): TaskRecord[] {
    const rows = this.db.prepare("SELECT * FROM tasks WHERE status = 'pending' AND remind_minutes <> 0").all() as TaskRow[]
    const preferences = this.getPreferences()
    return rows.flatMap(row=>{
      const task=fromRow(row)
      const next=offsetsOf(row).find(n=>!sentOf(row).includes(n)&&shouldDeliverReminder({...task,remindMinutes:n},preferences,now))
      return next===undefined?[]:[{...task,remindMinutes:next}]
    })
  }

  getReminderContext(taskId: string, now: Date = new Date()): {current: ReminderContext; delivered: {context: ReminderContext; at:string}[]} {
    const task=this.getTask(taskId)
    const delivered=this.db.prepare('SELECT decision_json, delivered_at FROM reminder_context_events WHERE task_id = ? ORDER BY delivered_at DESC LIMIT 10').all(taskId)
      .map(row=>({context:JSON.parse(String(row.decision_json)) as ReminderContext,at:String(row.delivered_at)}))
    const row=this.db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId) as TaskRow
    const next=offsetsOf(row).find(n=>!sentOf(row).includes(n))
    const current:ReminderContext=next===undefined&&offsetsOf(row).length?{action:'off',rule:'CTX-09',explanation:'All configured reminders have been delivered.'}:decideReminder({...task,remindMinutes:next??0},this.getPreferences(),now)
    return {current,delivered}
  }
  markReminded(taskId: string, now: Date = new Date(), context?: ReminderContext, offset?: number): void {
    this.durable(()=>{
      const row=this.db.prepare('SELECT * FROM tasks WHERE id=?').get(taskId) as TaskRow|undefined
      if(!row)return
      const offsets=offsetsOf(row),sent=sentOf(row),n=offset??offsets.find(x=>!sent.includes(x))
      if(n===undefined||!offsets.includes(n)||sent.includes(n))return
      sent.push(n)
      this.db.exec('BEGIN IMMEDIATE')
      try {
        this.db.prepare('UPDATE tasks SET reminded_at=?, sent_offsets=? WHERE id=?').run(sent.length===offsets.length?now.toISOString():null,JSON.stringify(sent),taskId)
        if(context)this.db.prepare('INSERT INTO reminder_context_events (id,task_id,decision_json,delivered_at) VALUES (?,?,?,?)').run(randomUUID(),taskId,JSON.stringify(context),now.toISOString())
        this.db.exec('COMMIT')
      }catch(error){this.db.exec('ROLLBACK');throw error}
    })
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

  constructor(dbPath: string, vault?: TaskVault) {
    this.store = new CognitiveStore(dbPath,vault)
  }

  clearTasks():void{this.store.clearTasks();this.pending.clear()}
  replaceSnapshot(value:unknown):void{this.store.replaceSnapshot(value);this.pending.clear()}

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
      originalSnapshot: JSON.stringify([original.title, original.dueAt, original.importance, original.workloadHours, original.status, original.remindMinutes, original.reminderOffsets])
    })
    return { ok: true, previewId, preview: outcome.preview }
  }

  /** No task can be written without a live, explicit preview/confirmation token. */
  confirm(previewId: string, now: Date = new Date(), reminderMinutes?: number|number[]): TaskRecord {
    if(reminderMinutes!==undefined)normalizedOffsets(reminderMinutes)
    const prepared = this.pending.get(previewId)
    if (!prepared) throw new Error('Unknown or already-used preview. Preview the task first.')
    this.pending.delete(previewId)
    if (now.getTime() - prepared.issuedAt > 15 * 60_000)
      throw new Error('Preview expired. Please preview again.')
    if (prepared.editTaskId) {
      const original = this.store.getTask(prepared.editTaskId)
      const snapshot = JSON.stringify([original.title, original.dueAt, original.importance, original.workloadHours, original.status, original.remindMinutes, original.reminderOffsets])
      if (snapshot !== prepared.originalSnapshot) throw new Error('Task changed since preview. Review the updated task first.')
    }
    const existing = this.store.listTasks().filter(x => x.id !== prepared.editTaskId)
    const updated = previewTask(prepared.preview.draft, existing, now)
    if (!updated.ok) throw new Error(updated.issues.map((x) => x.message).join(' '))
    return prepared.editTaskId
      ? this.store.updateConfirmed(prepared.editTaskId, updated.preview, now,Array.isArray(reminderMinutes)?reminderMinutes:undefined)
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