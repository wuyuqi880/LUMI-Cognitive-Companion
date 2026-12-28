import { fuzzyInputs, reminderOutcome, ruleText } from '../../../shared/reasoning-text'
import { Icon } from './Icon'

type Rule = { ruleId: string; strength: number; consequent: string }
type Context = { action: string; rule: string; explanation: string }
export type ReasonedTask = { title: string; dueAt: string; importance: number; workloadHours: number }
export type ReasonedDecision = {
  priority: string; score: number; explanation: string; activatedRules: Rule[]
  inputs: { deadline: Record<string, number>; importance: Record<string, number>; workload: Record<string, number> }
}

const percent = (value: number): number => Math.round(value * 100)
function Meter({ label, value }: { label: string; value: number }): React.JSX.Element {
  return <div className="l3-meter"><span>{label}</span><i><b style={{ width: percent(value) + '%' }}/></i><em>{percent(value)}%</em></div>
}

/** The saved decision in reading order: result, inputs, rules, then the engine's own wording. */
export function ReasoningDetail({ task, decision, reminder }: {
  task?: ReasonedTask; decision: ReasonedDecision; reminder: { current: Context; delivered: { context: Context; at: string }[] } | null
}): React.JSX.Element {
  const due = task && new Date(task.dueAt)
  const rules = [...decision.activatedRules].sort((a, b) => b.strength - a.strength).slice(0, 5)
  return <>
    <div className="l3-decision-score"><div><span>Suggested priority</span><strong className={'l3-priority p-' + decision.priority.toLowerCase().replace(' ', '-')}>{decision.priority}</strong></div><b>{decision.score.toFixed(1)}<small>/100</small></b></div>
    <div className="l3-score-line" aria-hidden="true"><i style={{ left: decision.score + '%' }}/><span>Low</span><span>Medium</span><span>High</span><span>Very High</span></div>
    {task && due && <p>{task.title} is due {due.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} at {due.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}, with importance {task.importance}/5 and about {task.workloadHours} h of work.</p>}
    <h3>What LUMI saw</h3>
    <div className="l3-fuzzy-row">{fuzzyInputs.map(input => <div className="l3-fuzzy" key={input.key}><h4>{input.title}</h4>
      {Object.entries(input.names).map(([key, name]) => <Meter key={key} label={name} value={decision.inputs?.[input.key]?.[key] ?? 0}/>)}</div>)}</div>
    <h3>Rules that fired</h3>
    <div className="l3-rule-list">{rules.map(rule => <div key={rule.ruleId}><div><strong>{ruleText(rule)}</strong><code>{rule.ruleId}</code></div><Meter label={rule.consequent} value={rule.strength}/></div>)}</div>
    <details className="l3-reason-more"><summary>Full explanation</summary><p>{decision.explanation}</p></details>
    {reminder && <div className="l3-context-card"><h4><Icon name="bell" size={15}/> Its reminder</h4><strong>{reminderOutcome[reminder.current.action] ?? reminder.current.action}</strong><p>{reminder.current.explanation} <code>{reminder.current.rule}</code></p>
      {reminder.delivered.length > 0 && <><h4>Recent deliveries</h4>{reminder.delivered.slice(0, 3).map(item => <p key={item.at}><small>{new Date(item.at).toLocaleString()} · {item.context.rule}</small><span>{item.context.explanation}</span></p>)}</>}</div>}
    <p className="l3-page-subtitle">Calculated when the task was saved. A suggestion only: LUMI never moves your deadline.</p>
  </>
}
