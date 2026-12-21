import { useEffect, useRef, useState } from 'react'
import { Mic, Send, Square, Trash2 } from 'lucide-react'
import { useAssistant } from '../../store/assistantStore'
import { useOnline, useUi } from '../../store/uiStore'
import { useSpeech } from '../../hooks/useSpeech'
import { LANGUAGES } from '../../utils/speech'
import { listModels, warmUp } from '../../utils/ollama'
import { useAgents } from '../../store/agentStore'

const LABEL = { ready: 'Ready', listening: 'Listening…', processing: 'Thinking…', speaking: 'Speaking…' }

export default function AssistantPanel() {
  const { messages, proposal, followUp, mode, send, confirm, delegate, silence, clear } = useAssistant()
  const delegated = useAgents((s) => s.tasks).filter((t) => t.status === 'Assigned' || t.status === 'Processing')
  const names = useAgents((s) => s.agents)
  const { settings, setSettings } = useUi()
  const [text, setText] = useState('')
  const mic = useSpeech()
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [messages, proposal, followUp])
  const talking = settings.voiceInput && settings.voiceOutput
  const online = useOnline()
  const [problem, setProblem] = useState('')
  useEffect(() => { if (settings.live && settings.model) warmUp(settings.model) }, [settings.live, settings.model])
  const connect = async () => {
    setProblem('Looking for an AI…')
    try {
      const found = await listModels()
      if (!found.length) return setProblem('Ollama has no model yet. Run: ollama pull gemma3:1b')
      silence()
      setSettings({ live: true, offline: false, model: found.includes(settings.model) ? settings.model : found[0] })
      useAgents.getState().reset()
      setProblem('')
    } catch {
      setProblem('No AI found. Start JARVIS with "Start JARVIS.cmd", then try again.')
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3">
        <div className="orb" />
        <div>
          <p className="text-sm font-semibold tracking-widest">J.A.R.V.I.S</p>
          <p className="text-[11px] text-cyan-300">{LABEL[mode]} · {settings.live ? (online ? 'online AI model' : 'local AI model') : 'scripted demo, not a real AI'}</p>
        </div>
        <button className="btn ml-auto !p-1.5" title="Clear the conversation" onClick={clear}><Trash2 size={13} /></button>
      </div>

      {!settings.live && (<>
        <button className="btn on mt-2" onClick={() => void connect()}>Connect the real AI</button>
        {problem && <p className="mt-1 text-[10px] text-amber-300">{problem}</p>}
      </>)}

      <div className="mt-2 flex items-center gap-2">
        <select className="field !w-auto !py-1" aria-label="Language" value={settings.language} onChange={(e) => { silence(); setSettings({ language: e.target.value }) }}>
          {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
        </select>
        <label className="flex items-center gap-1.5 text-xs">
          <input type="checkbox" checked={talking} onChange={(e) => { silence(); setSettings({ voiceInput: e.target.checked, voiceOutput: e.target.checked }) }} />
          Talk mode
        </label>
        <span className="ml-auto text-[10px] text-slate-400">{talking ? 'Voice mode' : 'Text mode'}</span>
        {mode !== 'ready' && <button className="btn" onClick={silence}><Square size={11} />Stop</button>}
      </div>
      {settings.live && !online && !settings.language.startsWith('en') && <p className="mt-1 text-[10px] text-amber-300">Small local models are weak outside English. Replies may be wrong or unreadable.</p>}
      {talking && <p className="mt-1 text-[10px] text-slate-400">Your browser may send microphone audio to its own online speech service.</p>}

      <div className={`wave my-1 flex h-8 flex-none items-center justify-center ${mode === 'listening' || mode === 'speaking' ? 'on' : ''}`}>
        {Array.from({ length: 32 }, (_, i) => <i key={i} style={{ animationDelay: `${(i % 9) * 0.09}s` }} />)}
      </div>

      <div className="scroll min-h-0 flex-1 space-y-2 pr-1">
        {messages.map((m) => (
          <div key={m.id} className={`max-w-[90%] ${m.from === 'you' ? 'ml-auto' : ''}`}>
            <p dir="auto" className={`rounded-xl px-3 py-2 text-xs whitespace-pre-line select-text ${m.from === 'you' ? 'bg-violet-500/20' : 'bg-cyan-500/10'}`}>{m.text}</p>
            <p className={`mt-0.5 text-[9px] text-slate-500 ${m.from === 'you' ? 'text-right' : ''}`}>{m.from === 'you' ? 'You' : 'JARVIS'} · {new Date(m.at ?? Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
          </div>
        ))}
        {proposal && (
          <div className="flex gap-2">
            <button className="btn on" onClick={() => confirm(true)}>Approve</button>
            <button className="btn" onClick={() => confirm(false)}>Cancel</button>
          </div>
        )}
        {followUp && mode !== 'processing' && (
          <div className="flex flex-wrap gap-1.5">
            <button className="btn" onClick={() => void send('Give me other ways to do that.')}>Other options</button>
            <button className="btn" onClick={() => void send('Walk me through your recommended way, step by step.')}>Step by step</button>
            <button className="btn" onClick={delegate}>Give it to {followUp.agentName}</button>
          </div>
        )}
        {delegated.map((t) => (
          <p key={t.id} className="text-[10px] text-cyan-300">{names.find((a) => a.id === t.agentId)?.name} is {t.status === 'Processing' ? `working on ${t.id} · ${Math.round(t.progress)}%` : `about to start ${t.id}`}…</p>
        ))}
        <div ref={end} />
      </div>

      <form className="mt-2 flex gap-1.5" onSubmit={(e) => { e.preventDefault(); void send(text); setText('') }}>
        <input className="field" dir="auto" placeholder="Talk to JARVIS" value={text} onChange={(e) => setText(e.target.value)} />
        <button type="button" className={`btn ${mode === 'listening' ? 'on' : ''}`} title="Microphone" onClick={mic}><Mic size={15} /></button>
        <button type="submit" className="btn" title="Send"><Send size={15} /></button>
      </form>
    </div>
  )
}
