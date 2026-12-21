import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { MathUtils, Vector3 } from 'three'
import type { OrbitControls as Controls } from 'three-stdlib'
import { isSnapshot, useUi } from '../../../store/uiStore'
import { useAgents } from '../../../store/agentStore'
import { isTyping } from '../../../hooks/useKeyboard'
import { ARCHIVE_POS, EXEC_POS, LAB_POS, MONITOR_POS, TASKS_POS } from '../environment/Platform'

const v = (x: number, y: number, z: number) => new Vector3(x, y, z)

/** Camera position and target for each named destination. */
function view(focus: string): [Vector3, Vector3] {
  if (focus === 'command') return [v(0, 8, 13), v(0, 2, 0)]
  if (focus === 'archive') return [v(ARCHIVE_POS[0] * 0.55, 8, ARCHIVE_POS[2] + 14), v(ARCHIVE_POS[0], 2, ARCHIVE_POS[2])]
  if (focus === 'tasks') return [v(TASKS_POS[0] * 0.55, 8, TASKS_POS[2] + 14), v(TASKS_POS[0], 2.5, TASKS_POS[2])]
  // from behind your chair, looking across the desk at the whole headquarters
  if (focus === 'executive') return [v(0, 5.2, EXEC_POS[2] + 7.5), v(0, 1.8, EXEC_POS[2] - 6)]
  if (focus === 'lab') return [v(LAB_POS[0] + 9, 6.5, LAB_POS[2] + 9), v(LAB_POS[0], 1.8, LAB_POS[2])]
  if (focus === 'monitor') return [v(MONITOR_POS[0] - 9, 6.5, MONITOR_POS[2] + 9), v(MONITOR_POS[0], 1.8, MONITOR_POS[2])]
  const a = useAgents.getState().agents.find((x) => x.id === focus)
  if (a) {
    const [x, , z] = a.workstationPosition
    const out = v(x, 0, z).normalize()
    // view from the hub side so the agent's screen and the agent are both visible
    const side = v(-out.z, 0, out.x)
    return [v(x, 5.5, z).addScaledVector(out, -6).addScaledVector(side, 2), v(x, 1.8, z)]
  }
  return [v(0, 21, 33), v(0, 0, 1)]
}

export default function CameraRig() {
  const controls = useRef<Controls>(null)
  const camera = useThree((s) => s.camera)
  const invalidate = useThree((s) => s.invalidate)
  const get = useThree((s) => s.get)
  // lets the browser console measure drawing: jarvisScene().gl.info
  useEffect(() => { if (import.meta.env.DEV) Object.assign(window, { jarvisScene: get }) }, [get])
  const focus = useUi((s) => s.focus)
  const nonce = useUi((s) => s.focusNonce)
  const sensitivity = useUi((s) => s.settings.sensitivity)
  const goal = useRef<[Vector3, Vector3] | null>(null)
  const keys = useRef(new Set<string>())

  const fixed = useUi((s) => s.settings.quality === 'snapshot')
  useEffect(() => {
    goal.current = view(focus)
    // snapshot mode jumps straight to the view: one picture, no flight
    if (isSnapshot() && controls.current) {
      camera.position.copy(goal.current[0])
      controls.current.target.copy(goal.current[1])
      controls.current.update()
      goal.current = null
    }
    invalidate()
  }, [focus, nonce, invalidate, camera, fixed])

  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (!isTyping() && !e.ctrlKey && !e.metaKey) { keys.current.add(e.key.toLowerCase()); invalidate() } }
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase())
    const clear = () => keys.current.clear()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', clear)
    }
  }, [invalidate])

  useFrame((_, dt) => {
    const c = controls.current
    if (!c) return
    const step = Math.min(dt, 0.05)
    // free exploration: WASD glides, Q/E changes height
    const axis = (p: string, n: string) => (keys.current.has(p) ? 1 : 0) - (keys.current.has(n) ? 1 : 0)
    const free = !isSnapshot()
    const f = free ? axis('w', 's') : 0, r = free ? axis('d', 'a') : 0, h = free ? axis('e', 'q') : 0
    if (f || r || h) {
      goal.current = null
      const fwd = new Vector3().subVectors(c.target, camera.position).setY(0).normalize()
      const move = fwd.clone().multiplyScalar(f).add(v(-fwd.z, 0, fwd.x).multiplyScalar(r)).setY(h * 0.5)
      move.multiplyScalar(14 * step * sensitivity)
      c.target.add(move)
      camera.position.add(move)
    }
    if (goal.current) {
      const t = 1 - Math.exp(-3.2 * step)
      camera.position.lerp(goal.current[0], t)
      c.target.lerp(goal.current[1], t)
      if (camera.position.distanceTo(goal.current[0]) < 0.05) goal.current = null
    }
    const clamped = v(MathUtils.clamp(c.target.x, -26, 26), MathUtils.clamp(c.target.y, 0, 9), MathUtils.clamp(c.target.z, -24, 24))
    camera.position.add(clamped.clone().sub(c.target))
    c.target.copy(clamped)
    c.update()
    // ultra-light mode draws on demand, so a flight or a held key asks for the next frame itself
    if (goal.current || f || r || h) invalidate()
  })

  return (
    <OrbitControls
      ref={controls} makeDefault enableDamping={!fixed} enabled={!fixed}
      minDistance={5} maxDistance={70} maxPolarAngle={Math.PI * 0.46} minPolarAngle={0.15}
      rotateSpeed={sensitivity} zoomSpeed={sensitivity} panSpeed={sensitivity}
      onStart={() => { goal.current = null }}
    />
  )
}
