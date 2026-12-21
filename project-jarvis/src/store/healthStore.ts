import { create } from 'zustand'
import { BASE, HELPER } from '../utils/ollama'
import { useAgents } from './agentStore'
import { useUi } from './uiStore'

type Up = 'up' | 'down' | 'unknown'

interface HealthState {
  helper: Up            // the small program that talks to the online AI
  onlineModel: string
  webSearch: boolean
  calendar: boolean
  backup: boolean       // a second online AI is set up for when the first is busy
  local: Up             // Ollama on this computer
  localModels: string[]
  checkedAt: number
  checking: boolean
  check: () => Promise<void>
}

/** Real checks only: each value comes from a request that was just made. */
export const useHealth = create<HealthState>((set, get) => ({
  helper: 'unknown', onlineModel: '', webSearch: false, calendar: false, backup: false, local: 'unknown', localModels: [], checkedAt: 0, checking: false,
  check: async () => {
    if (get().checking) return
    set({ checking: true })
    const [helper, local] = await Promise.allSettled([
      fetch(`${HELPER}/status`, { signal: AbortSignal.timeout(4000) }).then((r) => r.json() as Promise<{ configured: boolean; model: string; webSearch?: boolean; calendar?: boolean; backup?: boolean }>),
      fetch(`${BASE}/api/tags`, { signal: AbortSignal.timeout(4000) }).then((r) => r.json() as Promise<{ models: { name: string }[] }>),
    ])
    set({
      checking: false, checkedAt: Date.now(),
      helper: helper.status === 'fulfilled' ? 'up' : 'down',
      onlineModel: helper.status === 'fulfilled' && helper.value.configured ? helper.value.model : '',
      webSearch: helper.status === 'fulfilled' && !!helper.value.webSearch,
      calendar: helper.status === 'fulfilled' && !!helper.value.calendar,
      backup: helper.status === 'fulfilled' && !!helper.value.backup,
      local: local.status === 'fulfilled' ? 'up' : 'down',
      localModels: local.status === 'fulfilled' ? local.value.models.map((m) => m.name) : [],
    })
  },
}))

/** How much this app keeps in the browser's storage, in kilobytes. */
export const storageUsed = () => {
  let chars = 0
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; if (k.startsWith('jarvis')) chars += k.length + (localStorage.getItem(k)?.length ?? 0) }
  return Math.round(chars / 512) // two bytes a character
}

/** The facts SENTINEL reports from. Nothing here is invented. */
export function healthReport(): string {
  const h = useHealth.getState()
  const { agents, tasks, events } = useAgents.getState()
  const { live, model } = useUi.getState().settings
  const count = (s: string) => tasks.filter((t) => t.status === s).length
  return [
    `Checked at ${h.checkedAt ? new Date(h.checkedAt).toLocaleTimeString() : 'not checked yet'}.`,
    `Mode: ${live ? `real AI, model ${model}` : 'simulation, no AI connected'}.`,
    `Online AI helper: ${h.helper}${h.onlineModel ? `, model ${h.onlineModel}` : h.helper === 'up' ? ', no key set' : ''}. Web search: ${h.webSearch ? 'set up' : 'not set up'}. Calendar: ${h.calendar ? 'connected, read-only' : 'not connected'}. Backup online AI: ${h.backup ? 'set up' : 'not set up'}.`,
    `Local AI (Ollama): ${h.local}${h.localModels.length ? `, models ${h.localModels.join(', ')}` : ''}.`,
    `Agents: ${agents.map((a) => `${a.name} ${a.status.toLowerCase()}`).join('; ')}.`,
    `Tasks: ${count('Processing')} processing, ${count('Assigned')} assigned, ${count('Waiting for approval')} waiting for approval, ${count('Completed')} completed, ${count('Failed')} failed, ${count('Cancelled')} cancelled.`,
    `Failed tasks: ${tasks.filter((t) => t.status === 'Failed').map((t) => `${t.id} ${t.title}: ${t.error}`).join(' | ') || 'none'}.`,
    `Browser storage used by this app: about ${storageUsed()} KB.`,
    `Latest activity:\n${events.slice(0, 12).map((e) => `${new Date(e.at).toLocaleTimeString()} ${e.agentName}: ${e.text}`).join('\n')}`,
    'Access: the app listens only on this computer; the tools are read-only; no agent can open files, run commands or reach accounts.',
  ].join('\n')
}
