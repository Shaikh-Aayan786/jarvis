import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { LibraryDoc } from '../types'

export const CATEGORIES = ['Projects', 'Research', 'Reference', 'Notes', 'Data']
export const MAX_DOC_CHARS = 150_000
const MAX_TOTAL = 1_800_000 // characters; the browser allows roughly 5 MB per site

interface LibraryState {
  docs: LibraryDoc[]
  /** Adds a document the user picked. Returns a message when it cannot be added. */
  add: (name: string, text: string, category: string) => string
  remove: (id: string) => void
  move: (id: string, category: string) => void
}

/** Only what the user uploads is here, and it stays in this browser. */
export const useLibrary = create<LibraryState>()(persist((set, get) => ({
  docs: [],
  add: (name, text, category) => {
    if (text.includes('\u0000') || text.startsWith('%PDF')) return `${name}: this kind of file cannot be read. PDF, Word (.docx) and text files work.`
    if (!text.trim()) return `${name}: the file is empty.`
    if (text.length > MAX_DOC_CHARS) return `${name}: too large. The limit is about ${MAX_DOC_CHARS / 1000} thousand characters per document.`
    if (get().docs.reduce((n, d) => n + d.text.length, 0) + text.length > MAX_TOTAL) return `${name}: the library is full. Remove a document first.`
    set({ docs: [{ id: `D-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, name, category, size: text.length, addedAt: Date.now(), text }, ...get().docs] })
    return ''
  },
  remove: (id) => set({ docs: get().docs.filter((d) => d.id !== id) }),
  move: (id, category) => set({ docs: get().docs.map((d) => (d.id === id ? { ...d, category } : d)) }),
}), { name: 'jarvis-library' }))

/** Passages that contain the words searched for, best match first. */
export function searchLibrary(query: string, docs: LibraryDoc[]) {
  const words = query.toLowerCase().split(/\s+/).filter((w) => w.length > 1)
  if (!words.length) return []
  return docs.map((doc) => {
    const lower = doc.text.toLowerCase()
    const hits = words.reduce((n, w) => n + (lower.split(w).length - 1) + (doc.name.toLowerCase().includes(w) ? 5 : 0), 0)
    const at = Math.min(...words.map((w) => lower.indexOf(w)).filter((i) => i >= 0), Infinity)
    const start = Number.isFinite(at) ? Math.max(0, at - 80) : 0
    return { doc, hits, passage: (start ? '…' : '') + doc.text.slice(start, start + 260).replace(/\s+/g, ' ').trim() + '…' }
  }).filter((r) => r.hits > 0).sort((a, b) => b.hits - a.hits)
}

const COMMON = new Set('about above after again also another because before being below between both could does doing down during each every from further give have having here into just keep like list make many more most much must need only other over please same shall should some such tell than that their them then there these they this those through under until very want were what when where which while will with within would write your short brief long word words using points point thing things'.split(' '))

/**
 * Passages from the library that share enough distinctive words with a task to be worth showing an agent.
 * Plain word matching: no AI is involved, and nothing is returned when nothing clearly matches.
 */
export function relevantPassages(task: string, docs: LibraryDoc[], budget = 3600): { name: string; text: string }[] {
  const words = [...new Set(task.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? [])].filter((w) => !COMMON.has(w)).slice(0, 40)
  if (!words.length || !docs.length) return []
  const need = Math.min(2, words.length)
  const found: { name: string; text: string; score: number }[] = []
  for (const doc of docs) {
    const named = words.filter((w) => doc.name.toLowerCase().includes(w)).length
    // pieces of about 900 characters, cut at paragraph ends where there are any
    const pieces: string[] = []
    let piece = ''
    for (const part of doc.text.split(/\n\s*\n/).flatMap((p) => p.match(/[^]{1,900}/g) ?? [])) {
      if (piece && piece.length + part.length > 900) { pieces.push(piece); piece = '' }
      piece += (piece ? '\n' : '') + part
    }
    if (piece.trim()) pieces.push(piece)
    for (const text of pieces) {
      const lower = text.toLowerCase()
      const matched = words.filter((w) => lower.includes(w)).length
      if (matched >= need) found.push({ name: doc.name, text: text.trim(), score: matched + named })
    }
  }
  const picked: { name: string; text: string }[] = []
  let used = 0
  for (const p of found.sort((a, b) => b.score - a.score)) {
    if (used + p.text.length > budget || picked.length >= 5) continue
    picked.push({ name: p.name, text: p.text })
    used += p.text.length
  }
  return picked
}
