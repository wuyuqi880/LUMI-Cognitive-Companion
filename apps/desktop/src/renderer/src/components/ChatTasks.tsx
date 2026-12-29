import type { ChatTask } from '../../../shared/chat-types'
import { nearDay, prettyTime } from '../../../shared/design/dates'

type Props = {
  tasks: ChatTask[]
  /** Home has room for a few; the Chat page shows them all. */
  most?: number
  known: (id: string) => boolean
  onOpen: (task: ChatTask) => void
  onMore: () => void
}

/** An answer about tasks is a short list. A press opens the task, or its reasoning when the question was why. */
export function ChatTasks({ tasks, most, known, onOpen, onMore }: Props): React.JSX.Element {
  const shown = most && tasks.length > most + 1 ? tasks.slice(0, most) : tasks
  return (
    <div className="lh-tasks">
      {shown.map((task) => (
        <button type="button" key={task.id} disabled={!known(task.id)} onClick={() => onOpen(task)}>
          <span>
            <strong>{task.title}</strong>
            <small>{task.why ?? nearDay(task.dueAt) + ' · ' + prettyTime(task.dueAt)}</small>
          </span>
          {task.priority && (
            <i className={'l3-priority p-' + task.priority.toLowerCase().replace(' ', '-')}>
              {task.priority}
            </i>
          )}
        </button>
      ))}
      {shown.length < tasks.length && (
        <button type="button" className="more" onClick={onMore}>
          {tasks.length - shown.length} more in Chat
        </button>
      )}
    </div>
  )
}
