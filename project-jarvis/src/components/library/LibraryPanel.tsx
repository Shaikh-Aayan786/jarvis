import { useRef, useState } from 'react'
import { FileText, Search, Send, Trash2, Upload } from 'lucide-react'
import { CATEGORIES, searchLibrary, useLibrary } from '../../store/libraryStore'
import { useUi } from '../../store/uiStore'
import { DOCUMENT_TYPES, readDocument } from '../../utils/readDocument'
import type { LibraryDoc } from '../../types'

const kb = (chars: number) => (chars < 1024 ? `${chars} chars` : `${Math.round(chars / 1024)} KB`)
const day = (at: number) => new Date(at).toLocaleDateString([], { day: 'numeric', month: 'short' })

export default function LibraryPanel() {
  const { docs, add, remove, move } = useLibrary()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState(CATEGORIES[0])
  const [filter, setFilter] = useState('All')
  const [openId, setOpenId] = useState<string | null>(null)
  const [problems, setProblems] = useState<string[]>([])
  const input = useRef<HTMLInputElement>(null)
  const [reading, setReading] = useState('')
  const shared = useUi((s) => s.settings.libraryAccess)

  // only the files picked here are read, inside the browser
  const upload = async (files: FileList | null) => {
    const failed: string[] = []
    for (const file of [...(files ?? [])]) {
      setReading(file.name)
      try { const problem = add(file.name, await readDocument(file), category); if (problem) failed.push(problem) } catch (error) { failed.push(`${file.name}: ${error instanceof Error && error.message ? error.message : 'could not be read.'}`) }
    }
    setReading('')
    setProblems(failed)
    if (input.current) input.current.value = ''
  }

  const found = query.trim() ? searchLibrary(query, docs) : null
  const listed = (found ? found.map((r) => r.doc) : docs).filter((d) => filter === 'All' || d.category === filter)
  const open = docs.find((d) => d.id === openId)
  const row = (d: LibraryDoc, passage?: string) => (
    <button key={d.id} className={`mt-1 block w-full cursor-pointer rounded px-1.5 py-1 text-left text-xs hover:bg-cyan-500/10 ${openId === d.id ? 'bg-cyan-500/20' : ''}`} onClick={() => setOpenId(openId === d.id ? null : d.id)}>
      <span className="flex items-center gap-2"><FileText size={12} className="flex-none" /><span className="min-w-0 flex-1 truncate">{d.name}</span><span className="text-slate-500">{d.category} · {kb(d.size)} · {day(d.addedAt)}</span></span>
      {passage && <span className="mt-0.5 block text-[11px] text-slate-400">{passage}</span>}
    </button>
  )

  return (
    <div>
      <p className="mb-2 text-[11px] text-slate-400">Only documents you add are here. They are kept in this browser. {shared ? 'Agents look here for passages that match their task; you can turn that off in Settings.' : 'An agent sees one only when you send it.'}</p>
      <div className="flex gap-1.5">
        <select className="field !w-auto" aria-label="Category for new documents" value={category} onChange={(e) => setCategory(e.target.value)}>
          {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
        <button className="btn flex-1" onClick={() => input.current?.click()}><Upload size={13} />Add documents</button>
        <input ref={input} type="file" multiple hidden accept={DOCUMENT_TYPES} onChange={(e) => void upload(e.target.files)} />
      </div>
      <p className="mt-1 text-[11px] text-slate-500">{reading ? `Reading ${reading}…` : 'PDF, Word (.docx) and text files.'}</p>
      {problems.map((p) => <p key={p} className="mt-1 text-[11px] text-amber-300">{p}</p>)}

      <div className="relative mt-2">
        <Search size={13} className="absolute top-2.5 right-2.5 text-slate-500" />
        <input className="field" placeholder="Search names and contents" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <div className="scroll mt-1.5 flex gap-1 overflow-x-auto pb-1">
        {['All', ...CATEGORIES].map((c) => (
          <button key={c} className={`btn !px-2 !py-0.5 !text-[11px] whitespace-nowrap ${filter === c ? 'on' : ''}`} onClick={() => setFilter(c)}>
            {c} {c === 'All' ? docs.length : docs.filter((d) => d.category === c).length}
          </button>
        ))}
      </div>

      <h3 className="eyebrow mt-2">{found ? `Search results · ${listed.length}` : filter === 'All' ? 'Recent documents' : filter}</h3>
      {listed.length ? listed.map((d) => row(d, found?.find((r) => r.doc.id === d.id)?.passage))
        : <p className="mt-1 text-xs text-slate-500">{docs.length ? 'Nothing matches.' : 'The library is empty. Add a document to begin.'}</p>}

      {open && (
        <div className="mt-2 rounded-lg border border-cyan-400/30 p-2 text-xs">
          <p className="font-semibold break-all">{open.name}</p>
          <p className="text-slate-400">{kb(open.size)} · added {new Date(open.addedAt).toLocaleString()}</p>
          <div className="mt-1.5 flex gap-1.5">
            <select className="field !w-auto !py-1" aria-label="Category" value={open.category} onChange={(e) => move(open.id, e.target.value)}>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
            <button className="btn flex-1" title="Give this document to an agent with a task" onClick={() => useUi.getState().openAssign('research', open.id)}><Send size={12} />Send to an agent</button>
            <button className="btn" title="Remove from the library" onClick={() => { remove(open.id); setOpenId(null) }}><Trash2 size={12} /></button>
          </div>
          <pre className="scroll mt-1.5 max-h-56 rounded bg-black/40 p-2 whitespace-pre-wrap select-text">{open.text.slice(0, 3000)}{open.text.length > 3000 ? '\n… (preview shows the first 3,000 characters)' : ''}</pre>
        </div>
      )}
    </div>
  )
}
