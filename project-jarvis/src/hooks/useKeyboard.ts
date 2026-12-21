import { useEffect } from 'react'
import { useUi } from '../store/uiStore'
import { useAgents } from '../store/agentStore'

export const isTyping = () => /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName ?? '')

export function useKeyboard() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const ui = useUi.getState()
      if (e.key === 'Escape') { (document.activeElement as HTMLElement)?.blur(); return ui.escape() }
      if (isTyping() || e.ctrlKey || e.metaKey || e.altKey) return
      const k = e.key.toLowerCase()
      const agent = useAgents.getState().agents[Number(k) - 1]
      if (agent) ui.selectAgent(agent.id)
      else if (k === 'r' || k === '0') ui.reset()
      else if (k === 'c') { ui.set({ selectedId: null }); ui.flyTo('command') }
      else if (k === 'j') ui.openPanel('assistant')
      else if (k === 'f') { ui.flyTo('archive'); ui.openPanel('archive') }
      else if (k === 'l') ui.openPanel('activity')
      else if (k === 't') { ui.flyTo('tasks'); ui.openPanel('tasks') }
      else if (k === 'o') { ui.set({ selectedId: null, panel: null }); ui.flyTo('executive') }
      else if (k === 'h') ui.set({ hidden: !ui.hidden })
      else if (k === '/') { e.preventDefault(); document.getElementById('command-input')?.focus() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
