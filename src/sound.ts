import { state } from './store'

let context: AudioContext | null = null

/** Phones only allow sound after a touch, so every "done" calls this. */
export function unlock() {
  if (!state.prefs.sound) return
  try {
    context ??= new AudioContext()
    if (context.state !== 'running') void context.resume()
  } catch (error) {
    console.warn('Sin sonido', error)
  }
}

export function beep(times = 2) {
  navigator.vibrate?.(Array.from({ length: times * 2 - 1 }, () => 180))
  if (!state.prefs.sound || !context || context.state !== 'running') return
  for (let i = 0; i < times; i++) {
    const at = context.currentTime + i * 0.28
    const tone = context.createOscillator()
    const volume = context.createGain()
    tone.frequency.value = i === times - 1 ? 1175 : 880
    volume.gain.setValueAtTime(0.0001, at)
    volume.gain.exponentialRampToValueAtTime(0.5, at + 0.015)
    volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.22)
    tone.connect(volume).connect(context.destination)
    tone.start(at)
    tone.stop(at + 0.25)
  }
}
