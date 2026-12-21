import { DoubleSide } from 'three'
import { Instance, Instances } from '@react-three/drei'
import { useRef } from 'react'
import type { Group } from 'three'
import Platform, { Label, useHover, ARCHIVE_POS, EXEC_POS, LAB_POS, MONITOR_POS, TASKS_POS } from '../environment/Platform'
import { MOVING } from '../StillCache'
import { useAmbient } from '../effects/DataStream'
import { useHealth } from '../../../store/healthStore'
import { useLibrary } from '../../../store/libraryStore'
import DataStream from '../effects/DataStream'
import { useUi } from '../../../store/uiStore'
import { useAgents, isActive } from '../../../store/agentStore'
import { STATUS_COLOR } from '../../../utils/format'
import type { PanelId } from '../../../types'

const open = (focus: string, panel: PanelId) => () => { useUi.getState().flyTo(focus); useUi.getState().openPanel(panel) }
const openArchive = open('archive', 'archive')
const openTasks = open('tasks', 'tasks')
const openLab = open('lab', 'lab')
const openMonitor = open('monitor', 'monitor')
const openExec = () => { useUi.getState().set({ selectedId: null, panel: null, overviewOpen: true }); useUi.getState().flyTo('executive') }

function Archive() {
  const count = useLibrary((s) => s.docs.length)
  const [hovered, handlers] = useHover(openArchive)
  const racks = [-2.2, -0.75, 0.75, 2.2]
  return (
    <group position={ARCHIVE_POS} {...handlers}>
      <Platform radius={4.2} color="#818cf8" glow={hovered ? 1.8 : 1}>
        {racks.map((x, i) => (
          <mesh key={x} position={[x, 1.6 + (i % 2) * 0.3, -1]}>
            <boxGeometry args={[0.9, 3.2 + (i % 2) * 0.6, 0.9]} />
            <meshStandardMaterial color="#111936" metalness={0.85} roughness={0.25} />
          </mesh>
        ))}
        <Instances limit={32} frames={3} frustumCulled={false}>
          <boxGeometry args={[0.7, 0.07, 0.05]} />
          <meshBasicMaterial toneMapped={false} />
          {racks.flatMap((x, i) => [0.5, 0.9, 1.3, 1.7, 2.1, 2.5, 2.9].map((y, j) => (
            <Instance key={`${x}-${y}`} position={[x, y, -0.52]} color={(i * 2 + j) % 3 ? '#6366f1' : '#22d3ee'} />
          )))}
        </Instances>
      </Platform>
      <Label position={[0, 4.8, 0]} onClick={openArchive}>
        <span className="font-semibold">Knowledge Library</span>
        <span className="text-[10px] text-slate-400">{count ? `${count} document${count > 1 ? 's' : ''} you added` : 'Empty · add your documents'}</span>
      </Label>
    </group>
  )
}

function TaskBoard() {
  const agents = useAgents((s) => s.agents)
  const running = useAgents((s) => s.tasks.filter((t) => t.status === 'Assigned' || t.status === 'Processing').length)
  const [hovered, handlers] = useHover(openTasks)
  return (
    <group position={TASKS_POS} {...handlers}>
      <Platform radius={4.2} color="#2dd4bf" glow={hovered ? 1.8 : 1}>
        <group position={[0, 2.4, -0.8]} rotation={[0, -0.6, 0]}>
          <mesh>
            <planeGeometry args={[5, 3.2]} />
            <meshBasicMaterial color="#0d9488" transparent opacity={0.12} side={DoubleSide} depthWrite={false} />
          </mesh>
          {agents.map((a, i) => {
            const w = Math.max(0.05, (a.progress / 100) * 3.8)
            return (
              <group key={a.id} position={[0, 1.3 - i * (2.6 / Math.max(1, agents.length - 1)), 0.02]}>
                <mesh position={[-2.2, 0, 0]}>
                  <circleGeometry args={[0.1, 16]} />
                  <meshBasicMaterial color={STATUS_COLOR[a.status]} toneMapped={false} />
                </mesh>
                <mesh>
                  <planeGeometry args={[3.8, 0.12]} />
                  <meshBasicMaterial color="#1e293b" />
                </mesh>
                <mesh position={[-1.9 + w / 2, 0, 0.01]} scale={[w, 1, 1]}>
                  <planeGeometry args={[1, 0.12]} />
                  <meshBasicMaterial color={STATUS_COLOR[a.status]} toneMapped={false} transparent opacity={isActive(a) ? 1 : 0.6} />
                </mesh>
              </group>
            )
          })}
        </group>
      </Platform>
      <Label position={[0, 4.8, 0]} onClick={openTasks}>
        <span className="font-semibold">Task Manager</span>
        <span className="text-[10px] text-slate-400">{running} active task{running === 1 ? '' : 's'}</span>
      </Label>
    </group>
  )
}

/** Technology Laboratory: test bench, code screens and a slowly turning model. */
function Lab() {
  const [hovered, handlers] = useHover(openLab)
  const model = useRef<Group>(null)
  useAmbient((_, d) => { if (model.current) model.current.rotation.y += d * 0.4 })
  return (
    <group position={LAB_POS} {...handlers}>
      <Platform radius={4.2} color="#22d3ee" glow={hovered ? 1.8 : 1}>
        {/* bench */}
        <mesh position={[0, 0.5, 0.4]}>
          <boxGeometry args={[3.4, 0.12, 1.1]} />
          <meshStandardMaterial color="#111c33" metalness={0.85} roughness={0.25} />
        </mesh>
        {[-1.5, 1.5].map((x) => (
          <mesh key={x} position={[x, 0.25, 0.4]}><boxGeometry args={[0.14, 0.5, 0.9]} /><meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.3} /></mesh>
        ))}
        {/* code and data screens */}
        {[-1.6, 0, 1.6].map((x, i) => (
          <group key={x} position={[x, 2, -1.6 + Math.abs(x) * 0.25]} rotation={[0, -x * 0.25, 0]}>
            <mesh><planeGeometry args={[1.4, 1.1]} /><meshBasicMaterial color="#0891b2" transparent opacity={0.14} side={DoubleSide} depthWrite={false} /></mesh>
            {[0.38, 0.22, 0.06, -0.1, -0.26, -0.42].map((y, j) => (
              <mesh key={y} position={[-0.6 + (0.3 + ((i * 3 + j * 5) % 7) * 0.1) / 2 + (j % 3) * 0.08, y, 0.01]}>
                <planeGeometry args={[0.3 + ((i * 3 + j * 5) % 7) * 0.1, 0.05]} />
                <meshBasicMaterial color={j % 3 ? '#67e8f9' : '#a78bfa'} transparent opacity={0.75} side={DoubleSide} toneMapped={false} />
              </mesh>
            ))}
          </group>
        ))}
        {/* the model on the bench */}
        <group ref={model} userData={MOVING} position={[0, 1.25, 0.4]}>
          <mesh><octahedronGeometry args={[0.42]} /><meshBasicMaterial color="#22d3ee" wireframe toneMapped={false} /></mesh>
          <mesh><octahedronGeometry args={[0.2]} /><meshStandardMaterial color="#a78bfa" emissive="#7c3aed" emissiveIntensity={1.2} toneMapped={false} /></mesh>
        </group>
      </Platform>
      <Label position={[0, 4.4, 0]} onClick={openLab}>
        <span className="font-semibold">Technology Laboratory</span>
        <span className="text-[10px] text-slate-400">Test the connected model</span>
      </Label>
    </group>
  )
}

/** Observation and Monitoring Area: a wall of status lights driven by the real checks. */
function Monitoring() {
  const [hovered, handlers] = useHover(openMonitor)
  const agents = useAgents((s) => s.agents.map((a) => a.status).join())
  const helper = useHealth((s) => s.helper)
  const local = useHealth((s) => s.local)
  const light = { up: '#34d399', down: '#f87171', unknown: '#64748b' }
  const lamps = [light[helper], light[local], ...agents.split(',').map((s) => STATUS_COLOR[s as keyof typeof STATUS_COLOR])]
  return (
    <group position={MONITOR_POS} {...handlers}>
      <Platform radius={4.2} color="#fbbf24" glow={hovered ? 1.8 : 1}>
        {/* curved screen wall */}
        {[-2, -1, 0, 1, 2].map((i) => (
          <group key={i} position={[i * 1.25, 1.9, -1.9 + Math.abs(i) * 0.35]} rotation={[0, -i * 0.22, 0]}>
            <mesh><planeGeometry args={[1.15, 1.9]} /><meshBasicMaterial color="#b45309" transparent opacity={0.13} side={DoubleSide} depthWrite={false} /></mesh>
            <mesh position={[0, 0.98, 0]}><planeGeometry args={[1.15, 0.04]} /><meshBasicMaterial color="#fbbf24" toneMapped={false} /></mesh>
          </group>
        ))}
        {/* one lamp per service and per agent */}
        {lamps.map((color, i) => (
          <mesh key={i} position={[-2.1 + i * (4.2 / Math.max(1, lamps.length - 1)), 2.2, -1.15]}>
            <circleGeometry args={[0.13, 16]} />
            <meshBasicMaterial color={color} toneMapped={false} side={DoubleSide} />
          </mesh>
        ))}
        {/* watch desk */}
        <mesh position={[0, 0.5, 1]}><boxGeometry args={[2.6, 0.1, 0.8]} /><meshStandardMaterial color="#111c33" metalness={0.85} roughness={0.25} /></mesh>
        <mesh position={[0, 0.25, 1]}><boxGeometry args={[0.5, 0.5, 0.5]} /><meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.3} /></mesh>
      </Platform>
      <Label position={[0, 4.4, 0]} onClick={openMonitor}>
        <span className="font-semibold">Monitoring Area</span>
        <span className="text-[10px] text-slate-400">Live system status</span>
      </Label>
    </group>
  )
}

function Executive() {
  const [hovered, handlers] = useHover(openExec)
  const globe = useRef<Group>(null)
  useAmbient((_, d) => { if (globe.current) globe.current.rotation.y += d * 0.15 })
  return (
    <group position={EXEC_POS} {...handlers}>
      <Platform radius={3.6} color="#c084fc" glow={hovered ? 1.8 : 1}>
        {/* curved desk */}
        <mesh position={[0, 0.6, -0.4]} rotation={[-Math.PI / 2, 0, Math.PI * 0.15]}>
          <torusGeometry args={[1.5, 0.16, 4, 40, Math.PI * 0.7]} />
          <meshStandardMaterial color="#1b2447" metalness={0.9} roughness={0.2} emissive="#4c1d95" emissiveIntensity={0.4} />
        </mesh>
        {/* command chair */}
        <mesh position={[0, 0.35, 0.6]}>
          <cylinderGeometry args={[0.45, 0.55, 0.6, 6]} />
          <meshStandardMaterial color="#1e2a4a" metalness={0.8} roughness={0.3} />
        </mesh>
        <mesh position={[0, 1.1, 1.05]}>
          <boxGeometry args={[0.8, 1.1, 0.12]} />
          <meshStandardMaterial color="#1e2a4a" metalness={0.8} roughness={0.3} emissive="#7c3aed" emissiveIntensity={0.25} />
        </mesh>
        {[-1.4, 0, 1.4].map((x) => (
          <mesh key={x} position={[x, 1.5, -2 + Math.abs(x) * 0.3]} rotation={[0, -x * 0.3, 0]}>
            <planeGeometry args={[1.1, 0.7]} />
            <meshBasicMaterial color="#a78bfa" transparent opacity={0.2} side={DoubleSide} depthWrite={false} />
          </mesh>
        ))}
        {/* desk computer */}
        <mesh position={[0.9, 0.95, -0.9]} rotation={[0, -0.5, 0]}><boxGeometry args={[0.7, 0.45, 0.04]} /><meshStandardMaterial color="#0b1224" metalness={0.9} roughness={0.2} emissive="#2563eb" emissiveIntensity={0.5} /></mesh>
        {/* panoramic glass behind the chair, with light strips */}
        {[-2, -1, 0, 1, 2].map((i) => (
          <group key={i} position={[Math.sin(i * 0.42) * 3.3, 1.7, Math.cos(i * 0.42) * 3.3]} rotation={[0, i * 0.42, 0]}>
            <mesh><planeGeometry args={[1.3, 3.2]} /><meshStandardMaterial color="#0c1a3a" metalness={1} roughness={0.08} transparent opacity={0.3} side={DoubleSide} depthWrite={false} /></mesh>
            <mesh position={[0.66, 0, 0]}><boxGeometry args={[0.05, 3.2, 0.05]} /><meshBasicMaterial color="#3b82f6" toneMapped={false} /></mesh>
          </group>
        ))}
        {/* world map: a turning wireframe globe */}
        <group ref={globe} userData={MOVING} position={[-2.1, 1.7, -0.6]}>
          <mesh><sphereGeometry args={[0.55, 12, 8]} /><meshBasicMaterial color="#38bdf8" wireframe transparent opacity={0.55} toneMapped={false} /></mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.72, 0.012, 4, 40]} /><meshBasicMaterial color="#a78bfa" toneMapped={false} /></mesh>
        </group>
      </Platform>
      <Label position={[0, 2.9, 0]} onClick={openExec}>
        <span className="font-semibold">Executive Office</span>
        <span className="text-[10px] text-slate-400">Your desk · headquarters status</span>
      </Label>
    </group>
  )
}

export default function Districts() {
  return (
    <group>
      <Archive />
      <TaskBoard />
      <Executive />
      <Lab />
      <Monitoring />
      <DataStream to={LAB_POS} color="#22d3ee" speed={0.07} count={8} />
      <DataStream to={MONITOR_POS} color="#fbbf24" speed={0.07} count={8} />
      <DataStream to={ARCHIVE_POS} color="#818cf8" speed={0.07} count={10} />
      <DataStream to={TASKS_POS} color="#2dd4bf" speed={0.07} count={10} />
      <DataStream to={EXEC_POS} color="#c084fc" />
    </group>
  )
}
