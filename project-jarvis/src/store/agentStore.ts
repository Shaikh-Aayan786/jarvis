import { create } from 'zustand'
import { AGENT_CONFIGS } from '../data/agents'
import { WORK_STEPS } from '../data/activities'
import type { ActivityEvent, Agent, AgentStatus, Priority, Task } from '../types'
import { beep } from '../utils/sound'
import { useUi } from './uiStore'
import * as live from './liveRunner'
import { restore, restoreTasks, save, saveTasks } from './saved'
import { title } from '../utils/format'

const isLive = () => useUi.getState().settings.live

let eventId = 0

const freshAgents = (): Agent[] => AGENT_CONFIGS.map((c, i) => ({
  ...c,
  // real agents start empty: no mock tasks
  ...(isLive() ? { status: 'IDLE' as const, currentTask: null, progress: 0, lastActivity: 'Ready for a task' } : {}),
  output: '',
  elapsed: c.currentTask && !isLive() ? 90 + i * 47 : 0,
  lastActivityAt: Date.now(),
  queue: [], taskHistory: [], paused: false, phaseTicks: 0,
  activityHistory: [{ at: Date.now(), text: isLive() ? 'Ready for a task' : c.lastActivity, status: isLive() ? 'IDLE' : c.status }],
}))

const makeAgents = () => (isLive() ? freshAgents().map(restore) : freshAgents())
const makeTasks = () => (isLive() ? restoreTasks() : [])

const toEvent = (a: Agent, text: string, status: AgentStatus): ActivityEvent =>
  ({ id: ++eventId, agentId: a.id, agentName: a.name, text, status, at: Date.now() })

const seedEvents = () => makeAgents().map((a) => toEvent(a, a.lastActivity, a.status))

/** Apply a change to an agent and record it in its log. */
function log(a: Agent, patch: Partial<Agent>, text: string, out: ActivityEvent[]): Agent {
  const next = { ...a, ...patch, lastActivity: text, lastActivityAt: Date.now() }
  next.activityHistory = [{ at: Date.now(), text, status: next.status }, ...a.activityHistory].slice(0, 30)
  out.push(toEvent(next, text, next.status))
  return next
}

const begin = (a: Agent, task: string, out: ActivityEvent[]) =>
  log(a, { status: 'THINKING', currentTask: task, progress: 0, elapsed: 0, paused: false, phaseTicks: 0 }, `Planning (simulated): ${task}`, out)

const OPEN = new Set(['Assigned', 'Processing', 'Failed'])
const RANK: Record<Priority, number> = { High: 0, Normal: 1, Low: 2 }

/**
 * Brings the task list in line with what the agents are really doing. A task is only
 * marked completed when its agent finished it, so the list cannot show work that was not done.
 */
function sync(agents: Agent[], tasks: Task[]): Task[] {
  let next = tasks
  const current = new Set<string>() // agents whose current task already belongs to an older record
  for (let i = tasks.length - 1; i >= 0; i--) { // oldest first
    const t = tasks[i]
    const a = agents.find((x) => x.id === t.agentId)
    if (!a) continue
    const isCurrent = a.currentTask !== null && title(a.currentTask) === t.title && !current.has(a.id)
    if (t.status === 'Completed' && isCurrent && a.status === 'COMPLETED') current.add(a.id)
    if (!OPEN.has(t.status)) continue
    let patch: Partial<Task> | null = null
    if (isCurrent) {
      current.add(a.id)
      patch = a.status === 'COMPLETED' ? { status: 'Completed', progress: 100, output: a.output || t.output, error: '' }
        : a.status === 'ERROR' ? { status: 'Failed', progress: a.progress, error: a.lastActivity }
        : a.status === 'WAITING' && !a.paused ? { status: 'Assigned', progress: a.progress, error: '' }
        : { status: 'Processing', progress: a.progress, error: '' }
    } else if (a.queue.includes(t.text)) patch = { status: 'Assigned', progress: 0, error: '' }
    else if (t.status !== 'Failed') {
      const record = a.taskHistory.find((r) => r.title === t.title && r.at >= t.startedAt)
      patch = record?.outcome === 'completed' ? { status: 'Completed', progress: 100, output: record.output ?? t.output, error: '' } : { status: 'Cancelled', progress: 0 }
    }
    if (patch && (Object.keys(patch) as (keyof Task)[]).some((k) => patch![k] !== t[k])) {
      if (next === tasks) next = [...tasks]
      next[i] = { ...t, ...patch }
    }
  }
  return next
}

/** Saved tasks are settled against the restored agents, so interrupted work shows as failed. */
const initial = () => { const agents = makeAgents(); return { agents, tasks: sync(agents, makeTasks()) } }

interface AgentState {
  agents: Agent[]
  events: ActivityEvent[]
  tasks: Task[]
  /** Gives a task to an agent now. Returns the task id. */
  assign: (id: string, task: string, priority?: Priority, taskId?: string) => string
  /** Records a task that waits for the user's approval. Returns the task id. */
  propose: (id: string, task: string, priority?: Priority) => string
  approve: (taskId: string) => void
  cancelTask: (taskId: string) => void
  retryTask: (taskId: string) => void
  setPriority: (taskId: string, priority: Priority) => void
  pause: (id: string) => void
  resume: (id: string) => void
  stop: (id: string) => void
  note: (text: string) => void
  tick: () => void
  reset: () => void
}

export const useAgents = create<AgentState>((set, get) => {
  const change = (id: string, fn: (a: Agent, out: ActivityEvent[]) => Agent) => {
    const out: ActivityEvent[] = []
    const agents = get().agents.map((a) => (a.id === id ? fn(a, out) : a))
    set({ agents, events: [...out.reverse(), ...get().events].slice(0, 80) })
    if (out.length) beep()
  }
  const host: live.Host = {
    get: (id) => get().agents.find((a) => a.id === id),
    patch: (id, patch, text) => {
      if (text) return change(id, (a, out) => log(a, patch, text, out))
      set({ agents: get().agents.map((a) => (a.id === id ? { ...a, ...patch } : a)) })
    },
  }
  const record = (agent: Agent, text: string, priority: Priority, status: Task['status']) => {
    const number = Math.max(0, ...get().tasks.map((t) => Number(t.id.slice(2)))) + 1
    const task: Task = {
      id: `T-${String(number).padStart(4, '0')}`, title: title(text), text, agentId: agent.id, category: agent.category, priority,
      createdAt: Date.now(), startedAt: Date.now(), status, progress: 0, output: '', error: '', simulated: !isLive(),
    }
    set({ tasks: [task, ...get().tasks].slice(0, 80) })
    return task.id
  }
  const patchTask = (taskId: string, patch: Partial<Task>) => set({ tasks: get().tasks.map((t) => (t.id === taskId ? { ...t, ...patch } : t)) })
  /** Waiting tasks run most urgent first; equal priority keeps its order. */
  const ordered = (agentId: string, queue: string[]) => {
    const rank = (text: string) => RANK[get().tasks.find((t) => t.agentId === agentId && t.text === text && t.status === 'Assigned')?.priority ?? 'Normal']
    return queue.map((text, i) => ({ text, i })).sort((a, b) => rank(a.text) - rank(b.text) || a.i - b.i).map((x) => x.text)
  }
  return {
    ...initial(),
    events: seedEvents(),
    assign: (id, task, priority = 'Normal', taskId) => {
      const agent = host.get(id)
      if (!agent) return ''
      if (taskId) patchTask(taskId, { status: 'Assigned', startedAt: Date.now(), progress: 0, error: '', output: '', simulated: !isLive() })
      const made = taskId ?? record(agent, task, priority, 'Assigned')
      if (isLive() && !live.isRunning(id)) live.start(host, id, task)
      else change(id, (a, out) =>
        isLive() || (a.currentTask && a.status !== 'COMPLETED')
          ? log(a, { queue: ordered(id, [...a.queue, task]) }, `Queued: ${title(task)}`, out)
          : begin(a, task, out))
      return made
    },
    propose: (id, task, priority = 'Normal') => {
      const agent = host.get(id)
      if (!agent) return ''
      get().note(`Waiting for your approval: ${title(task)} (${agent.name})`)
      return record(agent, task, priority, 'Waiting for approval')
    },
    approve: (taskId) => {
      const t = get().tasks.find((x) => x.id === taskId)
      if (t?.status === 'Waiting for approval') get().assign(t.agentId, t.text, t.priority, t.id)
    },
    cancelTask: (taskId) => {
      const t = get().tasks.find((x) => x.id === taskId)
      const a = t && host.get(t.agentId)
      if (!t || !a) return
      if (t.status === 'Waiting for approval') return patchTask(taskId, { status: 'Cancelled' })
      if (a.currentTask !== null && title(a.currentTask) === t.title && a.status !== 'COMPLETED') return get().stop(a.id)
      if (a.queue.includes(t.text)) change(a.id, (x, out) => log(x, { queue: x.queue.filter((q, i) => i !== x.queue.indexOf(t.text)) }, `Removed from the queue: ${t.title}`, out))
    },
    retryTask: (taskId) => {
      const t = get().tasks.find((x) => x.id === taskId)
      const a = t && host.get(t.agentId)
      if (!t || !a || (t.status !== 'Failed' && t.status !== 'Cancelled')) return
      patchTask(taskId, { startedAt: Date.now() })
      // an agent that is still stopped on this task simply runs it again
      if (a.status === 'ERROR' && a.currentTask !== null && title(a.currentTask) === t.title) return get().resume(a.id)
      get().assign(t.agentId, t.text, t.priority, t.id)
    },
    setPriority: (taskId, priority) => {
      const t = get().tasks.find((x) => x.id === taskId)
      if (!t) return
      patchTask(taskId, { priority })
      const a = host.get(t.agentId)
      if (a && a.queue.length > 1) host.patch(a.id, { queue: ordered(a.id, a.queue) })
    },
    pause: (id) => change(id, (a, out) =>
      !isLive() && (a.status === 'WORKING' || a.status === 'THINKING') ? log(a, { status: 'WAITING', paused: true }, 'Paused by you', out) : a),
    resume: (id) => {
      const agent = host.get(id)
      if (isLive()) { if (agent?.status === 'ERROR' && agent.currentTask) live.start(host, id, agent.currentTask); return }
      change(id, (a, out) =>
        a.status === 'WAITING' || a.status === 'ERROR' ? log(a, { status: 'WORKING', paused: false }, a.status === 'ERROR' ? 'Retrying the simulated task' : 'Resumed', out) : a)
    },
    stop: (id) => {
      live.cancel(id)
      change(id, (a, out) => a.currentTask ? log(a, {
        status: 'IDLE', currentTask: null, progress: 0, elapsed: 0, paused: false,
        taskHistory: a.status === 'COMPLETED' ? a.taskHistory : [{ title: title(a.currentTask), outcome: 'stopped', at: Date.now() }, ...a.taskHistory],
      }, `Stopped: ${title(a.currentTask)}`, out) : a)
      // real work that was waiting behind the stopped task carries on
      const after = host.get(id)
      if (isLive() && after?.queue.length) {
        const [next, ...queue] = after.queue
        live.start(host, id, next, queue)
      }
    },
    note: (text) => set({ events: [{ id: ++eventId, agentId: 'jarvis', agentName: 'JARVIS', text, status: 'COMPLETED' as const, at: Date.now() }, ...get().events].slice(0, 80) }),
    tick: () => {
      if (isLive()) {
        // real work reports its own progress; only the clock advances here
        if (get().agents.some(isActive)) set({ agents: get().agents.map((a) => (isActive(a) ? { ...a, elapsed: a.elapsed + 1 } : a)) })
        return
      }
      const out: ActivityEvent[] = []
      const agents = get().agents.map((a) => {
        const t = a.phaseTicks + 1
        if (a.status === 'THINKING')
          return t >= 4 ? log(a, { status: 'WORKING', phaseTicks: 0 }, 'Started the simulated task', out) : { ...a, phaseTicks: t, elapsed: a.elapsed + 1 }
        if (a.status === 'WORKING') {
          const progress = Math.min(100, a.progress + 0.5 + Math.random() * 1.6)
          const elapsed = a.elapsed + 1
          if (progress >= 100)
            return log(a, { status: 'COMPLETED', progress, elapsed, phaseTicks: 0, taskHistory: [{ title: a.currentTask!, outcome: 'completed', at: Date.now() }, ...a.taskHistory] }, `Completed a simulated task: ${a.currentTask}`, out)
          if (Math.random() < 0.001) return log(a, { status: 'ERROR', progress, elapsed }, 'Simulated error. Press Resume to retry', out)
          if (t >= 11 + Math.random() * 14) {
            const steps = WORK_STEPS[a.visualTheme.shape]
            return log(a, { progress, elapsed, phaseTicks: 0 }, steps[Math.floor(Math.random() * steps.length)], out)
          }
          return { ...a, progress, elapsed, phaseTicks: t }
        }
        if (a.status === 'COMPLETED') {
          if (t < 25) return { ...a, phaseTicks: t }
          const [next, ...queue] = a.queue
          return next ? begin({ ...a, queue }, next, out) : log(a, { status: 'IDLE', currentTask: null, progress: 0, elapsed: 0, phaseTicks: 0 }, 'Standing by', out)
        }
        // a stopped agent picks up anything still queued
        if (a.status === 'IDLE' && a.queue.length) return begin({ ...a, queue: a.queue.slice(1) }, a.queue[0], out)
        return a
      })
      set({ agents, events: out.length ? [...out.reverse(), ...get().events].slice(0, 80) : get().events })
    },
    reset: () => { live.cancelAll(); set({ ...initial(), events: seedEvents() }) },
  }
})

useAgents.subscribe((state, before) => {
  // only real work is saved; simulated activity is throwaway
  if (state.agents !== before.agents) {
    // saved before the task list is settled: settling it ends this call early
    if (isLive()) save(state.agents)
    const tasks = sync(state.agents, state.tasks)
    if (tasks !== state.tasks) return useAgents.setState({ tasks })
  }
  if (!isLive()) return
  if (state.tasks !== before.tasks) saveTasks(state.tasks)
})

export const isActive = (a: Agent) => a.status === 'WORKING' || a.status === 'THINKING'
