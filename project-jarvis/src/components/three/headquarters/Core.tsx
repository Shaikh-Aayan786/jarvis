import { useRef } from 'react'
import { AdditiveBlending, DoubleSide, Group, Mesh } from 'three'
import Platform, { Label, useHover } from '../environment/Platform'
import { MOVING } from '../StillCache'
import { useAmbient } from '../effects/DataStream'
import { useUi } from '../../../store/uiStore'
import { useAssistant } from '../../../store/assistantStore'
import { useAgents, isActive } from '../../../store/agentStore'

const openJarvis = () => { useUi.getState().flyTo('command'); useUi.getState().openPanel('assistant') }

export default function Core() {
  const mode = useAssistant((s) => s.mode)
  const isLive = useUi((s) => s.settings.live)
  const active = useAgents((s) => s.agents.filter(isActive).length)
  const [hovered, handlers] = useHover(openJarvis)
  const heart = useRef<Mesh>(null)
  const rings = useRef<Group>(null)
  const panels = useRef<Group>(null)

  useAmbient((t, d) => {
    const busy = mode === 'ready' ? 1 : 3
    heart.current?.scale.setScalar(1 + Math.sin(t * 2 * busy) * 0.04 * busy)
    rings.current?.children.forEach((r, i) => { r.rotation.x += d * (0.2 + i * 0.12) * busy; r.rotation.y += d * (0.15 + i * 0.1) })
    if (panels.current) panels.current.rotation.y += d * 0.08
  })

  return (
    <group>
      <Platform radius={5} color="#38bdf8" glow={hovered ? 1.6 : 1}>
        {[2, 3.1, 4].map((r) => (
          <mesh key={r} position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[r, r + 0.04, 64]} />
            <meshBasicMaterial color="#22d3ee" toneMapped={false} transparent opacity={0.6} />
          </mesh>
        ))}
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <group key={i} rotation={[0, (i * Math.PI) / 3, 0]}>
            <mesh position={[0, 1, 3.9]} rotation={[-0.25, 0, 0]}>
              <boxGeometry args={[0.18, 2.2, 0.25]} />
              <meshStandardMaterial color="#14213d" metalness={0.9} roughness={0.25} emissive="#1e3a8a" emissiveIntensity={0.5} />
            </mesh>
          </group>
        ))}
      </Platform>
      <group position={[0, 3, 0]} {...handlers}>
        <mesh ref={heart} userData={MOVING}>
          <icosahedronGeometry args={[0.9, 3]} />
          <meshStandardMaterial color="#67e8f9" emissive="#0ea5e9" emissiveIntensity={1.6} toneMapped={false} />
        </mesh>
        <mesh>
          <icosahedronGeometry args={[1.35, 1]} />
          <meshBasicMaterial color="#a78bfa" wireframe transparent opacity={0.35} />
        </mesh>
        <group ref={rings} userData={MOVING}>
          {[1.8, 2.15, 2.5].map((r, i) => (
            <mesh key={r} rotation={[i, i * 0.7, 0]}>
              <torusGeometry args={[r, 0.025, 5, 64]} />
              <meshBasicMaterial color={i === 1 ? '#a78bfa' : '#22d3ee'} toneMapped={false} />
            </mesh>
          ))}
        </group>
        <pointLight color="#22d3ee" intensity={40} distance={18} />
      </group>
      {/* light column */}
      <mesh position={[0, 9, 0]}>
        <cylinderGeometry args={[0.15, 0.7, 12, 24, 1, true]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.07} side={DoubleSide} depthWrite={false} blending={AdditiveBlending} />
      </mesh>
      {/* orbiting information panels */}
      <group ref={panels} userData={MOVING} position={[0, 2.4, 0]}>
        {[0, 1, 2, 3].map((i) => (
          <group key={i} rotation={[0, (i * Math.PI) / 2, 0]}>
            <group position={[0, 0, 4.2]}>
              <mesh>
                <planeGeometry args={[1.4, 0.8]} />
                <meshBasicMaterial color="#38bdf8" transparent opacity={0.09} side={DoubleSide} depthWrite={false} blending={AdditiveBlending} />
              </mesh>
              {[0.22, 0.04, -0.14].map((y, j) => (
                <mesh key={y} position={[-0.15 * (j % 2), y, 0.01]}>
                  <planeGeometry args={[1 - 0.3 * (j % 2), 0.035]} />
                  <meshBasicMaterial color="#7dd3fc" transparent opacity={0.7} side={DoubleSide} />
                </mesh>
              ))}
            </group>
          </group>
        ))}
      </group>
      <Label position={[0, 6.4, 0]} onClick={openJarvis}>
        <span className="font-semibold tracking-[0.3em] text-cyan-200">J.A.R.V.I.S</span>
        <span className="text-[10px] text-slate-400">{hovered ? 'Open the assistant' : `Command Centre · ${active} agents active (${isLive ? 'real AI' : 'simulated'})`}</span>
      </Label>
    </group>
  )
}
