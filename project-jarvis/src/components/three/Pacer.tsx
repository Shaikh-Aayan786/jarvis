import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { useAgents, isActive } from '../../store/agentStore'
import { useAssistant } from '../../store/assistantStore'
import { useUi } from '../../store/uiStore'

/** While the local model is writing, draw rarely: it needs the same processor. */
const modelBusy = () => useUi.getState().settings.live && !useUi.getState().settings.model.startsWith('online') &&
  (useAssistant.getState().mode === 'processing' || useAssistant.getState().mode === 'speaking' || useAgents.getState().agents.some(isActive))

/** Draws at a steady rate. An even 30 frames looks smoother than a jumpy maximum. */
export default function Pacer({ fps }: { fps: number }) {
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    let frame = 0
    let last = 0
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick)
      if (now - last < 1000 / (modelBusy() ? 8 : fps) - 4) return
      last = now
      invalidate()
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [fps, invalidate])
  return null
}
