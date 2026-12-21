/** One file holding everything this app keeps in the browser, so it can be put back later or on another browser. */
const KEYS = ['jarvis-ui', 'jarvis-work', 'jarvis-tasks', 'jarvis-chat', 'jarvis-library']
const APP = 'project-jarvis'

export function downloadBackup() {
  const data: Record<string, string> = {}
  for (const key of KEYS) { const value = localStorage.getItem(key); if (value !== null) data[key] = value }
  const file = new Blob([JSON.stringify({ app: APP, version: 1, savedAt: new Date().toISOString(), data })], { type: 'application/json' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = `jarvis-backup-${new Date().toISOString().slice(0, 10)}.json`
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

/** Checks a backup file and returns what it holds, or throws a message for the person. */
export async function readBackup(file: File): Promise<{ savedAt: string; data: Record<string, string> }> {
  if (file.size > 12_000_000) throw new Error('That file is too large to be a JARVIS backup.')
  let parsed: { app?: unknown; savedAt?: unknown; data?: unknown }
  try { parsed = JSON.parse(await file.text()) } catch { throw new Error('That file is not a JARVIS backup.') }
  if (parsed?.app !== APP || typeof parsed.data !== 'object' || !parsed.data) throw new Error('That file is not a JARVIS backup.')
  const data: Record<string, string> = {}
  for (const key of KEYS) {
    const value = (parsed.data as Record<string, unknown>)[key]
    if (value === undefined) continue
    // every saved value is itself JSON; anything else means the file was changed or damaged
    try { if (typeof value !== 'string') throw 0; JSON.parse(value) } catch { throw new Error('The backup file is damaged, so nothing was changed.') }
    data[key] = value
  }
  if (!Object.keys(data).length) throw new Error('The backup file is empty.')
  return { savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : '', data }
}

/** Replaces what is saved here with the backup and starts the app again. */
export function applyBackup(data: Record<string, string>) {
  for (const key of KEYS) localStorage.removeItem(key)
  try { for (const [key, value] of Object.entries(data)) localStorage.setItem(key, value) } catch { throw new Error('The browser has no room for this backup.') }
  location.reload()
}
