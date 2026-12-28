/** Plain wording for saved decisions. The rules, thresholds and scores stay in the engine. */
type FuzzyRule = { ruleId: string; deadline?: string; importance?: string; workload?: string }

const deadlines: Record<string, string> = { far: 'Far deadline', soon: 'Deadline soon', near: 'Near deadline' }
const importances: Record<string, string> = { low: 'low importance', medium: 'medium importance', high: 'high importance' }
const efforts: Record<string, string> = { small: 'small effort', medium: 'medium effort', large: 'large effort' }

/** "FZ-NEAR-HIGH-SMALL" reads as "Near deadline, high importance, small effort". */
export function ruleText(rule: FuzzyRule): string {
  const [, near = '', high = '', small = ''] = rule.ruleId.toLowerCase().split('-')
  const parts = [deadlines[rule.deadline ?? near], importances[rule.importance ?? high], efforts[rule.workload ?? small]]
  return parts.every(Boolean) ? parts.join(', ') : rule.ruleId
}
export const fuzzyInputs = [
  { key: 'deadline', title: 'Deadline', names: { far: 'Far', soon: 'Soon', near: 'Near' } },
  { key: 'importance', title: 'Importance', names: { low: 'Low', medium: 'Medium', high: 'High' } },
  { key: 'workload', title: 'Effort', names: { small: 'Small', medium: 'Medium', large: 'Large' } }
] as const
export const reminderOutcome: Record<string, string> = {
  wait: 'Not time yet', notify: 'Send the reminder', silent: 'Show it silently',
  defer: 'Wait until allowed', off: 'Reminder off', expired: 'Too late to remind'
}
