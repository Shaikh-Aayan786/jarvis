import { useEffect } from 'react'
import { useAgents, isActive } from '../../store/agentStore'
import { useAssistant } from '../../store/assistantStore'
import { useHealth } from '../../store/healthStore'
import { useLibrary } from '../../store/libraryStore'
import { useUi } from '../../store/uiStore'
import { ARCHIVE_POS, EXEC_POS, LAB_POS, MONITOR_POS, TASKS_POS } from '../../data/rooms'
import { STATUS_COLOR, title } from '../../utils/format'
import type { PanelId, Vec3 } from '../../types'

const hex = (r: number) => Array.from({ length: 6 }, (_, i) => `${(Math.cos((i * Math.PI) / 3) * r).toFixed(2)},${(Math.sin((i * Math.PI) / 3) * r).toFixed(2)}`).join(' ')
const MODE = { ready: 'ready', listening: 'listening', processing: 'thinking', speaking: 'speaking' }

function Room({ at, color, name, note, on, onClick }: { at: Vec3; color: string; name: string; note: string; on: boolean; onClick: () => void }) {
  return (
    <g transform={`translate(${at[0]} ${at[2]})`} className="cursor-pointer" onClick={onClick} role="button" aria-label={name}>
      <polygon points={hex(4.2)} fill={on ? `${color}33` : '#0d1528'} stroke={color} strokeWidth={on ? 0.35 : 0.18} />
      <text y={-0.3} textAnchor="middle" fontSize={1.05} fontWeight={600} fill="#e2e8f0">{name}</text>
      <text y={1.2} textAnchor="middle" fontSize={0.8} fill="#94a3b8">{note}</text>
    </g>
  )
}

/**
 * Flat map of the headquarters. Plain shapes, no 3D engine: for computers where 3D drawing is too slow,
 * and the fallback when the browser has no WebGL. Everything shown is the same live state as the 3D view.
 */
export default function FloorPlan() {
  useEffect(() => { useUi.setState({ ready: true }) }, [])
  const agents = useAgents((s) => s.agents)
  const running = useAgents((s) => s.tasks.filter((t) => t.status === 'Assigned' || t.status === 'Processing').length)
  const docs = useLibrary((s) => s.docs.length)
  const helper = useHealth((s) => s.helper)
  const mode = useAssistant((s) => s.mode)
  const focus = useUi((s) => s.focus)
  const panel = useUi((s) => s.panel)
  const selectedId = useUi((s) => s.selectedId)
  const isLive = useUi((s) => s.settings.live)
  const { selectAgent, flyTo, openPanel, set } = useUi.getState()
  const enter = (room: string, open: PanelId) => () => { set({ selectedId: null }); flyTo(room); openPanel(open) }
  return (
    <svg viewBox="-36 -24 72 50" className="h-full w-full px-14 pt-16 pb-28 select-none" preserveAspectRatio="xMidYMid meet" aria-label="Map of the headquarters">
      {/* floor rings and the paths from the command centre */}
      {[13, 26].map((r) => <circle key={r} r={r} fill="none" stroke="#1e3a5f" strokeWidth={0.08} />)}
      {[ARCHIVE_POS, TASKS_POS, EXEC_POS, LAB_POS, MONITOR_POS].map((p, i) => <line key={i} x2={p[0]} y2={p[2]} stroke="#1e3a5f" strokeWidth={0.14} />)}
      {agents.map((a) => (
        <line key={a.id} x2={a.workstationPosition[0]} y2={a.workstationPosition[2]} stroke={a.visualTheme.color} strokeWidth={isActive(a) ? 0.3 : 0.12} opacity={isActive(a) ? 0.9 : 0.4} />
      ))}

      <Room at={ARCHIVE_POS} color="#818cf8" name="Knowledge Library" note={docs ? `${docs} document${docs > 1 ? 's' : ''}` : 'empty'} on={panel === 'archive'} onClick={enter('archive', 'archive')} />
      <Room at={TASKS_POS} color="#2dd4bf" name="Task Manager" note={`${running} active`} on={panel === 'tasks'} onClick={enter('tasks', 'tasks')} />
      <Room at={LAB_POS} color="#22d3ee" name="Technology Lab" note="test the model" on={panel === 'lab'} onClick={enter('lab', 'lab')} />
      <Room at={MONITOR_POS} color="#fbbf24" name="Monitoring" note={helper === 'down' ? 'online AI not reachable' : 'live status'} on={panel === 'monitor'} onClick={enter('monitor', 'monitor')} />
      <Room at={EXEC_POS} color="#c084fc" name="Executive Office" note="your desk" on={!panel && !selectedId && focus === 'executive'} onClick={() => { set({ selectedId: null, panel: null }); flyTo('executive') }} />

      {/* command centre */}
      <g className="cursor-pointer" onClick={enter('command', 'assistant')} role="button" aria-label="JARVIS">
        <polygon points={hex(5)} fill={panel === 'assistant' ? '#38bdf833' : '#0d1528'} stroke="#38bdf8" strokeWidth={0.25} />
        <circle r={1.5} fill="#0ea5e9" opacity={mode === 'ready' ? 0.55 : 1} />
        <circle r={2.3} fill="none" stroke="#a78bfa" strokeWidth={0.12} />
        <text y={3.6} textAnchor="middle" fontSize={0.95} fontWeight={700} fill="#a5f3fc" letterSpacing={0.25}>J.A.R.V.I.S</text>
        <text y={-2.9} textAnchor="middle" fontSize={0.75} fill="#94a3b8">{isLive ? MODE[mode] : 'demo'}</text>
      </g>

      {agents.map((a) => {
        const [x, , z] = a.workstationPosition
        const status = STATUS_COLOR[a.status]
        const on = selectedId === a.id
        return (
          <g key={a.id} transform={`translate(${x} ${z})`} className="cursor-pointer" onClick={() => selectAgent(a.id)} role="button" aria-label={a.name}>
            <title>{a.currentTask ? title(a.currentTask) : a.role}</title>
            <polygon points={hex(3.4)} fill={on ? `${a.visualTheme.color}33` : '#0d1528'} stroke={on ? '#e0f2fe' : a.visualTheme.color} strokeWidth={on ? 0.35 : 0.2} />
            <text y={-1.1} textAnchor="middle" fontSize={0.92} fontWeight={700} fill={a.visualTheme.color} letterSpacing={0.06}>{a.name}</text>
            <text y={0.1} textAnchor="middle" fontSize={0.62} fill="#94a3b8">{a.code} · {a.category}</text>
            <circle cx={-1.75} cy={1.15} r={0.3} fill={status} />
            <text x={-1.25} y={1.4} fontSize={0.7} fontWeight={600} fill={status}>{a.status === 'IDLE' ? 'AVAILABLE' : a.status}</text>
            {a.progress > 0 && a.status !== 'COMPLETED' && (<>
              <rect x={-2} y={2} width={4} height={0.22} rx={0.1} fill="#1e293b" />
              <rect x={-2} y={2} width={(a.progress / 100) * 4} height={0.22} rx={0.1} fill={status} />
            </>)}
          </g>
        )
      })}
    </svg>
  )
}
