import { useUi } from '../store/uiStore'

let ctx: AudioContext | null = null

/** Tiny synthesized UI chirp; silent unless sound effects are on. */
export function beep(freq = 660) {
  if (!useUi.getState().settings.sound) return
  try {
    ctx ??= new AudioContext()
    void ctx.resume()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.03, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.15)
    osc.connect(gain).connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.16)
  } catch { /* audio unavailable */ }
}
