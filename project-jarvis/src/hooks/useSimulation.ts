import { useEffect } from 'react'
import { useAgents } from '../store/agentStore'

export function useSimulation(running: boolean) {
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => useAgents.getState().tick(), 1000)
    return () => clearInterval(t)
  }, [running])
}
