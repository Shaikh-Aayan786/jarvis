import type { AgentStatus } from '../types'

export const STATUS_COLOR: Record<AgentStatus, string> = {
  IDLE: '#60a5fa', WORKING: '#22d3ee', THINKING: '#c084fc', WAITING: '#fbbf24', COMPLETED: '#34d399', ERROR: '#f87171',
}
const FILE_MARK = '\n\n--- Attached file: '
export const MAX_FILE_CHARS = 6000
/** Earlier chat results travel with a task the same way, and are also kept out of its title. */
export const CONTEXT_MARK = '\n\nThe last result given to the person in this chat, in case the task refers to it:\n'

/** A task with an attached file travels as one string, so queueing and retry just work. */
export const withFile = (task: string, file: { name: string; text: string }) => `${task}${FILE_MARK}${file.name} ---\n${file.text}`

/** What to show on screen: the task and the file name, not the file's contents. */
export const title = (task: string) => {
  const [ask, file] = task.split(CONTEXT_MARK)[0].split(FILE_MARK)
  return file ? `${ask} (file: ${file.split(' ---\n')[0]})` : ask
}

export const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
export const duration = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
