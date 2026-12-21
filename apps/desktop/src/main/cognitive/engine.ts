/**
 * LUMI's team-owned explainable task-priority proof of concept.
 * Deliberately deterministic, offline and independent of the LLM and pet UI.
 * The membership curves and policy thresholds are DESIGN CHOICES, not results.
 */

export type Priority = 'Low' | 'Medium' | 'High' | 'Very High'
export type TaskDraft = {
  title: string
  dueAt: string
  importance: number // 1..5
  workloadHours: number // 0.5..40
}

export type ValidationIssue = { ruleId: string; message: string }
export type FuzzyRuleTrace = {
  ruleId: string
  deadline: string
  importance: string
  workload: string
  consequent: Priority
  strength: number
}

export type PriorityDecision = {
  priority: Priority
  score: number // 0..100, centroid of aggregated fuzzy output
  hoursRemaining: number
  inputs: {
    deadline: Record<string, number>
    importance: Record<string, number>
    workload: Record<string, number>
  }
  activatedRules: FuzzyRuleTrace[]
  explanation: string
  method: 'mamdani-centroid-v1'
}

export type ScheduleConflict = { title:string; dueAt:string; kind:'same-deadline'|'estimated-work-overlap'; message:string }
export type TaskPreview = {
  conflicts: ScheduleConflict[]
  draft: TaskDraft
  decision: PriorityDecision
  policyRules: string[]
  requiresConfirmation: true
}
export type PreviewResult =
  { ok: false; issues: ValidationIssue[] } | { ok: true; preview: TaskPreview }

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value))
const round = (value: number, digits = 3): number => Number(value.toFixed(digits))
const lowShoulder = (value: number, full: number, zero: number): number =>
  value <= full ? 1 : value >= zero ? 0 : clamp01((zero - value) / (zero - full))
const highShoulder = (value: number, zero: number, full: number): number =>
  value <= zero ? 0 : value >= full ? 1 : clamp01((value - zero) / (full - zero))
const triangle = (value: number, left: number, peak: number, right: number): number =>
  value <= left || value >= right
    ? 0
    : value === peak
      ? 1
      : value < peak
        ? clamp01((value - left) / (peak - left))
        : clamp01((right - value) / (right - peak))

/** Explicit timezone offset required to prevent locale-dependent due dates. */
export function validateDraft(
  input: unknown,
  now: Date = new Date(),
  existing: Pick<TaskDraft, 'title' | 'dueAt'>[] = []
): { draft?: TaskDraft; issues: ValidationIssue[] } {
  const issues: ValidationIssue[] = []
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { issues: [{ ruleId: 'POL-001', message: 'Task details must be an object.' }] }
  }

  const raw = input as Record<string, unknown>
  const title = typeof raw.title === 'string' ? raw.title.trim().replace(/\s+/g, ' ') : ''
  if (title.length < 3 || title.length > 120) {
    issues.push({ ruleId: 'POL-002', message: 'Title must contain 3–120 characters.' })
  }

  const dateText = typeof raw.dueAt === 'string' ? raw.dueAt : ''
  const hasOffset = /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/i.test(
    dateText
  )
  const dueEpoch = hasOffset ? Date.parse(dateText) : NaN
  if (!Number.isFinite(dueEpoch)) {
    issues.push({
      ruleId: 'POL-003',
      message: 'Deadline must be a valid ISO date/time with timezone (Z or +08:00).'
    })
  } else if (dueEpoch <= now.getTime()) {
    issues.push({ ruleId: 'POL-004', message: 'Deadline must be in the future.' })
  }

  const importance = raw.importance
  if (
    typeof importance !== 'number' ||
    !Number.isInteger(importance) ||
    importance < 1 ||
    importance > 5
  ) {
    issues.push({ ruleId: 'POL-005', message: 'Importance must be an integer from 1 to 5.' })
  }
  const workloadHours = raw.workloadHours
  if (
    typeof workloadHours !== 'number' ||
    !Number.isFinite(workloadHours) ||
    workloadHours < 0.5 ||
    workloadHours > 40
  ) {
    issues.push({ ruleId: 'POL-006', message: 'Workload must be between 0.5 and 40 hours.' })
  }

  if (
    Number.isFinite(dueEpoch) &&
    title.length >= 3 &&
    existing.some(
      (task) =>
        task.title.trim().toLowerCase() === title.toLowerCase() &&
        Date.parse(task.dueAt) === dueEpoch
    )
  ) {
    issues.push({
      ruleId: 'POL-007',
      message: 'An identical task with this deadline already exists.'
    })
  }
  if (issues.length > 0) return { issues }
  return {
    issues,
    draft: {
      title,
      dueAt: new Date(dueEpoch).toISOString(),
      importance: importance as number,
      workloadHours: workloadHours as number
    }
  }
}

const deadlineLabels = ['far', 'soon', 'near'] as const
const importanceLabels = ['low', 'medium', 'high'] as const
const workloadLabels = ['small', 'medium', 'large'] as const
const priorityLabels: Priority[] = ['Low', 'Medium', 'High', 'Very High']

function outputMembership(label: Priority, x: number): number {
  switch (label) {
    case 'Low':
      return lowShoulder(x, 15, 40)
    case 'Medium':
      return triangle(x, 25, 48, 68)
    case 'High':
      return triangle(x, 56, 76, 91)
    case 'Very High':
      return highShoulder(x, 80, 96)
  }
}

/**
 * 27 Mamdani-style IF/THEN rules. Antecedents use min, consequents
 * use clipping, aggregation uses max, defuzzification uses centroid.
 * Deadline: <=1 day near; ~4 days soon; >=14 days far.
 */
export function inferPriority(draft: TaskDraft, now: Date = new Date()): PriorityDecision {
  const hoursRemaining = (Date.parse(draft.dueAt) - now.getTime()) / 3_600_000
  if (
    !Number.isFinite(hoursRemaining) ||
    hoursRemaining <= 0 ||
    !Number.isFinite(draft.importance) ||
    draft.importance < 1 ||
    draft.importance > 5 ||
    !Number.isFinite(draft.workloadHours) ||
    draft.workloadHours < 0.5 ||
    draft.workloadHours > 40
  ) {
    throw new Error('Priority inference requires a validated future task.')
  }

  const days = hoursRemaining / 24
  const deadline = {
    far: highShoulder(days, 7, 14),
    soon: triangle(days, 1, 4, 10),
    near: lowShoulder(days, 1, 3)
  }
  const importance = {
    low: lowShoulder(draft.importance, 1, 3),
    medium: triangle(draft.importance, 1, 3, 5),
    high: highShoulder(draft.importance, 3, 5)
  }
  const workload = {
    small: lowShoulder(draft.workloadHours, 1, 4),
    medium: triangle(draft.workloadHours, 1, 5, 10),
    large: highShoulder(draft.workloadHours, 7, 12)
  }

  const activatedRules: FuzzyRuleTrace[] = []
  for (const [dIndex, d] of deadlineLabels.entries()) {
    for (const [iIndex, i] of importanceLabels.entries()) {
      for (const [wIndex, w] of workloadLabels.entries()) {
        const strength = Math.min(deadline[d], importance[i], workload[w])
        if (strength <= 0) continue
        // Urgency and importance each count twice; effort breaks ties.
        const weighted = 2 * dIndex + 2 * iIndex + 0.7 * wIndex
        const band = weighted <= 2 ? 0 : weighted <= 4.8 ? 1 : weighted <= 7.2 ? 2 : 3
        activatedRules.push({
          ruleId: `FZ-${d.toUpperCase()}-${i.toUpperCase()}-${w.toUpperCase()}`,
          deadline: d,
          importance: i,
          workload: w,
          consequent: priorityLabels[band],
          strength: round(strength)
        })
      }
    }
  }

  let numerator = 0
  let denominator = 0
  for (let x = 0; x <= 100; x += 1) {
    const aggregated = activatedRules.reduce(
      (highest, rule) =>
        Math.max(highest, Math.min(rule.strength, outputMembership(rule.consequent, x))),
      0
    )
    numerator += x * aggregated
    denominator += aggregated
  }
  if (denominator === 0) throw new Error('No fuzzy rules activated for the supplied inputs.')
  const score = round(numerator / denominator, 2)
  const priority: Priority =
    score < 30 ? 'Low' : score < 55 ? 'Medium' : score < 78 ? 'High' : 'Very High'

  const topRule = activatedRules.reduce((best, rule) =>
    rule.strength > best.strength ? rule : best
  )
  const explanation =
    `Deadline is ${round(days, 1)} day(s) away, importance is ${draft.importance}/5, ` +
    `and estimated effort is ${draft.workloadHours} hour(s). ` +
    `Rule ${topRule.ruleId} was strongest (activation ${topRule.strength}). ` +
    `The aggregated fuzzy output produces priority ${priority} (${score}/100). ` +
    'This is a suggestion, not an automatic calendar change.'

  return {
    priority,
    score,
    hoursRemaining: round(hoursRemaining, 2),
    inputs: { deadline, importance, workload },
    activatedRules,
    explanation,
    method: 'mamdani-centroid-v1'
  }
}

export function scheduleConflicts(draft:TaskDraft,existing:(Pick<TaskDraft,'title'|'dueAt'>&Partial<Pick<TaskDraft,'workloadHours'>>&{status?:string})[],now:Date):ScheduleConflict[]{
  const end=Date.parse(draft.dueAt),start=Math.max(now.getTime(),end-draft.workloadHours*3600000);const out:ScheduleConflict[]=[]
  for(const task of existing){if(task.status==='completed')continue;const otherEnd=Date.parse(task.dueAt);if(!Number.isFinite(otherEnd)||otherEnd<=now.getTime())continue;const hours=task.workloadHours;const same=otherEnd===end;const overlap=typeof hours==='number'&&Number.isFinite(hours)&&hours>0&&Math.max(start,now.getTime(),otherEnd-hours*3600000)<Math.min(end,otherEnd);if(same||overlap)out.push({title:task.title,dueAt:task.dueAt,kind:same?'same-deadline':'estimated-work-overlap',message:same?'Same deadline as '+task.title+'.':'Estimated work time may overlap '+task.title+'. Review your workload.'})}
  return out.slice(0,8)
}

/** Preview must precede an explicit confirmation; this function never saves. */
export function previewTask(
  input: unknown,
  existing: (Pick<TaskDraft,'title'|'dueAt'>&Partial<Pick<TaskDraft,'workloadHours'>>&{status?:string})[] = [],
  now: Date = new Date()
): PreviewResult {
  const { draft, issues } = validateDraft(input, now, existing)
  if (!draft) return { ok: false, issues }
  return {
    ok: true,
    preview: {
      draft,
      conflicts: scheduleConflicts(draft,existing,now),
      decision: inferPriority(draft, now),
      policyRules: [
        'POL-002',
        'POL-003',
        'POL-004',
        'POL-005',
        'POL-006',
        'POL-007',
        'POL-008-CONFIRM'
      ],
      requiresConfirmation: true
    }
  }
}

export function simpleThresholdPriority(draft: TaskDraft, now: Date): Priority {
  const hours = (Date.parse(draft.dueAt) - now.getTime()) / 3_600_000
  if (hours <= 24) return 'Very High'
  if (hours <= 72) return 'High'
  if (hours <= 168) return 'Medium'
  return 'Low'
}
