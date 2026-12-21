import { useState } from 'react'
import { useAgents } from '../../store/agentStore'
import { useLibrary } from '../../store/libraryStore'
import { useOnline, useUi } from '../../store/uiStore'
import { MAX_FILE_CHARS, withFile } from '../../utils/format'
import { PRIORITIES, type Priority } from '../../types'

export default function TaskModal({ initial }: { initial: string }) {
  const agents = useAgents((s) => s.agents)
  const docs = useLibrary((s) => s.docs)
  const [agentId, setAgentId] = useState(initial)
  const [task, setTask] = useState('')
  const [priority, setPriority] = useState<Priority>('Normal')
  const [docId, setDocId] = useState(useUi.getState().assignDoc ?? '')
  const [file, setFile] = useState<{ name: string; text: string; cut: boolean } | null>(null)
  const [fileError, setFileError] = useState('')

  // read only the one file you pick, inside the browser
  const pick = async (picked?: File) => {
    setFile(null)
    setFileError('')
    if (!picked) return
    try {
      const text = await picked.slice(0, MAX_FILE_CHARS * 4).text()
      if (text.includes('\u0000') || text.startsWith('%PDF')) return setFileError('That is not a plain text file. PDF and Word files are not supported yet.')
      if (!text.trim()) return setFileError('That file is empty.')
      setDocId('')
      setFile({ name: picked.name, text: text.slice(0, MAX_FILE_CHARS), cut: text.length > MAX_FILE_CHARS || picked.size > MAX_FILE_CHARS * 4 })
    } catch {
      setFileError('Could not read that file.')
    }
  }
  const close = () => useUi.getState().openAssign(null)
  const isLive = useUi((s) => s.settings.live)
  const online = useOnline()
  const busy = agents.find((a) => a.id === agentId)
  const queued = busy?.currentTask && busy.status !== 'COMPLETED'
  const doc = docs.find((d) => d.id === docId)
  const attached = doc ? { name: doc.name, text: doc.text.slice(0, MAX_FILE_CHARS), cut: doc.text.length > MAX_FILE_CHARS } : file
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/50 p-4" onClick={close}>
      <form className="glass w-full max-w-md rounded-2xl p-5" onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          if (!task.trim()) return
          useAgents.getState().assign(agentId, isLive && attached ? withFile(task.trim(), attached) : task.trim(), priority)
          close()
          useUi.getState().selectAgent(agentId)
        }}>
        <h2 className="font-semibold">Create a task</h2>
        <p className="mb-3 text-xs text-amber-300">{isLive ? (online ? 'An online AI will answer in text. Your task and any attached document are sent over the internet.' : 'Your local model will answer in text. It cannot browse, open files or run anything.') : 'Simulation only. No AI model will carry this out.'}</p>
        <div className="mb-3 flex gap-2">
          <label className="flex-1"><span className="eyebrow">Agent</span>
            <select className="field mt-1" value={agentId} onChange={(e) => setAgentId(e.target.value)}>
              {agents.map((a) => <option key={a.id} value={a.id}>{a.name} · {a.category} ({a.status === 'IDLE' ? 'available' : a.status.toLowerCase()})</option>)}
            </select>
          </label>
          <label><span className="eyebrow">Priority</span>
            <select className="field mt-1" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              {PRIORITIES.map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
        </div>
        <label className="eyebrow">Task description</label>
        <textarea className="field mt-1" rows={3} autoFocus value={task} onChange={(e) => setTask(e.target.value)} placeholder="e.g. Investigate AI automation tools" />
        {isLive && (<>
          <label className="eyebrow mt-3 block">Attach a document (optional)</label>
          {docs.length > 0 && (
            <select className="field mt-1" value={docId} onChange={(e) => { setDocId(e.target.value); setFile(null) }}>
              <option value="">Nothing from the Knowledge Library</option>
              {docs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          )}
          {!doc && <input type="file" className="field mt-1" accept=".txt,.md,.csv,.json,.log,.html,.js,.ts,.py" onChange={(e) => void pick(e.target.files?.[0])} />}
          {attached && <p className="mt-1 text-xs text-slate-400">{attached.cut ? `Only the first ${MAX_FILE_CHARS} characters will be read.` : 'The whole document will be read.'} Longer documents take longer to answer.</p>}
          {fileError && <p className="mt-1 text-xs text-amber-300">{fileError}</p>}
        </>)}
        {queued && <p className="mt-2 text-xs text-slate-400">This agent already has a task, so the new one waits in its queue. High priority goes first.</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className="btn" onClick={close}>Cancel</button>
          <button type="submit" className="btn on" disabled={!task.trim()}>Assign task</button>
        </div>
      </form>
    </div>
  )
}
