import { useAgents, isActive } from '../store/agentStore'
import { useUi } from '../store/uiStore'
import type { Agent } from '../types'
import { title } from './format'

export interface Proposal { agentId: string; task: string }
export interface Reply { text: string; proposal?: Proposal; unknown?: boolean }

const ALIASES: Record<string, string[]> = {
  research: ['research'], coding: ['coding', 'code', 'developer', 'programming', 'development'], data: ['data', 'analyst', 'analytics'],
  creative: ['creative', 'design'], security: ['security', 'monitoring'], planning: ['planning', 'productivity'],
}

function findAgent(q: string): Agent | undefined {
  return useAgents.getState().agents.find((a) =>
    [a.name.toLowerCase(), ...(ALIASES[a.id] ?? [a.id])].some((n) => new RegExp(`\\b${n}\\b`).test(q)))
}

const HINTS: [string, RegExp][] = [
  ['coding', /code|bug|program|website|app|python|javascript/i],
  ['data', /data|number|spreadsheet|excel|report|chart|sales/i],
  ['creative', /design|story|poster|caption|video|content|name|idea/i],
  ['security', /security|health|system status|errors?\b|monitor|vulnerab|permission/i],
  ['planning', /schedule|remind|plan|organi[sz]e|calendar|meeting|study|deadline|priorit/i],
]

/** Which agent suits a problem best; research is the general choice. */
export function suggestAgent(text: string): Agent {
  const id = HINTS.find(([, words]) => words.test(text))?.[0] ?? 'research'
  const { agents } = useAgents.getState()
  return agents.find((a) => a.id === id) ?? agents[0]
}

const list = (agents: Agent[]) => agents.map((a) => `• ${a.name} (${a.role}): ${a.status === 'IDLE' ? 'available' : a.status.toLowerCase()}${a.currentTask ? `, ${title(a.currentTask)} (${Math.round(a.progress)}%)` : ''}`).join('\n')

/** Rule-based stand-in for a language model. Swap this function to add a real LLM later. */
export const statusSummary = () => {
  const { agents, tasks } = useAgents.getState()
  const n = (s: string) => tasks.filter((t) => t.status === s).length
  return `${list(agents)}\nTasks: ${n('Processing')} processing, ${n('Assigned')} assigned, ${n('Waiting for approval')} waiting for approval, ${n('Completed')} completed, ${n('Failed')} failed.`
}

/** Rules for commands; assistantStore sends anything else to the local model. */
export async function respond(input: string): Promise<Reply> {
  const q = input.toLowerCase().trim()
  const { agents, pause, resume, stop } = useAgents.getState()
  const ui = useUi.getState()
  const agent = findAgent(q)

  const assign = q.match(/^(?:jarvis[, ]*)?(?:please )?(?:assign|ask|tell|have|get)\b/)
  if (assign) {
    // work for several agents is split up by the real AI, not by this rule
    const named = agents.filter((x) => [x.name.toLowerCase(), ...(ALIASES[x.id] ?? [])].some((n) => new RegExp(`\\b${n}\\b`).test(q))).length
    if (named > 1 && ui.settings.live) return { unknown: true, text: '' }
    const to = input.match(/\bto\s+(.+)$/i)
    // without a clear "to <task>" this is just talk, not an order
    if (!agent || !to) return { unknown: !agent || useUi.getState().settings.live, text: 'Try: "Ask ATLAS to investigate AI automation tools."' }
    // supports both "assign <agent> to <task>" and "assign <task> to <agent>"
    let task = to[1].trim()
    if (findAgent(task.toLowerCase())?.id === agent.id && task.split(/\s+/).length <= 4)
      task = input.slice(0, to.index).replace(/^.*?\b(assign|ask|tell|have|get)\b/i, '').trim()
    task = task.replace(/[.?!]+$/, '')
    return { text: `I have prepared a task for ${agent.name}: "${task}". It is waiting for your approval.`, proposal: { agentId: agent.id, task: task[0].toUpperCase() + task.slice(1) } }
  }
  const control = q.match(/^(?:jarvis[, ]*)?(?:please )?(pause|resume|stop)\b/)
  if (control && agent) {
    ({ pause, resume, stop })[control[1] as 'pause'](agent.id)
    const now = useAgents.getState().agents.find((a) => a.id === agent.id)!
    return { text: now === agent ? `${agent.name} is ${agent.status.toLowerCase()}, so there was nothing to ${control[1]}.` : `Done. ${agent.name} is now ${now.status.toLowerCase()}.` }
  }
  // with a real model, questions are answered by the model; only actions use these rules
  if (!ui.settings.live && /(everyone working|everyone doing|what is everyone|agents? status|^status\b|agents doing)/.test(q) && !agent) {
    const n = (f: (a: Agent) => boolean) => agents.filter(f).length
    return { text: `${useUi.getState().settings.live ? 'Live' : 'Simulated'} status: ${n(isActive)} working or thinking, ${n((a) => a.status === 'WAITING')} waiting, ${n((a) => a.status === 'IDLE')} idle, ${n((a) => a.status === 'COMPLETED')} completed, ${n((a) => a.status === 'ERROR')} in error.\n${list(agents)}` }
  }
  if (agent) {
    if (/^(?:jarvis[, ]*)?(?:please )?(show|open|go|focus|view|find)\b/.test(q)) {
      ui.selectAgent(agent.id)
      return { text: `Opening ${agent.name}'s workstation.` }
    }
    return { unknown: true, text: list([agent]) }
  }
  if (/^(open|show)\b.*\b(archive|files|library)\b/.test(q)) { ui.flyTo('archive'); ui.openPanel('archive'); return { text: 'Opening the Knowledge Library. It holds only the documents you add.' } }
  if (/^(open|show)\b.*\btasks?\b/.test(q)) { ui.flyTo('tasks'); ui.openPanel('tasks'); return { text: 'Opening the Task Manager.' } }
  if (/^(open|show|go)\b.*\b(lab|laboratory)\b/.test(q)) { ui.flyTo('lab'); ui.openPanel('lab'); return { text: 'Opening the Technology Laboratory.' } }
  if (/^(open|show|go)\b.*\b(monitor|monitoring|observation)\b/.test(q)) { ui.flyTo('monitor'); ui.openPanel('monitor'); return { text: 'Opening the Monitoring Area.' } }
  if (/^(return|go|back)\b.*\boffice\b/.test(q)) { ui.set({ selectedId: null, panel: null }); ui.flyTo('executive'); return { text: 'Back in your executive office.' } }
  if (/^(open|show)\b.*\b(activity|logs?)\b/.test(q)) { ui.openPanel('activity'); return { text: 'Here is the activity feed.' } }
  if (/^(reset|overview|go home)\b/.test(q)) { ui.reset(); return { text: 'Returning to the universe overview.' } }
  if (/^(hello|hi|hey)[\s!.]*$/.test(q)) return { unknown: true, text: 'Good to see you. All systems here are simulated and standing by.' }
  return { unknown: true, text: 'I am a scripted demo, so I understand only a few commands: status, "show me <agent>", "ask <agent> to <task>", pause / resume / stop <agent>, open the library, open tasks, show activity, return to the office.' }
}
