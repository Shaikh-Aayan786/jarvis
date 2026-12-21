import { useState } from 'react'
import { Check, Plus, RotateCcw, Search, X } from 'lucide-react'
import { useAgents } from '../../store/agentStore'
import { useUi } from '../../store/uiStore'
import { PRIORITIES, type Priority, type Task, type TaskStatus } from '../../types'

export const TASK_COLOR: Record<TaskStatus, string> = {
  'Waiting for approval': '#fbbf24', Assigned: '#60a5fa', Processing: '#22d3ee', Completed: '#34d399', Failed: '#f87171', Cancelled: '#94a3b8',
}
const VIEWS = ['All', 'Active', 'Waiting for approval', 'Completed', 'Failed', 'Cancelled'] as const
const ACTIVE = new Set<TaskStatus>(['Assigned', 'Processing'])
const stamp = (at: number) => new Date(at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

function Row({ t }: { t: Task }) {
  const [open, setOpen] = useState(false)
  const agent = useAgents((s) => s.agents.find((a) => a.id === t.agentId))
  const { approve, cancelTask, retryTask, setPriority } = useAgents.getState()
  const color = TASK_COLOR[t.status]
  return (
    <div className="mb-1.5 rounded-lg border border-white/10 p-2 text-xs">
      <button className="block w-full cursor-pointer text-left" onClick={() => setOpen(!open)}>
        <span className="flex items-center gap-1.5 text-[10px] text-slate-400">
          <span className="font-semibold text-slate-200">{t.id}</span>
          <span style={{ color: agent?.visualTheme.color }}>{agent?.name ?? t.agentId}</span>· {t.category} · {stamp(t.createdAt)}
          {t.simulated && <span className="text-amber-300">· simulated</span>}
        </span>
        <span className="mt-0.5 block text-sm leading-snug">{t.title}</span>
      </button>
      <div className="mt-1.5 flex items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold" style={{ color }}><i className="dot" style={{ background: color }} />{t.status}{t.status === 'Processing' && ` · ${Math.round(t.progress)}%`}</span>
        <select className="field ml-auto !w-auto !px-1.5 !py-0.5 !text-[11px]" aria-label="Priority" value={t.priority} disabled={!ACTIVE.has(t.status) && t.status !== 'Waiting for approval'} onChange={(e) => setPriority(t.id, e.target.value as Priority)}>
          {PRIORITIES.map((p) => <option key={p}>{p}</option>)}
        </select>
        {t.status === 'Waiting for approval' && <button className="btn on !p-1" title="Approve and assign" onClick={() => approve(t.id)}><Check size={13} /></button>}
        {(ACTIVE.has(t.status) || t.status === 'Waiting for approval') && <button className="btn !p-1" title="Cancel this task" onClick={() => cancelTask(t.id)}><X size={13} /></button>}
        {(t.status === 'Failed' || t.status === 'Cancelled') && <button className="btn !p-1" title="Run this task again" onClick={() => retryTask(t.id)}><RotateCcw size={13} /></button>}
      </div>
      {t.status === 'Processing' && <div className="mt-1.5 h-1 overflow-hidden rounded bg-slate-800"><div className="h-full rounded transition-all duration-700" style={{ width: `${t.progress}%`, background: color }} /></div>}
      {t.status === 'Failed' && <p className="mt-1 text-red-300">{t.error}</p>}
      {open && (
        <div className="mt-1.5">
          {t.output
            ? <><p className="scroll max-h-64 rounded bg-black/40 p-2 whitespace-pre-wrap select-text">{t.output}</p>
              <button className="btn mt-1" onClick={() => void navigator.clipboard.writeText(t.output)}>Copy</button></>
            : <p className="text-slate-500">{t.status === 'Completed' ? (t.simulated ? 'Simulated task: there is no real output.' : 'The agent returned no text.') : 'No output yet.'}</p>}
          <button className="btn mt-1 ml-1" onClick={() => useUi.getState().selectAgent(t.agentId)}>Open {agent?.name}</button>
        </div>
      )}
    </div>
  )
}

export default function TaskPanel() {
  const tasks = useAgents((s) => s.tasks)
  const agents = useAgents((s) => s.agents)
  const [query, setQuery] = useState('')
  const [view, setView] = useState<(typeof VIEWS)[number]>('All')
  const [category, setCategory] = useState('All')
  const q = query.trim().toLowerCase()
  const categories = [...new Set(agents.map((a) => a.category))]
  const inView = (t: Task) => view === 'All' || (view === 'Active' ? ACTIVE.has(t.status) : t.status === view)
  const shown = tasks.filter((t) => inView(t) && (category === 'All' || t.category === category)
    && (!q || `${t.id} ${t.title} ${t.output} ${agents.find((a) => a.id === t.agentId)?.name}`.toLowerCase().includes(q)))
  return (
    <div>
      <div className="flex gap-1.5">
        <div className="relative flex-1">
          <Search size={13} className="absolute top-2.5 right-2.5 text-slate-500" />
          <input className="field" placeholder="Search tasks and results" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <button className="btn on" onClick={() => useUi.getState().openAssign(agents[0].id)}><Plus size={13} />New</button>
      </div>
      <div className="mt-1.5 flex gap-1.5">
        <select className="field" aria-label="Status" value={view} onChange={(e) => setView(e.target.value as typeof view)}>
          {VIEWS.map((v) => <option key={v} value={v}>{v} ({tasks.filter((t) => v === 'All' || (v === 'Active' ? ACTIVE.has(t.status) : t.status === v)).length})</option>)}
        </select>
        <select className="field" aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option>All</option>{categories.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      <div className="mt-2">
        {shown.length ? shown.map((t) => <Row key={t.id} t={t} />)
          : <p className="text-xs text-slate-500">{tasks.length ? 'No task matches.' : 'No tasks yet. Ask JARVIS for something, or press New.'}</p>}
      </div>
    </div>
  )
}
