import { useRef } from 'react'
import { Group } from 'three'
import { MOVING } from '../StillCache'
import { useAmbient } from '../effects/DataStream'
import type { AvatarShape } from '../../../types'

/** Abstract holographic core; each role gets its own geometry. */
function Core({ shape, color }: { shape: AvatarShape; color: string }) {
  const solid = <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.4} metalness={0.3} roughness={0.2} toneMapped={false} />
  const wire = <meshBasicMaterial color={color} wireframe transparent opacity={0.55} toneMapped={false} />
  switch (shape) {
    case 'research': return (<>
      <mesh><sphereGeometry args={[0.32, 24, 24]} />{solid}</mesh>
      <mesh><icosahedronGeometry args={[0.68, 1]} />{wire}</mesh>
    </>)
    case 'code': return (<>
      <mesh><boxGeometry args={[0.45, 0.45, 0.45]} />{solid}</mesh>
      <mesh rotation={[0.6, 0.6, 0]}><boxGeometry args={[0.8, 0.8, 0.8]} />{wire}</mesh>
    </>)
    case 'data': return (<>
      {[0.5, 1, 0.75, 1.25].map((h, i) => (
        <mesh key={i} position={[-0.36 + i * 0.24, (h - 1) / 2, 0]}><boxGeometry args={[0.16, h, 0.16]} />{solid}</mesh>
      ))}
      <mesh><cylinderGeometry args={[0.72, 0.72, 1.3, 10, 1, true]} />{wire}</mesh>
    </>)
    case 'creative': return (<>
      <mesh><torusKnotGeometry args={[0.36, 0.11, 64, 8]} />{solid}</mesh>
      <mesh><dodecahedronGeometry args={[0.75]} />{wire}</mesh>
    </>)
    case 'automation': return (<>
      <mesh><torusGeometry args={[0.55, 0.09, 10, 8]} />{solid}</mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.38, 0.07, 10, 6]} />{solid}</mesh>
      <mesh><octahedronGeometry args={[0.2]} />{solid}</mesh>
    </>)
    default: return (<>
      <mesh><octahedronGeometry args={[0.42]} />{solid}</mesh>
      <mesh rotation={[1.2, 0.3, 0]}><torusGeometry args={[0.7, 0.025, 8, 48]} />{solid}</mesh>
      <mesh rotation={[-1.2, -0.3, 0]}><torusGeometry args={[0.62, 0.02, 8, 48]} />{solid}</mesh>
    </>)
  }
}

export default function Avatar({ shape, color, energy }: { shape: AvatarShape; color: string; energy: number }) {
  const spin = useRef<Group>(null)
  const bob = useRef<Group>(null)
  useAmbient((t, d) => {
    if (spin.current) spin.current.rotation.y += d * (0.25 + energy)
    if (bob.current) bob.current.position.y = 2.1 + Math.sin(t * 1.5) * 0.12
  })
  return (
    <group ref={bob} userData={MOVING} position={[0, 2.1, 0]}>
      <group ref={spin}><Core shape={shape} color={color} /></group>
    </group>
  )
}
