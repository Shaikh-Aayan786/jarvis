import { useAgents } from '../../store/agentStore'
import { useUi } from '../../store/uiStore'
import { clock, STATUS_COLOR } from '../../utils/format'

export default function ActivityPanel() {
  const events = useAgents((s) => s.events)
  const isLive = useUi((s) => s.settings.live)
  return (
    <div>
      <p className="mb-2 rounded border border-amber-400/40 p-1.5 text-center text-[11px] tracking-widest text-amber-300">{isLive ? 'LIVE ACTIVITY · REAL AI' : 'DEMO / SIMULATED ACTIVITY'}</p>
      {events.map((e) => (
        <button key={e.id} className="flex w-full cursor-pointer gap-2 border-b border-white/5 py-1.5 text-left"
          onClick={() => e.agentId !== 'jarvis' && useUi.getState().selectAgent(e.agentId, 'activity')}>
          <i className="dot mt-1.5" style={{ background: STATUS_COLOR[e.status] }} />
          <span className="min-w-0 flex-1 text-xs">
            <span className="font-semibold">{e.agentName}</span>
            <span className="float-right text-slate-500 tabular-nums">{clock(e.at)}</span>
            <span className="block text-slate-300">{e.text}</span>
          </span>
        </button>
      ))}
    </div>
  )
}
