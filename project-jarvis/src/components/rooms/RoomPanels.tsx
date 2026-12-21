import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { useAgents, isActive } from '../../store/agentStore'
import { storageUsed, useHealth } from '../../store/healthStore'
import { useOnline, useUi } from '../../store/uiStore'
import { chat } from '../../utils/ollama'
import { clock, STATUS_COLOR } from '../../utils/format'
import { TASK_COLOR } from '../tasks/TaskPanel'

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="mb-3"><h3 className="eyebrow mb-1">{title}</h3>{children}</section>
)
const Line = ({ label, value, color }: { label: string; value: string; color?: string }) => (
  <p className="flex items-center justify-between gap-2 py-0.5 text-xs"><span className="text-slate-400">{label}</span>
    <span className="inline-flex items-center gap-1.5 text-right">{color && <i className="dot" style={{ background: color }} />}{value}</span></p>
)
const UP = { up: ['running', '#34d399'], down: ['not reachable', '#f87171'], unknown: ['not checked', '#94a3b8'] } as const

function Refresh() {
  const { check, checking, checkedAt } = useHealth()
  useEffect(() => { void check() }, [check])
  return (
    <div className="mb-2 flex items-center justify-between text-[11px] text-slate-400">
      <span>{checkedAt ? `Checked ${clock(checkedAt)}` : 'Checking…'}</span>
      <button className="btn !py-1" disabled={checking} onClick={() => void check()}><RefreshCw size={12} />Check now</button>
    </div>
  )
}

function Services() {
  const h = useHealth()
  return (<>
    <Line label="Online AI helper" value={UP[h.helper][0]} color={UP[h.helper][1]} />
    <Line label="Online model" value={h.onlineModel || (h.helper === 'up' ? 'no key set' : '—')} />
    <Line label="Local AI (Ollama)" value={UP[h.local][0]} color={UP[h.local][1]} />
    <Line label="Local models" value={h.localModels.join(', ') || '—'} />
  </>)
}

/** Observation and Monitoring Area: every value is measured, none is decorative. */
export function MonitorPanel() {
  const { agents, tasks, events } = useAgents()
  const isLive = useUi((s) => s.settings.live)
  const memory = (performance as { memory?: { usedJSHeapSize: number } }).memory
  const count = (s: string) => tasks.filter((t) => t.status === s).length
  return (
    <div>
      <Refresh />
      <Section title="Live system status"><Services /><Line label="Mode" value={isLive ? 'Real AI' : 'Simulation'} /></Section>
      <Section title="Agent availability">
        {agents.map((a) => <Line key={a.id} label={`${a.code} ${a.name}`} value={a.status === 'IDLE' ? 'available' : a.status.toLowerCase()} color={STATUS_COLOR[a.status]} />)}
      </Section>
      <Section title="Task execution">
        {(['Processing', 'Assigned', 'Waiting for approval', 'Completed', 'Failed', 'Cancelled'] as const).map((s) => <Line key={s} label={s} value={String(count(s))} color={TASK_COLOR[s]} />)}
      </Section>
      <Section title="Resources (this browser tab)">
        <Line label="Saved data" value={`about ${storageUsed()} KB of roughly 5,000`} />
        <Line label="Memory in use" value={memory ? `${Math.round(memory.usedJSHeapSize / 1048576)} MB` : 'not reported by this browser'} />
        <Line label="Processor threads" value={String(navigator.hardwareConcurrency ?? 'unknown')} />
      </Section>
      <Section title="Event history">
        {events.slice(0, 25).map((e) => (
          <p key={e.id} className="border-b border-white/5 py-1 text-xs"><span className="mr-2 text-slate-500 tabular-nums">{clock(e.at)}</span><span className="font-semibold">{e.agentName}</span> {e.text}</p>
        ))}
      </Section>
      <button className="btn w-full" onClick={() => { const a = useAgents.getState(); a.assign('security', 'Give me a short health report of the headquarters and point out anything that needs my attention.'); useUi.getState().selectAgent('security') }}>Ask SENTINEL for a health report</button>
    </div>
  )
}

/** Technology Laboratory: test the model that is connected and see what it can use. */
export function LabPanel() {
  const { live, model } = useUi().settings
  const online = useOnline()
  const h = useHealth()
  const tasks = useAgents((s) => s.tasks)
  const busy = useAgents((s) => s.agents.some(isActive))
  const [prompt, setPrompt] = useState('Explain in two sentences what a neural network is.')
  const [run, setRun] = useState<{ text: string; first?: number; total?: number; error?: string; running: boolean } | null>(null)

  const test = async () => {
    const started = performance.now()
    let first: number | undefined
    setRun({ text: '', running: true })
    try {
      const text = await chat(model, 'You are a model under test. Answer plainly.', prompt, (soFar) => {
        first ??= performance.now() - started
        setRun({ text: soFar, first, running: true })
      }, undefined, 200)
      setRun({ text, first, total: performance.now() - started, running: false })
    } catch (error) {
      setRun({ text: '', error: error instanceof Error ? error.message : String(error), running: false })
    }
  }
  const work = tasks.filter((t) => (t.category === 'Development' || t.category === 'Analytics' || t.category === 'Research') && t.status === 'Completed' && !t.simulated).slice(0, 4)
  return (
    <div>
      <Refresh />
      <Section title="Model monitoring">
        <Line label="Model in use" value={live ? model : 'none (simulation)'} />
        <Line label="Runs" value={live ? (online ? 'online, through the helper' : 'on this computer') : '—'} />
        <Services />
      </Section>
      <Section title="Tools the online model can use">
        <Line label="Weather, Wikipedia, news" value={h.helper === 'up' && h.onlineModel ? 'ready' : 'needs the online AI'} />
        <Line label="Backup online AI" value={h.backup ? 'ready' : 'not set up'} />
        <Line label="Web search" value={h.webSearch ? 'ready' : 'not set up'} />
        <Line label="Calendar (read-only)" value={h.calendar ? 'connected' : 'not connected'} />
      </Section>
      <Section title="Experiment: time a prompt">
        <textarea className="field" rows={2} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
        <button className="btn mt-1 w-full" disabled={!live || !prompt.trim() || run?.running || busy} onClick={() => void test()}>
          {run?.running ? 'Running…' : busy ? 'Wait until the agents finish' : live ? 'Run on the connected model' : 'Connect a real AI first'}
        </button>
        {run?.error && <p className="mt-1 text-xs text-red-300">{run.error}</p>}
        {run?.text && <p className="mt-1 rounded bg-black/40 p-2 text-xs whitespace-pre-wrap select-text">{run.text}</p>}
        {run?.total !== undefined && <p className="mt-1 text-[11px] text-cyan-300">First words after {((run.first ?? 0) / 1000).toFixed(1)} s · finished in {(run.total / 1000).toFixed(1)} s · {run.text.length} characters</p>}
      </Section>
      <Section title="Latest research, code and analysis">
        {work.length ? work.map((t) => (
          <details key={t.id} className="mb-1 text-xs"><summary className="cursor-pointer"><span className="text-slate-400">{t.id}</span> {t.title}</summary>
            <pre className="scroll mt-1 max-h-48 rounded bg-black/40 p-2 whitespace-pre-wrap select-text">{t.output}</pre></details>
        )) : <p className="text-xs text-slate-500">Nothing finished yet by ATLAS, CIPHER or ORACLE.</p>}
      </Section>
    </div>
  )
}
