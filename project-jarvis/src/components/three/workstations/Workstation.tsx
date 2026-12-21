import { useRef } from 'react'
import { AdditiveBlending, DoubleSide, Group, Mesh } from 'three'
import { useAgents, isActive } from '../../../store/agentStore'
import { useUi } from '../../../store/uiStore'
import { STATUS_COLOR, title } from '../../../utils/format'
import Platform, { Label, useHover } from '../environment/Platform'
import Avatar from '../avatars/Avatar'
import { MOVING } from '../StillCache'
import { useAmbient } from '../effects/DataStream'

export default function Workstation({ id }: { id: string }) {
  const agent = useAgents((s) => s.agents.find((a) => a.id === id))!
  const selected = useUi((s) => s.selectedId === id)
  const select = useUi((s) => s.selectAgent)
  const [hovered, handlers] = useHover(() => select(id))
  const bars = useRef<Group>(null)
  const beacon = useRef<Mesh>(null)
  const scan = useRef<Mesh>(null)

  const [x, y, z] = agent.workstationPosition
  const { color, shape } = agent.visualTheme
  const status = STATUS_COLOR[agent.status]
  const active = isActive(agent)
  const lit = hovered || selected

  useAmbient((t) => {
    bars.current?.children.forEach((b, i) => {
      const h = active ? 0.15 + Math.abs(Math.sin(t * 3 + i * 1.7)) * 0.5 : 0.1
      b.scale.y = h
      b.position.y = -0.35 + h / 2
    })
    beacon.current?.scale.setScalar(1 + Math.sin(t * (agent.status === 'ERROR' ? 8 : 3)) * (agent.status === 'IDLE' ? 0.05 : 0.22))
    if (scan.current) { scan.current.visible = active; scan.current.position.y = 0.2 + ((t * 0.9) % 3) }
  })

  return (
    // local +z faces the hub
    <group position={[x, y, z]} rotation={[0, Math.atan2(-x, -z), 0]} {...handlers}>
      <Platform radius={2.9} color={lit ? '#e0f2fe' : color} glow={lit ? 1.6 : 1}>
        {/* desk console */}
        <mesh position={[0, 0.45, 1.2]} castShadow>
          <boxGeometry args={[2.2, 0.1, 0.7]} />
          <meshStandardMaterial color="#111c33" metalness={0.8} roughness={0.25} />
        </mesh>
        {[-0.9, 0.9].map((px) => (
          <mesh key={px} position={[px, 0.22, 1.2]}>
            <boxGeometry args={[0.12, 0.45, 0.5]} />
            <meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.3} />
          </mesh>
        ))}
        {/* holographic activity display */}
        <group position={[0, 1.05, 1.3]} rotation={[-0.2, 0, 0]}>
          <mesh>
            <planeGeometry args={[1.7, 0.85]} />
            <meshBasicMaterial color={color} transparent opacity={0.1} side={DoubleSide} depthWrite={false} blending={AdditiveBlending} />
          </mesh>
          <group ref={bars} userData={MOVING}>
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <mesh key={i} position={[-0.6 + i * 0.2, 0, 0.02]}>
                <planeGeometry args={[0.1, 1]} />
                <meshBasicMaterial color={status} side={DoubleSide} toneMapped={false} transparent opacity={0.85} />
              </mesh>
            ))}
          </group>
          {agent.progress > 0 && (
            <mesh position={[-0.75 + (agent.progress / 100) * 0.75, 0.36, 0.02]} scale={[(agent.progress / 100) * 1.5, 1, 1]}>
              <planeGeometry args={[1, 0.04]} />
              <meshBasicMaterial color={status} side={DoubleSide} toneMapped={false} />
            </mesh>
          )}
        </group>
        {/* rear arch */}
        <mesh position={[0, 0.1, -0.9]}>
          <torusGeometry args={[1.9, 0.05, 8, 40, Math.PI]} />
          <meshBasicMaterial color={color} toneMapped={false} transparent opacity={0.7} />
        </mesh>
        {/* projector and light beam */}
        <mesh position={[0, 0.12, 0]}>
          <cylinderGeometry args={[0.6, 0.75, 0.24, 24]} />
          <meshStandardMaterial color="#14213d" metalness={0.9} roughness={0.2} />
        </mesh>
        <mesh position={[0, 1.2, 0]}>
          <cylinderGeometry args={[0.85, 0.5, 2, 24, 1, true]} />
          <meshBasicMaterial color={color} transparent opacity={active ? 0.11 : 0.04} side={DoubleSide} depthWrite={false} blending={AdditiveBlending} />
        </mesh>
        <mesh ref={scan} userData={MOVING} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.85, 0.9, 40]} />
          <meshBasicMaterial color={status} side={DoubleSide} toneMapped={false} />
        </mesh>
        <Avatar shape={shape} color={color} energy={active ? 1.2 : 0} />
        <mesh ref={beacon} userData={MOVING} position={[0, 3.35, 0]}>
          <sphereGeometry args={[0.13, 12, 12]} />
          <meshBasicMaterial color={status} toneMapped={false} />
        </mesh>
      </Platform>
      <Label position={[0, 4.1, 0]} onClick={() => select(id)}>
        <span className="font-semibold tracking-widest" style={{ color }}>{agent.name} <span className="text-[9px] font-normal text-slate-400">{agent.code}</span></span>
        <span className="text-[9px] text-slate-400">{agent.role}</span>
        <span className="flex items-center justify-center gap-1.5 text-[10px]" style={{ color: status }}>
          <i className="dot" style={{ background: status }} />{agent.status === 'IDLE' ? 'AVAILABLE' : agent.status}{active && ` · ${Math.round(agent.progress)}%`}
        </span>
        {hovered && <span className="text-[10px] text-slate-300">{agent.currentTask ? title(agent.currentTask).slice(0, 60) : 'No task'}<br />Click to open</span>}
      </Label>
    </group>
  )
}
