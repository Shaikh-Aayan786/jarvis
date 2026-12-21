/** Browser speech: listening and talking. Support differs between browsers and installed voices. */
/* eslint-disable @typescript-eslint/no-explicit-any */
const Recognition: any = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition

export const LANGUAGES = [
  { code: 'en-US', name: 'English' },
  { code: 'hi-IN', name: 'Hindi' },
  { code: 'ur-PK', name: 'Urdu' },
  { code: 'ar-SA', name: 'Arabic' },
  { code: 'es-ES', name: 'Spanish' },
  { code: 'fr-FR', name: 'French' },
  { code: 'de-DE', name: 'German' },
  { code: 'zh-CN', name: 'Chinese' },
]
export const languageName = (code: string) => LANGUAGES.find((l) => l.code === code)?.name ?? 'English'

let current: any = null

export const canListen = () => !!Recognition

export function stopListening() {
  current?.abort()
  current = null
}

export function listen(lang: string, onText: (text: string) => void, onError: (error: string) => void, onEnd: () => void) {
  stopListening()
  const r = new Recognition()
  current = r
  r.lang = lang
  r.onresult = (e: any) => onText(e.results[0][0].transcript)
  r.onerror = (e: any) => { if (e.error !== 'aborted') onError(e.error) }
  r.onend = () => { if (current === r) { current = null; onEnd() } }
  r.start()
}

const findVoice = (lang: string) => {
  if (!('speechSynthesis' in window)) return undefined
  const voices = speechSynthesis.getVoices()
  return voices.find((v) => v.lang === lang) ?? voices.find((v) => v.lang.startsWith(lang.slice(0, 2)))
}
// voices load late in some browsers; asking early starts the loading
if ('speechSynthesis' in window) speechSynthesis.getVoices()

export const canSpeak = (lang: string) => !!findVoice(lang)

let pending = 0
let whenQuiet: (() => void) | null = null
const settle = () => {
  if (pending > 0 || !whenQuiet) return
  const done = whenQuiet
  whenQuiet = null
  done()
}

/** Queue a sentence to be spoken. */
export function speak(text: string, lang: string) {
  const voice = findVoice(lang)
  const clean = text.replace(/[*#_`]/g, '').trim()
  if (!voice || !clean) return
  const u = new SpeechSynthesisUtterance(clean)
  u.voice = voice
  u.lang = voice.lang
  u.rate = 1.02
  pending++
  u.onend = u.onerror = () => { pending = Math.max(0, pending - 1); settle() }
  speechSynthesis.speak(u)
}

/** Run a callback once everything queued has been said. */
export function afterSpeaking(done: () => void) {
  whenQuiet = done
  settle()
}

export function hush() {
  whenQuiet = null
  pending = 0
  if ('speechSynthesis' in window) speechSynthesis.cancel()
}
