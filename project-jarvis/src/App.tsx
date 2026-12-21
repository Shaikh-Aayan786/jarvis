import { Component, Suspense, lazy, useCallback, useEffect, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { PanelRightOpen, X } from 'lucide-react'
import { useUi } from './store/uiStore'
import { useAgents } from './store/agentStore'
import { listModels } from './utils/ollama'
import { useSimulation } from './hooks/useSimulation'
import { useKeyboard } from './hooks/useKeyboard'
import LoadingScreen from './components/layout/LoadingScreen'
import { BottomBar, Sidebar, TopBar } from './components/layout/Chrome'
import { AgentList, Overview, SettingsPanel } from './components/panels/Panels'
import AgentDetail from './components/agents/AgentDetail'
import TaskModal from './components/agents/TaskModal'
import AssistantPanel from './components/assistant/AssistantPanel'
import LibraryPanel from './components/library/LibraryPanel'
import TaskPanel from './components/tasks/TaskPanel'
import { LabPanel, MonitorPanel } from './components/rooms/RoomPanels'
import { useHealth } from './store/healthStore'
import ActivityPanel from './components/activity/ActivityPanel'

const Universe = lazy(() => import('./components/three/Universe'))
import FloorPlan from './components/map/FloorPlan'

const hasWebGL = (() => {
  try { return !!document.createElement('canvas').getContext('webgl2') } catch { return false }
})()

/** Without 3D the headquarters is still usable: the flat map shows the same live state. */
const Fallback = () => <FloorPlan />

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? <Fallback /> : this.props.children }
}

const TITLES = { agents: 'AI Agents', tasks: 'Task Manager', archive: 'Knowledge Library', lab: 'Technology Laboratory', monitor: 'Monitoring Area', activity: 'Activity History', settings: 'Settings', assistant: 'JARVIS' }

function RightPanel() {
  const { panel, selectedId, overviewOpen, openPanel, set } = useUi()
  const key = panel ?? selectedId ?? (overviewOpen ? 'overview' : null)
  if (!key) {
    return <button className="btn glass absolute top-16 right-2 z-20" title="Show agent monitor" onClick={() => set({ overviewOpen: true })}><PanelRightOpen size={16} /></button>
  }
  return (
    <motion.aside
      key={key} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }}
      className="glass absolute right-2 bottom-32 left-2 z-20 flex h-[65vh] flex-col rounded-xl p-3 sm:top-16 sm:left-auto sm:h-auto sm:w-[22rem] min-[1320px]:bottom-2"
    >
      {panel ? (<>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="eyebrow">{TITLES[panel]}</h2>
          <button className="btn !p-1" aria-label="Close" onClick={() => openPanel(null)}><X size={13} /></button>
        </div>
        <div className="scroll min-h-0 flex-1 pr-1">
          {panel === 'agents' && <AgentList />}
          {panel === 'tasks' && <TaskPanel />}
          {panel === 'archive' && <LibraryPanel />}
          {panel === 'lab' && <LabPanel />}
          {panel === 'monitor' && <MonitorPanel />}
          {panel === 'activity' && <ActivityPanel />}
          {panel === 'settings' && <SettingsPanel />}
          {panel === 'assistant' && <AssistantPanel />}
        </div>
      </>) : selectedId ? <AgentDetail id={selectedId} /> : <Overview />}
    </motion.aside>
  )
}

export default function App() {
  const [loading, setLoading] = useState(true)
  const done = useCallback(() => {
    setLoading(false)
    useUi.getState().flyTo('executive') // you start in your own office
    if (window.innerWidth < 1100) useUi.setState({ overviewOpen: false })
  }, [])
  const { hidden, assignFor } = useUi()
  const quality = useUi((s) => s.settings.quality)
  const lite = quality !== 'medium' && quality !== 'high'
  const moves = useUi((s) => s.focusNonce)
  // use the real AI whenever it is running, so JARVIS can hold a real conversation
  useEffect(() => {
    const s = useUi.getState().settings
    if (s.offline) return
    listModels().then((found) => {
      // also recovers when the model used last time is no longer available
      // a key in online-ai.json means the online AI was chosen, so it is used whenever it is available
      if (!found.length) return
      const wanted = found[0].startsWith('online') ? found[0] : found.includes(s.model) ? s.model : found[0]
      if (s.live && s.model === wanted) return
      useUi.getState().setSettings({ live: true, model: wanted })
      useAgents.getState().reset()
    }, () => {})
  }, [])
  // real status checks, repeated so the top bar and SENTINEL stay current
  useEffect(() => {
    void useHealth.getState().check()
    const t = setInterval(() => void useHealth.getState().check(), 60000)
    return () => clearInterval(t)
  }, [])
  useSimulation(!loading)
  useKeyboard()
  return (
    <main className={`relative h-full ${lite ? 'lite' : ''}`}>
      <div className="absolute inset-0">
        {hasWebGL && quality !== 'map' ? <SceneBoundary><Suspense fallback={null}><Universe /></Suspense></SceneBoundary> : <Fallback />}
        {/* snapshot mode: each new view fades in instead of flying */}
        {quality === 'snapshot' && <div key={moves} className="fade-in pointer-events-none absolute inset-0 z-20 bg-[#040713]" />}
      </div>
      {!loading && (hidden
        ? <button className="btn glass absolute top-2 right-2 z-30" onClick={() => useUi.setState({ hidden: false })}>Show interface (H)</button>
        : <><TopBar /><Sidebar /><RightPanel /><BottomBar /></>)}
      {assignFor !== null && <TaskModal initial={assignFor} />}
      <AnimatePresence>{loading && <LoadingScreen onDone={done} />}</AnimatePresence>
    </main>
  )
}
