import { useEffect, useState } from 'react'
import { Activity, Info, Pause, Play, Plus, Square, X } from 'lucide-react'
import { useAgents, isActive } from '../../store/agentStore'
import { useUi } from '../../store/uiStore'
import { clock, duration, title } from '../../utils/format'
import { Progress, StatusBadge } from '../interface/Status'
import type { Agent } from '../../types'

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="mt-4"><h3 className="eyebrow mb-1.5">{title}</h3>{children}</section>
)

function Details({ a }: { a: Agent }) {
  const done = a.taskHistory.filter((t) => t.outcome === 'completed').length
  return (<>
    <Section title="Responsibilities">
      <ul className="list-disc pl-4 text-xs text-slate-300">{a.responsibilities.map((r) => <li key={r}>{r}</li>)}</ul>
    </Section>
    <Section title="Performance">
      <dl className="grid grid-cols-2 gap-y-1 text-xs text-slate-400">
        <dt>Availability</dt><dd className="text-right text-slate-200">{a.status === 'IDLE' || a.status === 'COMPLETED' ? 'Available' : a.status === 'ERROR' ? 'Stopped on an error' : 'Busy'}</dd>
        <dt>Tasks completed</dt><dd className="text-right text-slate-200">{done}</dd>
        <dt>Tasks stopped</dt><dd className="text-right text-slate-200">{a.taskHistory.length - done}</dd>
        <dt>Waiting in queue</dt><dd className="text-right text-slate-200">{a.queue.length}</dd>
      </dl>
    </Section>
    {a.output && (
      <Section title="Answer from the AI model (check it before relying on it)">
        <p className="rounded-lg bg-black/40 p-2 text-xs whitespace-pre-wrap select-text">{a.output}</p>
        <button className="btn mt-1.5" onClick={() => void navigator.clipboard.writeText(a.output)}>Copy</button>
      </Section>
    )}
    <Section title="Current task">
      <p className="text-sm">{a.currentTask ? title(a.currentTask) : 'No task assigned'}</p>
      <div className="mt-2"><Progress agent={a} /></div>
      <dl className="mt-2 grid grid-cols-2 gap-y-1 text-xs text-slate-400">
        <dt>Progress</dt><dd className="text-right text-slate-200">{Math.round(a.progress)}%</dd>
        <dt>Time elapsed</dt><dd className="text-right text-slate-200 tabular-nums">{duration(a.elapsed)}</dd>
        <dt>Last activity</dt><dd className="text-right text-slate-200">{clock(a.lastActivityAt)}</dd>
      </dl>
      <p className="mt-1 text-xs text-slate-300">{a.lastActivity}</p>
    </Section>
    <Section title="Assigned tasks (queue)">
      {a.queue.length ? <ol className="list-decimal pl-4 text-xs">{a.queue.map((t, i) => <li key={i}>{title(t)}</li>)}</ol> : <p className="text-xs text-slate-500">Nothing queued.</p>}
    </Section>
    <Section title="Task history">
      {a.taskHistory.length ? a.taskHistory.slice(0, 8).map((t, i) => (
        <div key={i} className="py-0.5 text-xs">
          <p className="flex justify-between gap-2">
            <span>{t.title}</span><span className={t.outcome === 'completed' ? 'text-emerald-400' : 'text-slate-400'}>{t.outcome}</span>
          </p>
          {t.output && (
            <details>
              <summary className="cursor-pointer text-cyan-300">Show answer</summary>
              <p className="rounded bg-black/40 p-2 whitespace-pre-wrap select-text">{t.output}</p>
            </details>
          )}
        </div>
      )) : <p className="text-xs text-slate-500">No finished tasks yet.</p>}
    </Section>
  </>)
}

export default function AgentDetail({ id }: { id: string }) {
  const a = useAgents((s) => s.agents.find((x) => x.id === id))
  const { pause, resume, stop } = useAgents.getState()
  const { detailTab, set, openAssign } = useUi()
  const isLive = useUi((s) => s.settings.live)
  const [confirmStop, setConfirmStop] = useState(false)
  useEffect(() => setConfirmStop(false), [id])
  if (!a) return null
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start gap-2">
        <span className="mt-1 h-9 w-1 rounded" style={{ background: a.visualTheme.color }} />
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold tracking-widest">{a.name} <span className="text-[10px] font-normal text-slate-400">{a.code}</span></h2>
          <p className="text-xs text-slate-400">{a.role}</p>
        </div>
        <button className="btn !p-1.5" aria-label="Close" onClick={() => set({ selectedId: null })}><X size={14} /></button>
      </div>
      <div className="mt-2 flex items-center justify-between"><StatusBadge status={a.status} /><span className="text-[10px] text-amber-300">{isLive ? 'REAL AI' : 'SIMULATED'}</span></div>
      <p className="mt-2 text-xs text-slate-300">{a.description}</p>

      <div className="mt-3 grid grid-cols-3 gap-1.5">
        <button className="btn" onClick={() => openAssign(a.id)}><Plus size={13} />Assign</button>
        {a.status === 'ERROR' || (a.status === 'WAITING' && !isLive)
          ? <button className="btn" onClick={() => resume(a.id)}><Play size={13} />Resume</button>
          : <button className="btn" disabled={isLive || !isActive(a)} title={isLive ? 'A running model cannot be paused; use Stop' : undefined} onClick={() => pause(a.id)}><Pause size={13} />Pause</button>}
        <button className="btn" disabled={!a.currentTask || a.status === 'COMPLETED'} onClick={() => { if (confirmStop) stop(a.id); setConfirmStop(!confirmStop) }}>
          <Square size={13} />{confirmStop ? 'Sure?' : 'Stop'}
        </button>
      </div>
      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
        <button className={`btn ${detailTab === 'details' ? 'on' : ''}`} onClick={() => set({ detailTab: 'details' })}><Info size={13} />View Details</button>
        <button className={`btn ${detailTab === 'activity' ? 'on' : ''}`} onClick={() => set({ detailTab: 'activity' })}><Activity size={13} />View Activity</button>
      </div>

      <div className="scroll min-h-0 flex-1 pr-1">
        {detailTab === 'details' ? <Details a={a} /> : (
          <Section title="Recent activity logs">
            {a.activityHistory.map((l, i) => (
              <p key={i} className="border-b border-white/5 py-1 text-xs"><span className="mr-2 text-slate-500 tabular-nums">{clock(l.at)}</span>{l.text}</p>
            ))}
          </Section>
        )}
      </div>
    </div>
  )
}
