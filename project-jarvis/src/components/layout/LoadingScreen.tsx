import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { useUi } from '../../store/uiStore'

const STEPS = ['Loading the headquarters', 'Preparing six agent departments', 'Opening the command centre', 'Taking you to your office']

export default function LoadingScreen({ onDone }: { onDone: () => void }) {
  const ready = useUi((s) => s.ready)
  const isLive = useUi((s) => s.settings.live)
  const [pct, setPct] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setPct((p) => Math.min(100, p + 4)), 90)
    return () => clearInterval(t)
  }, [])
  useEffect(() => { if (pct >= 100 && ready) onDone() }, [pct, ready, onDone])
  const shown = ready ? pct : Math.min(pct, 92)
  return (
    <motion.div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#040713] p-6" exit={{ opacity: 0, scale: 1.08 }} transition={{ duration: 0.9 }}>
      <div className="orb mb-8 !h-20 !w-20" />
      <h1 className="text-center text-3xl font-bold tracking-[0.5em]">J.A.R.V.I.S</h1>
      <p className="eyebrow mt-3 text-center">Just A Rather Very Intelligent System</p>
      <p className="mt-1 text-center text-xs text-slate-400">Starting your AI headquarters…</p>
      <div className="mt-6 h-1 w-72 overflow-hidden rounded bg-slate-800">
        <div className="h-full bg-gradient-to-r from-cyan-400 to-violet-500 transition-all" style={{ width: `${shown}%` }} />
      </div>
      <ul className="mt-5 space-y-1 text-xs">
        {STEPS.map((s, i) => <li key={s} className={shown >= (i + 1) * 25 ? 'text-cyan-300' : 'text-slate-500'}>{shown >= (i + 1) * 25 ? '✓' : '·'} {s}</li>)}
      </ul>
      <p className="mt-8 text-center text-[11px] text-amber-300/80">{isLive ? 'Agents are answered by a real AI model.' : 'Simulated environment. No real AI agents are being connected.'}</p>
    </motion.div>
  )
}
