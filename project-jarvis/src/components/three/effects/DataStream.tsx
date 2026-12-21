import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, InstancedMesh, Object3D, QuadraticBezierCurve3, Vector3 } from 'three'
import { MOVING } from '../StillCache'
import { isUltra, STILL, useUi } from '../../../store/uiStore'
import type { Vec3 } from '../../../types'

/** Frame callback with a clock that freezes when ambient animation is off. */
export function useAmbient(fn: (time: number, delta: number) => void) {
  const time = useRef(0)
  useFrame((_, delta) => {
    const d = useUi.getState().settings.ambient && !isUltra() ? Math.min(delta, 0.1) : 0
    time.current += d
    fn(time.current, d)
  })
}

const dummy = new Object3D()

/** Glowing pathway from the hub to a platform with packets travelling along it. */
export default function DataStream({ to, color, speed = 0.12, count = 7 }: { to: Vec3; color: string; speed?: number; count?: number }) {
  const mesh = useRef<InstancedMesh>(null)
  const travel = useRef(0)
  const curve = useMemo(() => {
    const end = new Vector3(...to)
    const dir = end.clone().setY(0).normalize()
    const a = dir.clone().multiplyScalar(4.6).setY(0.25)
    const b = end.clone().addScaledVector(dir, -2.9).setY(0.25)
    return new QuadraticBezierCurve3(a, a.clone().lerp(b, 0.5).setY(2.2), b)
  }, [to])

  useAmbient((_, d) => {
    if (!mesh.current) return
    travel.current += d * speed
    for (let i = 0; i < count; i++) {
      const u = (travel.current + i / count) % 1
      curve.getPointAt(u, dummy.position)
      dummy.scale.setScalar(0.4 + Math.sin(u * Math.PI) * 0.8)
      dummy.updateMatrix()
      mesh.current.setMatrixAt(i, dummy.matrix)
    }
    mesh.current.instanceMatrix.needsUpdate = true
  })

  const still = useUi((s) => STILL.has(s.settings.quality))
  return (
    <group>
      <mesh>
        <tubeGeometry args={[curve, 40, 0.035, 6]} />
        <meshBasicMaterial color={color} transparent opacity={0.35} blending={AdditiveBlending} depthWrite={false} />
      </mesh>
      {!still && <instancedMesh ref={mesh} userData={MOVING} args={[undefined, undefined, count]} frustumCulled={false}>
        <sphereGeometry args={[0.11, 6, 5]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </instancedMesh>}
    </group>
  )
}
