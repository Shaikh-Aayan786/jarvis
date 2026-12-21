/** Keeps real-AI work in this browser's storage so answers survive a restart. */
import { title } from '../utils/format'
import type { Agent, Task } from '../types'

const KEY = 'jarvis-work'
const TASKS = 'jarvis-tasks'
type Saved = Pick<Agent, 'status' | 'currentTask' | 'progress' | 'output' | 'taskHistory' | 'queue' | 'lastActivity'>

const read = (): Record<string, Saved> => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { return {} }
}

export function restore(agent: Agent): Agent {
  const saved = read()[agent.id]
  if (!saved) return agent
  const next = { ...agent, ...saved }
  // a task that was still running when the page closed did not finish
  if (next.status === 'THINKING' || next.status === 'WORKING' || next.status === 'WAITING')
    return { ...next, status: 'ERROR', progress: 0, lastActivity: 'Interrupted before finishing. Press Resume to run it again' }
  return next
}

export function save(agents: Agent[]) {
  const data = Object.fromEntries(agents.map((a) => [a.id, {
    status: a.status, progress: a.progress, output: a.output, queue: a.queue, lastActivity: a.lastActivity,
    // a finished task no longer needs the text of its attached file
    currentTask: a.status === 'COMPLETED' && a.currentTask ? title(a.currentTask) : a.currentTask,
    taskHistory: a.taskHistory.slice(0, 10),
  } satisfies Saved]))
  try { localStorage.setItem(KEY, JSON.stringify(data)) } catch { /* storage full or blocked */ }
}

export function restoreTasks(): Task[] {
  try {
    // work that was still open when the page closed is settled against the restored agents
    return (JSON.parse(localStorage.getItem(TASKS) ?? '[]') as Task[]).filter((t) => t.id && !t.simulated)
  } catch { return [] }
}

export function saveTasks(tasks: Task[]) {
  // a finished task no longer needs the text of its attached file
  const data = tasks.slice(0, 60).map((t) => (t.status === 'Completed' ? { ...t, text: t.title } : t))
  try { localStorage.setItem(TASKS, JSON.stringify(data)) } catch { /* storage full or blocked */ }
}

export const clearSaved = () => { localStorage.removeItem(KEY); localStorage.removeItem(TASKS) }
