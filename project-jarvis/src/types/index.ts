export type AgentStatus = 'IDLE' | 'WORKING' | 'THINKING' | 'WAITING' | 'COMPLETED' | 'ERROR'
export type AvatarShape = 'research' | 'code' | 'data' | 'creative' | 'automation' | 'assistant'
export type Vec3 = [number, number, number]

export interface LogEntry { at: number; text: string; status: AgentStatus }
export interface TaskRecord { title: string; outcome: 'completed' | 'stopped'; at: number; output?: string }

export type TaskStatus = 'Waiting for approval' | 'Assigned' | 'Processing' | 'Completed' | 'Failed' | 'Cancelled'
export type Priority = 'High' | 'Normal' | 'Low'
export const PRIORITIES: Priority[] = ['High', 'Normal', 'Low']

/** One piece of work in the shared task list. */
export interface Task {
  id: string            // T-0001
  title: string         // what is shown; never the text of an attached file
  text: string          // what the agent receives
  agentId: string
  category: string
  priority: Priority
  createdAt: number
  startedAt: number     // moved forward on retry, so old history is not mistaken for this run
  status: TaskStatus
  progress: number
  output: string
  error: string
  simulated: boolean
}

export interface AgentConfig {
  id: string
  code: string          // A-01
  name: string
  role: string          // department
  category: string      // task category this agent handles
  description: string   // one line, used to route work
  responsibilities: string[]
  status: AgentStatus
  currentTask: string | null
  progress: number
  lastActivity: string
  workstationPosition: Vec3
  visualTheme: { color: string; shape: AvatarShape }
  activityHistory: LogEntry[]
}

export interface Agent extends AgentConfig {
  elapsed: number
  lastActivityAt: number
  queue: string[]
  taskHistory: TaskRecord[]
  paused: boolean
  phaseTicks: number
  output: string
}

export interface ActivityEvent {
  id: number
  agentId: string
  agentName: string
  text: string
  status: AgentStatus
  at: number
}

/** A document the user chose to add to the Knowledge Library. */
export interface LibraryDoc { id: string; name: string; category: string; size: number; addedAt: number; text: string }
export type PanelId = 'agents' | 'tasks' | 'archive' | 'lab' | 'monitor' | 'activity' | 'settings' | 'assistant'
