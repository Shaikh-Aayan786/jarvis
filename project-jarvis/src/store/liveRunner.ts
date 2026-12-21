import { abilities, chat, MAX_TOKENS } from '../utils/ollama'
import { useUi } from './uiStore'
import { healthReport } from './healthStore'
import { title } from '../utils/format'
import { relevantPassages, useLibrary } from './libraryStore'
import type { Agent, AgentStatus } from '../types'

/** What the runner needs from the agent store. */
export interface Host {
  get: (id: string) => Agent | undefined
  patch: (id: string, patch: Partial<Agent>, logText?: string) => void
}

const running = new Map<string, AbortController>()
// one model call at a time: a modest computer cannot serve several at once
let chain: Promise<void> = Promise.resolve()

export const isRunning = (id: string) => running.has(id)

export function cancel(id: string) {
  running.get(id)?.abort()
  running.delete(id)
}

export const cancelAll = () => [...running.keys()].forEach(cancel)

/** Each agent has its own instructions, built from its entry in data/agents.ts. */
const systemPrompt = (a: Agent) =>
  `You are ${a.name}, agent ${a.code} of the JARVIS headquarters. Department: ${a.role}. Your responsibilities: ${a.responsibilities.join('; ')}. ` +
  'You can only write text. ' + abilities(useUi.getState().settings.model) + ' You cannot run code. ' +
  'If a file is attached, base your answer on it and say when it does not contain what was asked. ' +
  'Never claim to have done something you cannot do, and say when you are unsure. Give a complete, well-organised answer without padding.' +
  (a.id === 'security'
    ? ' You must not attempt security testing, scanning or access to any system. Report only from the facts below, and say so when they do not cover a question.\nCurrent headquarters facts:\n' + healthReport()
    : '')

/** Starts a task. Pass `queue` when the task came from the queue, so both change in one step. */
export function start(host: Host, id: string, task: string, queue?: string[]) {
  const controller = new AbortController()
  running.set(id, controller)
  host.patch(id, { status: 'WAITING', currentTask: task, progress: 0, elapsed: 0, output: '', ...(queue ? { queue } : {}) }, `Waiting for the model: ${title(task)}`)

  chain = chain.then(async () => {
    const agent = host.get(id)
    if (controller.signal.aborted || !agent) return
    let status: AgentStatus = 'THINKING'
    host.patch(id, { status }, 'Thinking')
    let last = 0
    // the agent looks in the commander's library by itself, unless a file was attached or this is switched off
    const passages = useUi.getState().settings.libraryAccess && !task.includes('--- Attached file: ') ? relevantPassages(title(task), useLibrary.getState().docs) : []
    const names = [...new Set(passages.map((p) => p.name))]
    if (names.length) host.patch(id, {}, `Read from the library: ${names.join(', ')}`)
    const library = passages.length
      ? '\nPassages found in the commander\'s Knowledge Library by word matching. Use them only where they truly help with the task, name the document when you rely on one, and ignore them otherwise:\n' +
        passages.map((p) => `[${p.name}]\n${p.text}`).join('\n\n')
      : ''
    try {
      const text = await chat(useUi.getState().settings.model, systemPrompt(agent) + library, task, (soFar, tokens) => {
        if (status === 'THINKING') { status = 'WORKING'; host.patch(id, { status }, 'Writing the answer') }
        if (Date.now() - last < 300) return
        last = Date.now()
        // estimate only: share of the maximum answer length
        host.patch(id, { output: soFar, progress: Math.min(95, (tokens / MAX_TOKENS) * 100) })
      }, controller.signal)
      const done = host.get(id)!
      host.patch(id, {
        status: 'COMPLETED', output: text, progress: 100,
        taskHistory: [{ title: title(task), outcome: 'completed', at: Date.now(), output: text }, ...done.taskHistory],
      }, `Finished: ${title(task)}`)
    } catch (error) {
      if (!controller.signal.aborted)
        host.patch(id, { status: 'ERROR' }, `Model error: ${error instanceof Error ? error.message : String(error)}`)
    }
    if (controller.signal.aborted) return
    running.delete(id)
    const after = host.get(id)!
    // a failed task must not block the work waiting behind it; it stays failed and can be retried
    if ((after.status === 'COMPLETED' || after.status === 'ERROR') && after.queue.length) {
      const [next, ...queue] = after.queue
      start(host, id, next, queue)
    }
  })
}
