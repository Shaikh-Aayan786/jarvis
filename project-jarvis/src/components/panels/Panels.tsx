import { useEffect, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { listModels } from '../../utils/ollama'
import { clock, title } from '../../utils/format'
import { useAssistant } from '../../store/assistantStore'
import { useHealth } from '../../store/healthStore'
import { clearSaved } from '../../store/saved'
import { applyBackup, downloadBackup, readBackup } from '../../utils/backup'
import { useAgents } from '../../store/agentStore'
import { useUi, type Settings } from '../../store/uiStore'
import { Progress, StatusBadge } from '../interface/Status'

export function AgentList() {
  const agents = useAgents((s) => s.agents)
  const { selectAgent, openAssign } = useUi()
  return (
    <div className="space-y-2">
      {agents.map((a) => (
        <div key={a.id} className="rounded-lg border border-white/10 p-2 hover:border-cyan-400/40">
          <div className="flex items-center justify-between gap-2">
            <button className="min-w-0 flex-1 cursor-pointer text-left" onClick={() => selectAgent(a.id)}>
              <p className="text-sm font-medium"><span className="tracking-widest" style={{ color: a.visualTheme.color }}>{a.name}</span> <span className="text-[10px] text-slate-400">{a.code} · {a.role}</span></p>
              <p className="truncate text-xs text-slate-400">{a.currentTask ? title(a.currentTask) : 'No task'}</p>
            </button>
            <StatusBadge status={a.status} />
            <button className="btn !p-1" title={`Assign task to ${a.name}`} onClick={() => openAssign(a.id)}><Plus size={13} /></button>
          </div>
          <div className="mt-1.5"><Progress agent={a} /></div>
        </div>
      ))}
    </div>
  )
}

/** Default right-hand context panel: notifications and what everyone is doing. */
export function Overview() {
  const agents = useAgents((s) => s.agents)
  const set = useUi((s) => s.set)
  const isLive = useUi((s) => s.settings.live)
  const alerts = agents.filter((a) => a.status === 'ERROR')
  const tasks = useAgents((s) => s.tasks)
  const events = useAgents((s) => s.events)
  const mode = useAssistant((s) => s.mode)
  const helper = useHealth((s) => s.helper)
  const count = (...s: string[]) => tasks.filter((t) => s.includes(t.status)).length
  const openTasks = () => { useUi.getState().flyTo('tasks'); useUi.getState().openPanel('tasks') }
  const stats: [string, string | number, (() => void)?][] = [
    ['Total agents', agents.length], ['Online agents', isLive ? (helper === 'down' && useUi.getState().settings.model.startsWith('online') ? 0 : agents.filter((a) => a.status !== 'ERROR').length) : `${agents.length} (demo)`],
    ['Active tasks', count('Assigned', 'Processing'), openTasks], ['Completed tasks', count('Completed'), openTasks],
    ['Pending approvals', count('Waiting for approval'), openTasks], ['Failed tasks', count('Failed'), openTasks],
  ]
  return (
    <div className="flex h-full flex-col">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="eyebrow">Headquarters · {isLive ? 'real AI' : 'simulated'}</h2>
        <button className="btn !p-1" aria-label="Collapse" onClick={() => set({ overviewOpen: false })}><X size={13} /></button>
      </div>
      <div className="scroll min-h-0 flex-1 pr-1">
        <p className="text-sm">Welcome back, Commander.</p>
        <p className="mb-2 text-xs text-cyan-300">JARVIS is {isLive ? { ready: 'online and ready', listening: 'listening', processing: 'thinking', speaking: 'speaking' }[mode] : 'in demo mode (scripted, not a real AI)'}.</p>
        <div className="mb-2 grid grid-cols-2 gap-1.5">
          {stats.map(([label, value, go]) => (
            <button key={label} className={`rounded-lg border border-white/10 p-2 text-left ${go ? 'cursor-pointer hover:border-cyan-400/40' : ''}`} onClick={go} disabled={!go}>
              <span className="block text-lg leading-none font-semibold tabular-nums">{value}</span><span className="text-[10px] text-slate-400">{label}</span>
            </button>
          ))}
        </div>
        {alerts.map((a) => (
          <p key={a.id} className={`mb-2 rounded-lg border p-2 text-xs ${a.status === 'ERROR' ? 'border-red-400/40 text-red-300' : 'border-amber-400/40 text-amber-200'}`}>
            {a.name}: {a.lastActivity}
          </p>
        ))}
        <h3 className="eyebrow mb-1">Departments</h3>
        <AgentList />
        <h3 className="eyebrow mt-3 mb-1">Recent activity</h3>
        {events.slice(0, 5).map((e) => <p key={e.id} className="border-b border-white/5 py-1 text-xs"><span className="mr-2 text-slate-500 tabular-nums">{clock(e.at)}</span><span className="font-semibold">{e.agentName}</span> {e.text}</p>)}
      </div>
    </div>
  )
}

function RealAI() {
  const { live, model } = useUi((s) => s.settings)
  const setSettings = useUi((s) => s.setSettings)
  const [models, setModels] = useState<string[]>([])
  const [message, setMessage] = useState('')

  const switchTo = (patch: Partial<Settings>) => { setSettings(patch); useAgents.getState().reset() }
  const connect = async () => {
    setMessage('Looking for an AI…')
    try {
      const found = await listModels()
      if (!found.length) return setMessage('Ollama is running but has no model. Run: ollama pull gemma3:1b')
      setModels(found)
      setMessage('')
      switchTo({ live: true, offline: false, model: found.includes(model) ? model : found[0] })
    } catch {
      setMessage('No AI found. Start JARVIS with "Start JARVIS.cmd", which starts the AI too, then try again.')
    }
  }
  useEffect(() => { if (live) listModels().then(setModels, () => setMessage('Ollama is not running.')) }, [live])

  return (
    <div className="mb-3 rounded-lg border border-cyan-400/30 p-2">
      <p className="eyebrow mb-1">Real AI agents · {live ? 'on' : 'off'}</p>
      {live ? (<>
        <select className="field" value={model} onChange={(e) => switchTo({ model: e.target.value })}>
          {[...new Set([model, ...models])].map((m) => <option key={m}>{m}</option>)}
        </select>
        <button className="btn mt-1.5 w-full" onClick={() => switchTo({ live: false, offline: true })}>Back to simulation</button>
      </>) : <button className="btn w-full" onClick={() => void connect()}>Connect real AI</button>}
      {message && <p className="mt-1.5 text-[11px] text-amber-300">{message}</p>}
      <p className="mt-1 text-[11px] text-slate-400">Models marked "online" send your messages and attached files over the internet. The others stay on this computer.</p>
    </div>
  )
}

export function SettingsPanel() {
  const [confirmReset, setConfirmReset] = useState(false)
  const [pending, setPending] = useState<{ savedAt: string; data: Record<string, string> } | null>(null)
  const [backupNote, setBackupNote] = useState('')
  const { settings, setSettings, hidden, set } = useUi()
  const toggle = (key: keyof Settings, label: string, note?: string) => (
    <label className="flex items-start justify-between gap-3 py-2 text-sm">
      <span>{label}{note && <span className="block text-[11px] text-slate-400">{note}</span>}</span>
      <input type="checkbox" checked={settings[key] as boolean} onChange={(e) => setSettings({ [key]: e.target.checked })} />
    </label>
  )
  return (
    <div>
      <RealAI />
      <label className="eyebrow">Graphics quality</label>
      <select className="field mt-1 mb-2" value={settings.quality} onChange={(e) => setSettings({ quality: e.target.value as Settings['quality'] })}>
        <option value="map">Flat 2D map (no 3D, fastest)</option>
        <option value="snapshot">Room snapshots (fixed 3D views)</option>
        <option value="ultra">Ultra-light (still picture, free camera)</option>
        <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
      </select>
      {toggle('sound', 'Sound effects')}
      <p className="mb-1 text-[11px] text-slate-400">{{
        map: 'A flat plan of the headquarters. The 3D engine is not used at all.',
        snapshot: 'One sharp 3D picture per room. Views change with a fade; you cannot drag or zoom.',
        ultra: 'Draws the headquarters only when you move or something changes. Nothing spins or floats.',
        low: 'Live 3D at low resolution.', medium: 'Live 3D with glow effects.', high: 'Full detail, shadows and effects.',
      }[settings.quality]}</p>
      {(settings.quality === 'low' || settings.quality === 'medium' || settings.quality === 'high') && toggle('ambient', 'Ambient animation')}
      <label className="flex items-start justify-between gap-3 py-2 text-sm">
        <span>Interface visible<span className="block text-[11px] text-slate-400">Press H to toggle</span></span>
        <input type="checkbox" checked={!hidden} onChange={(e) => set({ hidden: !e.target.checked, panel: e.target.checked ? 'settings' : null })} />
      </label>
      {settings.quality !== 'map' && settings.quality !== 'snapshot' && <label className="block py-2 text-sm">Camera sensitivity ({settings.sensitivity.toFixed(1)})
        <input type="range" className="w-full" min={0.3} max={2} step={0.1} value={settings.sensitivity} onChange={(e) => setSettings({ sensitivity: Number(e.target.value) })} />
      </label>}
      {toggle('voiceInput', 'Voice input (experimental)', 'Your browser may send microphone audio to its own cloud speech service.')}
      {toggle('voiceOutput', 'Spoken replies (experimental)')}
      {toggle('libraryAccess', 'Agents may read the Knowledge Library', 'Passages that match a task are sent to the AI service with it.')}
      <label className="eyebrow mt-3 block">Backup</label>
      <p className="mb-1 text-[11px] text-slate-400">Tasks, answers, chat, library and settings are kept only in this browser. A backup file lets you put them back.</p>
      <div className="flex gap-1.5">
        <button className="btn flex-1" onClick={downloadBackup}>Save backup file</button>
        <label className="btn flex-1 cursor-pointer">Restore from file
          <input type="file" accept=".json,application/json" hidden onChange={async (e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file) return
            try { setPending(await readBackup(file)); setBackupNote('') } catch (error) { setPending(null); setBackupNote(error instanceof Error ? error.message : 'That file could not be read.') }
          }} />
        </label>
      </div>
      {backupNote && <p className="mt-1 text-[11px] text-amber-300">{backupNote}</p>}
      {pending && (
        <div className="mt-1.5 rounded border border-amber-400/40 p-2 text-[11px]">
          <p>Backup{pending.savedAt ? ` from ${new Date(pending.savedAt).toLocaleString()}` : ''}. Restoring replaces everything saved here now.</p>
          <div className="mt-1.5 flex gap-1.5">
            <button className="btn flex-1" onClick={() => { try { applyBackup(pending.data) } catch (error) { setBackupNote(error instanceof Error ? error.message : 'Could not restore.'); setPending(null) } }}>Replace and restart</button>
            <button className="btn flex-1" onClick={() => setPending(null)}>Cancel</button>
          </div>
        </div>
      )}
      <button className="btn mt-3 w-full" onClick={() => {
        if (!confirmReset) return setConfirmReset(true)
        clearSaved()
        useAssistant.getState().clear()
        useAgents.getState().reset()
        useUi.getState().reset()
      }}>{confirmReset ? 'Click again to erase saved tasks, answers and chat' : 'Reset environment'}</button>
      <p className="mt-4 text-[11px] leading-relaxed text-slate-400">Keys: 1-6 agents · O your office · R overview · C command centre · J JARVIS · T tasks · F library · L activity · H hide interface · / type · Esc close · WASD move · Q/E down/up</p>
    </div>
  )
}
