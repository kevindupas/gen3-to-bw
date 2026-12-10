/** Short synthesised sounds (no file, no official music). They can be turned off in the settings. */
const KEY = 'gen3-to-bw.sounds'

export type SoundName = 'success' | 'error' | 'pop'

let ctx: AudioContext | null = null

export const soundsEnabled = () => localStorage.getItem(KEY) !== '0'
export const setSoundsEnabled = (on: boolean) => localStorage.setItem(KEY, on ? '1' : '0')

/** Call it during a click: the system only allows sound after a user action. */
export function unlockSound() {
  if (!soundsEnabled()) return
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
  } catch {
    ctx = null // no audio output: the app stays silent
  }
}

function note(
  freq: number,
  at: number,
  length: number,
  gain: number,
  type: OscillatorType,
  slideTo?: number,
) {
  if (!ctx) return
  const t = ctx.currentTime + at
  const osc = ctx.createOscillator()
  const vol = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t)
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + length)
  vol.gain.setValueAtTime(0.0001, t)
  vol.gain.exponentialRampToValueAtTime(gain, t + 0.01)
  vol.gain.exponentialRampToValueAtTime(0.0001, t + length)
  osc.connect(vol).connect(ctx.destination)
  osc.start(t)
  osc.stop(t + length + 0.02)
}

export function playSound(name: SoundName) {
  if (!soundsEnabled() || !ctx || ctx.state !== 'running') return
  if (name === 'pop') note(420, 0, 0.09, 0.05, 'sine', 840)
  else if (name === 'error') {
    note(311, 0, 0.18, 0.08, 'triangle')
    note(220, 0.16, 0.34, 0.08, 'triangle')
  } else {
    // Rising arpeggio, last note held.
    ;[587, 740, 880, 1175].forEach((f, i) => note(f, i * 0.11, i === 3 ? 0.9 : 0.22, 0.12, 'triangle'))
    note(1760, 0.44, 0.9, 0.04, 'sine')
  }
}
