import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { PanelId } from '../types'

export interface Settings {
  // map: flat 2D plan, no 3D engine. snapshot: fixed 3D views, one picture per move.
  // ultra: a still picture that is redrawn only when something changes.
  quality: 'map' | 'snapshot' | 'ultra' | 'low' | 'medium' | 'high'
  sound: boolean
  ambient: boolean
  sensitivity: number
  voiceInput: boolean
  voiceOutput: boolean
  live: boolean
  model: string
  language: string
  libraryAccess: boolean // agents may look in the Knowledge Library by themselves
  offline: boolean      // the user chose the simulation, so do not connect on start
}
const DEFAULTS: Settings = { quality: 'low', sound: false, ambient: true, sensitivity: 1, voiceInput: false, voiceOutput: false, live: false, model: '', language: 'en-US', libraryAccess: true, offline: false }

interface UiState {
  settings: Settings
  focus: string          // 'overview' | 'command' | 'executive' | 'archive' | 'tasks' | 'lab' | 'monitor' | agent id
  focusNonce: number     // bump to re-run a camera move to the same target
  selectedId: string | null
  detailTab: 'details' | 'activity'
  panel: PanelId | null
  assignFor: string | null
  assignDoc: string | null   // a library document to attach in the task window
  seenEvent: number          // newest activity the user has looked at
  hidden: boolean
  overviewOpen: boolean
  ready: boolean
  setSettings: (s: Partial<Settings>) => void
  flyTo: (focus: string) => void
  selectAgent: (id: string, tab?: 'details' | 'activity') => void
  openPanel: (p: PanelId | null) => void
  openAssign: (id: string | null, docId?: string) => void
  set: (s: Partial<UiState>) => void
  escape: () => void
  reset: () => void
}

export const useUi = create<UiState>()(persist((set, get) => ({
  settings: DEFAULTS,
  focus: 'overview', focusNonce: 0, selectedId: null, detailTab: 'details',
  panel: null, assignFor: null, assignDoc: null, seenEvent: 0, hidden: false, overviewOpen: true, ready: false,
  setSettings: (s) => set({ settings: { ...get().settings, ...s } }),
  flyTo: (focus) => set({ focus, focusNonce: get().focusNonce + 1 }),
  selectAgent: (id, tab = 'details') => set({ selectedId: id, detailTab: tab, focus: id, focusNonce: get().focusNonce + 1, panel: null, hidden: false }),
  openPanel: (panel) => set({ panel, hidden: false }),
  openAssign: (assignFor, docId) => set({ assignFor, assignDoc: docId ?? null }),
  set: (s) => set(s),
  escape: () => {
    const s = get()
    if (s.assignFor !== null) set({ assignFor: null })
    else if (s.panel) set({ panel: null })
    else if (s.selectedId) set({ selectedId: null })
    else set({ hidden: false })
  },
  reset: () => set({ selectedId: null, panel: null, assignFor: null, focus: 'overview', focusNonce: get().focusNonce + 1 }),
}), {
  name: 'jarvis-ui',
  // version 2 switches earlier installs to the ultra-light graphics once; Settings can raise it again
  version: 2,
  migrate: (saved) => { const old = saved as { settings?: Partial<Settings> }; return { settings: { ...old?.settings, quality: 'ultra' } } as UiState },
  partialize: (s) => ({ settings: s.settings }),
  merge: (saved, current) => ({ ...current, settings: { ...current.settings, ...(saved as Partial<UiState>)?.settings } }),
}))

/** True when answers come from the online AI, so the screen never calls it local. */
/** Ultra-light graphics: nothing moves by itself, so nothing is drawn while you are not moving. */
export const isUltra = () => STILL.has(useUi.getState().settings.quality)
export const STILL = new Set<Settings['quality']>(['ultra', 'snapshot'])
export const isSnapshot = () => useUi.getState().settings.quality === 'snapshot'

export const useOnline = () => useUi((s) => s.settings.live && s.settings.model.startsWith('online'))
