import { useMemo, useRef } from 'react'
import { AdditiveBlending, Points } from 'three'
import { Grid, Instance, Instances } from '@react-three/drei'
import { MOVING } from '../StillCache'
import { useAmbient } from '../effects/DataStream'
import { useAgents } from '../../../store/agentStore'
import { slotPosition, RING_SLOTS } from '../../../data/agents'
import Platform from './Platform'

/** Deterministic pseudo-random so the skyline is the same on each visit. */
const rand = (i: number) => { const v = Math.sin(i * 127.1) * 43758.5453; return v - Math.floor(v) }

function Particles({ count }: { count: number }) {
  const ref = useRef<Points>(null)
  const positions = useMemo(() => {
    const p = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      p[i * 3] = (rand(i) - 0.5) * 80
      p[i * 3 + 1] = rand(i + 9999) * 24 - 4
      p[i * 3 + 2] = (rand(i + 5555) - 0.5) * 80
    }
    return p
  }, [count])
  useAmbient((t, d) => {
    if (!ref.current) return
    ref.current.rotation.y += d * 0.012
    ref.current.position.y = Math.sin(t * 0.25) * 0.6
  })
  return (
    <points ref={ref} userData={MOVING} key={count}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry>
      <pointsMaterial size={0.09} color="#7dd3fc" transparent opacity={0.7} depthWrite={false} blending={AdditiveBlending} />
    </points>
  )
}

function Skyline() {
  const towers = useMemo(() => Array.from({ length: 70 }, (_, i) => {
    const a = (i / 70) * Math.PI * 2
    const r = 40 + rand(i) * 24
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, h: 3 + rand(i + 3) * 12, w: 1 + rand(i + 7) * 2 }
  }), [])
  return (
    <group position={[0, -9, 0]}>
      <Instances limit={70} frames={3}>
        <boxGeometry />
        <meshStandardMaterial color="#0b1226" metalness={0.7} roughness={0.4} emissive="#0f1b3d" />
        {towers.map((t, i) => <Instance key={i} position={[t.x, t.h / 2, t.z]} scale={[t.w, t.h, t.w]} />)}
      </Instances>
      <Instances limit={70} frames={3}>
        <boxGeometry />
        <meshBasicMaterial toneMapped={false} />
        {towers.map((t, i) => <Instance key={i} position={[t.x, t.h + 0.06, t.z]} scale={[t.w * 1.04, 0.1, t.w * 1.04]} color={i % 3 ? '#1d4ed8' : '#7c3aed'} />)}
      </Instances>
    </group>
  )
}

export default function Backdrop({ particles }: { particles: number }) {
  const used = useAgents((s) => s.agents.length)
  return (
    <group>
      <Grid position={[0, -9, 0]} args={[160, 160]} infiniteGrid cellSize={2} sectionSize={10} cellColor="#13234a" sectionColor="#1e40af" fadeDistance={90} fadeStrength={1.5} />
      <Skyline />
      <Particles count={particles} />
      {/* empty decks reserved for future agents */}
      {Array.from({ length: Math.max(0, RING_SLOTS - used) }, (_, i) => (
        <group key={i} position={slotPosition(used + i)}><Platform radius={1.6} color="#334155" glow={0.6} /></group>
      ))}
    </group>
  )
}
