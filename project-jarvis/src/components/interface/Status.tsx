import type { Agent, AgentStatus } from '../../types'
import { STATUS_COLOR } from '../../utils/format'

export function StatusBadge({ status }: { status: AgentStatus }) {
  const c = STATUS_COLOR[status]
  return (
    <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-wider" style={{ color: c }}>
      <i className="dot" style={{ background: c }} />{status}
    </span>
  )
}

export function Progress({ agent }: { agent: Agent }) {
  return (
    <div className="h-1.5 overflow-hidden rounded bg-slate-800">
      <div className="h-full rounded transition-all duration-700" style={{ width: `${agent.progress}%`, background: STATUS_COLOR[agent.status] }} />
    </div>
  )
}
