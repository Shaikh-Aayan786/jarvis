import { useEffect } from 'react'
import { Canvas } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing'
import { useAgents, isActive } from '../../store/agentStore'
import { useUi } from '../../store/uiStore'
import Backdrop from './environment/Backdrop'
import Core from './headquarters/Core'
import Districts from './headquarters/Districts'
import Workstation from './workstations/Workstation'
import DataStream from './effects/DataStream'
import CameraRig from './camera/CameraRig'
import Pacer from './Pacer'
import StillCache from './StillCache'

function Streams() {
  // re-render only when an agent is added or changes between busy and not busy
  useAgents((s) => s.agents.map((a) => `${a.id}:${isActive(a) ? 1 : 0}`).join())
  return <>{useAgents.getState().agents.map((a) => (
    <DataStream key={a.id} to={a.workstationPosition} color={a.visualTheme.color} speed={isActive(a) ? 0.35 : 0.06} />
  ))}</>
}

function Stations() {
  const ids = useAgents((s) => s.agents.map((a) => a.id).join())
  return <>{ids.split(',').map((id) => <Workstation key={id} id={id} />)}</>
}

export default function Universe() {
  const quality = useUi((s) => s.settings.quality)
  const still = quality === 'ultra' || quality === 'snapshot'
  useEffect(() => () => { document.body.style.cursor = 'auto' }, [])
  return (
    <Canvas
      // antialiasing can only be chosen when the canvas is created
      key={quality}
      frameloop="demand"
      shadows={quality === 'high'}
      dpr={quality === 'high' ? [1, 1.75] : quality === 'medium' ? [1, 1.25] : quality === 'low' ? 0.75 : quality === 'snapshot' ? 1 : 0.65}
      camera={{ position: [0, 34, 52], fov: 48, near: 0.5, far: 220 }}
      gl={{ antialias: quality === 'medium' || quality === 'high' || quality === 'snapshot', powerPreference: 'high-performance' }}
      onCreated={() => useUi.getState().set({ ready: true })}
    >
      <color attach="background" args={['#040713']} />
      <fog attach="fog" args={['#040713', 48, 120]} />
      <ambientLight intensity={0.5} color="#93c5fd" />
      <hemisphereLight args={['#60a5fa', '#0b0720', 0.6]} />
      <directionalLight position={[12, 22, 10]} intensity={1.3} color="#dbeafe" castShadow={quality === 'high'}
        shadow-mapSize={[1024, 1024]} shadow-camera-left={-28} shadow-camera-right={28} shadow-camera-top={28} shadow-camera-bottom={-28} />
      <pointLight position={[-18, 8, 12]} color="#7c3aed" intensity={150} distance={45} />
      {/* procedural reflections, no downloaded textures */}
      <Environment resolution={64} frames={1}>
        <Lightformer position={[0, 8, -8]} scale={[14, 3, 1]} color="#38bdf8" intensity={2} />
        <Lightformer position={[-10, 3, 4]} rotation={[0, Math.PI / 2, 0]} scale={[10, 3, 1]} color="#8b5cf6" intensity={1.5} />
        <Lightformer position={[10, 3, 4]} rotation={[0, -Math.PI / 2, 0]} scale={[10, 3, 1]} color="#1d4ed8" intensity={1.5} />
      </Environment>
      <Backdrop particles={quality === 'high' ? 1800 : quality === 'medium' ? 700 : quality === 'low' ? 150 : 0} />
      <Core />
      <Stations />
      {!still && <Streams />}
      <Districts />
      <CameraRig />
      {/* ultra-light has no steady frame rate: a frame is drawn only when something asks for one */}
      {!still && <Pacer fps={quality === 'high' ? 60 : 30} />}
      {quality === 'low' || still ? <StillCache /> : (
        <EffectComposer multisampling={quality === 'high' ? 4 : 0}>
          <Bloom mipmapBlur intensity={0.75} luminanceThreshold={0.6} luminanceSmoothing={0.2} />
          <Vignette eskil={false} offset={0.2} darkness={0.7} />
        </EffectComposer>
      )}
    </Canvas>
  )
}
