import { useState, type ReactNode } from 'react'
import { AdditiveBlending } from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import type { Vec3 } from '../../../types'
import { useUi } from '../../../store/uiStore'

export { ARCHIVE_POS, EXEC_POS, LAB_POS, MONITOR_POS, TASKS_POS } from '../../../data/rooms'

/** Floating hexagonal deck with a glowing rim, shared by every area. */
export default function Platform({ radius, color, glow = 1, children }: { radius: number; color: string; glow?: number; children?: ReactNode }) {
  return (
    <group>
      <mesh position={[0, -0.25, 0]} receiveShadow>
        <cylinderGeometry args={[radius, radius * 0.92, 0.5, 6]} />
        <meshStandardMaterial color="#0d1528" metalness={0.75} roughness={0.35} />
      </mesh>
      <mesh position={[0, -1.1, 0]}>
        <cylinderGeometry args={[radius * 0.7, radius * 0.15, 1.2, 6]} />
        <meshStandardMaterial color="#080d1a" metalness={0.6} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, -Math.PI / 2]}>
        <ringGeometry args={[radius * 0.93, radius * 0.98, 6]} />
        <meshBasicMaterial color={color} toneMapped={false} transparent opacity={Math.min(1, 0.85 * glow)} />
      </mesh>
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, -Math.PI / 2]}>
        <ringGeometry args={[radius * 0.35, radius * 0.93, 6]} />
        <meshBasicMaterial color={color} transparent opacity={0.07 * glow} blending={AdditiveBlending} depthWrite={false} />
      </mesh>
      {children}
    </group>
  )
}

/** Floating HTML name tag / tooltip anchored to a 3D point. */
export function Label({ position, children, onClick }: { position: Vec3; children: ReactNode; onClick?: () => void }) {
  const hidden = useUi((s) => s.hidden)
  if (hidden) return null
  return (
    <Html position={position} center zIndexRange={[10, 0]}>
      <button onClick={onClick} className="label3d">{children}</button>
    </Html>
  )
}

export function useHover(onClick: () => void) {
  const [hovered, setHovered] = useState(false)
  const handlers = {
    onPointerOver: (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); setHovered(true); document.body.style.cursor = 'pointer' },
    onPointerOut: () => { setHovered(false); document.body.style.cursor = 'auto' },
    // ignore the click that ends a camera drag
    onClick: (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); if (e.delta < 6) onClick() },
  }
  return [hovered, handlers] as const
}
