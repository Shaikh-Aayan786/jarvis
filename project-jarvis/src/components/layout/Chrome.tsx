import { useEffect, useState } from 'react'
import { Activity, Armchair, Bell, Bot, Eye, EyeOff, FlaskConical, Hexagon, LibraryBig, ListChecks, Mic, MonitorDot, Orbit, Radar, RotateCcw, Send, Settings, Sparkles, UserRound } from 'lucide-react'
import { useHealth } from '../../store/healthStore'
import { useAgents, isActive } from '../../store/agentStore'
import { useAssistant } from '../../store/assistantStore'
import { useOnline, useUi } from '../../store/uiStore'
import { useSpeech } from '../../hooks/useSpeech'
import { QUICK_COMMANDS } from '../../data/commands'

export function TopBar() {
  const [now, setNow] = useState(new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t) }, [])
  const active = useAgents((s) => s.agents.filter(isActive).length)
  const errors = useAgents((s) => s.agents.filter((a) => a.status === 'ERROR').length)
  const total = useAgents((s) => s.agents.length)
  const { hidden, set, openPanel, reset } = useUi()
  const isLive = useUi((s) => s.settings.live)
  const online = useOnline()
  const helperDown = useHealth((s) => online && s.helper === 'down')
  const failed = useAgents((s) => s.tasks.filter((t) => t.status === 'Failed').length)
  const approvals = useAgents((s) => s.tasks.filter((t) => t.status === 'Waiting for approval').length)
  // unread: results, failures and approvals that arrived since the bell was last opened
  const seen = useUi((s) => s.seenEvent)
  const unread = useAgents((s) => s.events.filter((e) => e.id > seen && (e.status === 'COMPLETED' || e.status === 'ERROR') && e.agentId !== 'jarvis').length) + approvals
  const openBell = () => { set({ seenEvent: useAgents.getState().events[0]?.id ?? 0 }); openPanel(approvals ? 'tasks' : 'activity') }
  const trouble = errors || failed || helperDown
  return (
    <header className="glass absolute inset-x-2 top-2 z-30 flex h-12 items-center gap-3 rounded-xl px-3">
      <Hexagon size={20} className="text-cyan-300" />
      <h1 className="text-sm font-bold tracking-[0.25em] whitespace-nowrap">J.A.R.V.I.S</h1>
      <span className="hidden rounded border border-amber-400/40 px-1.5 py-0.5 text-[9px] tracking-widest text-amber-300 sm:inline">{isLive ? (online ? 'ONLINE AI' : 'LOCAL AI') : 'SIMULATION'}</span>
      <div className="ml-auto flex items-center gap-3 text-xs whitespace-nowrap">
        <span className="hidden items-center gap-1.5 lg:flex">
          <i className="dot" style={{ background: trouble ? '#f87171' : '#34d399' }} />{helperDown ? 'Online AI not reachable' : errors ? `${errors} agent${errors > 1 ? "s" : ""} stopped on an error` : failed ? `${failed} failed task${failed > 1 ? 's' : ''}` : isLive ? 'Headquarters online' : 'Demo headquarters'}
        </span>
        <span className="hidden text-cyan-300 md:inline">{active}/{total} active</span>
        <span className="hidden tabular-nums md:inline">{now.toLocaleTimeString()}</span>
        <span className="hidden items-center gap-1 text-slate-300 xl:flex" title="This app has one user on this computer; there is no sign-in"><UserRound size={13} />Commander</span>
        <button className="btn relative" title="Notifications" onClick={openBell}><Bell size={14} />{unread > 0 && <span className="absolute -top-1.5 -right-1.5 rounded-full bg-amber-400 px-1 text-[9px] font-bold text-black">{unread}</span>}</button>
        <button className="btn" title="Overview of the headquarters (R)" onClick={reset}><RotateCcw size={14} /></button>
        <button className="btn" title="Show or hide interface (H)" onClick={() => set({ hidden: !hidden })}>{hidden ? <Eye size={14} /> : <EyeOff size={14} />}</button>
        <button className="btn" title="Settings" onClick={() => openPanel('settings')}><Settings size={14} /></button>
      </div>
    </header>
  )
}

export function Sidebar() {
  const { panel, focus, openPanel, reset, flyTo, set } = useUi()
  const items = [
    { label: 'Headquarters', icon: Orbit, on: !panel && focus === 'overview', go: reset },
    { label: 'Executive Office', icon: Armchair, on: !panel && focus === 'executive', go: () => { set({ selectedId: null, panel: null }); flyTo('executive') } },
    { label: 'Command Centre', icon: Radar, on: !panel && focus === 'command', go: () => { set({ selectedId: null, panel: null }); flyTo('command') } },
    { label: 'AI Agents', icon: Bot, on: panel === 'agents', go: () => openPanel('agents') },
    { label: 'Task Manager', icon: ListChecks, on: panel === 'tasks', go: () => { flyTo('tasks'); openPanel('tasks') } },
    { label: 'Knowledge Library', icon: LibraryBig, on: panel === 'archive', go: () => { flyTo('archive'); openPanel('archive') } },
    { label: 'Research Lab', icon: FlaskConical, on: panel === 'lab', go: () => { flyTo('lab'); openPanel('lab') } },
    { label: 'Monitoring', icon: MonitorDot, on: panel === 'monitor', go: () => { flyTo('monitor'); openPanel('monitor') } },
    { label: 'Activity History', icon: Activity, on: panel === 'activity', go: () => openPanel('activity') },
    { label: 'Settings', icon: Settings, on: panel === 'settings', go: () => openPanel('settings') },
  ]
  return (
    <nav className="glass group absolute top-16 left-2 z-20 flex flex-col gap-1 rounded-xl p-1.5">
      {items.map(({ label, icon: Icon, on, go }) => (
        <button key={label} className={`btn !justify-start !border-transparent !p-2 ${on ? 'on' : ''}`} onClick={go} title={label} aria-label={label}>
          <Icon size={17} />
          <span className="hidden whitespace-nowrap md:group-hover:inline">{label}</span>
        </button>
      ))}
    </nav>
  )
}

export function BottomBar() {
  const [text, setText] = useState('')
  const send = useAssistant((s) => s.send)
  const listening = useAssistant((s) => s.mode === 'listening')
  const openPanel = useUi((s) => s.openPanel)
  const mic = useSpeech()
  const run = (t: string) => { openPanel('assistant'); void send(t) }
  const voice = useUi((s) => s.settings.voiceInput && s.settings.voiceOutput)
  const mode = useAssistant((s) => s.mode)
  // a plain string, so the bar redraws only when the names change
  const working = useAgents((s) => [...new Set(s.tasks.filter((t) => t.status === 'Assigned' || t.status === 'Processing').map((t) => s.agents.find((a) => a.id === t.agentId)?.name))].join(', '))
  return (
    <div className="absolute bottom-1 left-1/2 z-20 w-[min(640px,calc(100vw-16px))] -translate-x-1/2">
      <div className="scroll mb-1.5 flex gap-1.5 overflow-x-auto pb-1">
        {QUICK_COMMANDS.map((c) => <button key={c} className="btn glass whitespace-nowrap !text-[11px]" onClick={() => run(c)}>{c}</button>)}
      </div>
      <form className="glass flex items-center gap-2 rounded-xl p-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { run(text); setText('') } }}>
        <button type="button" className="btn" title="Open JARVIS (J)" onClick={() => openPanel('assistant')}><Sparkles size={16} className="text-cyan-300" /></button>
        <input id="command-input" className="field" placeholder="Command JARVIS…  (press / to type)" value={text} onChange={(e) => setText(e.target.value)} />
        <button type="button" className={`btn ${listening ? 'on' : ''}`} title="Microphone" onClick={mic}><Mic size={16} /></button>
        <button type="submit" className="btn" title="Send"><Send size={16} /></button>
      </form>
      <p className="mt-1 text-center text-[10px] text-slate-400">
        {voice ? 'Voice mode' : 'Text mode'} · JARVIS {mode === 'ready' ? 'ready' : mode} · {working ? `Working now: ${working}` : 'No task is running'}
      </p>
    </div>
  )
}
