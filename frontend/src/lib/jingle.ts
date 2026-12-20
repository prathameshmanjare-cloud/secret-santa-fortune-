/**
 * Synthesised jingle-bell loop (Web Audio, no audio files). The tune is the public-domain
 * "Jingle Bells" chorus (1857), rendered with bell-like partials plus a light sleigh-bell shimmer.
 */
const NOTE: Record<string, number> = { C: 523.25, D: 587.33, E: 659.25, F: 698.46, G: 783.99 }
const TUNE: [string, number][] = [
  ['E', 1], ['E', 1], ['E', 2], ['E', 1], ['E', 1], ['E', 2], ['E', 1], ['G', 1], ['C', 1.5], ['D', 0.5], ['E', 4],
  ['F', 1], ['F', 1], ['F', 1.5], ['F', 0.5], ['F', 1], ['E', 1], ['E', 1], ['E', 0.5], ['E', 0.5], ['E', 1], ['D', 1], ['D', 1], ['E', 1], ['D', 2], ['G', 2],
]
const BEAT = 0.46 // seconds per beat
const GAP = 1 // beats of silence between loops

let ctx: AudioContext | null = null
let master: GainNode | null = null
let timer: ReturnType<typeof setInterval> | null = null
let idx = 0
let nextAt = 0
let noise: AudioBuffer | null = null

function bell(t: number, freq: number, dur: number) {
  if (!ctx || !master) return
  const partials: [number, number][] = [[1, 0.5], [2.76, 0.22], [5.4, 0.1], [8.9, 0.05]]
  for (const [ratio, amp] of partials) {
    const o = ctx.createOscillator(); const g = ctx.createGain()
    o.type = 'sine'; o.frequency.value = freq * ratio
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(amp, t + 0.006)
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(2.2, dur * 1.8 + 0.5) / (1 + ratio * 0.12))
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 2.4)
  }
}

function shimmer(t: number) {
  if (!ctx || !master || !noise) return
  const src = ctx.createBufferSource(); src.buffer = noise
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 7200; f.Q.value = 2.5
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16)
  src.connect(f); f.connect(g); g.connect(master); src.start(t, Math.random() * 0.5, 0.2)
}

function schedule() {
  if (!ctx) return
  while (nextAt < ctx.currentTime + 0.6) {
    const [n, beats] = TUNE[idx]
    bell(nextAt, NOTE[n], beats * BEAT)
    shimmer(nextAt)
    if (beats >= 1) shimmer(nextAt + (BEAT * beats) / 2)
    nextAt += beats * BEAT
    idx += 1
    if (idx >= TUNE.length) { idx = 0; nextAt += GAP * BEAT }
  }
}

export const jingle = {
  /** Returns true when audio is actually running (browsers may block until a user gesture). */
  async start(volume = 0.5): Promise<boolean> {
    try {
      if (!ctx) {
        ctx = new AudioContext()
        master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination)
        noise = ctx.createBuffer(1, ctx.sampleRate * 0.7, ctx.sampleRate)
        const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
      }
      if (ctx.state !== 'running') await ctx.resume()
      if (ctx.state !== 'running') return false
      master!.gain.cancelScheduledValues(ctx.currentTime)
      master!.gain.setTargetAtTime(volume * 0.5, ctx.currentTime, 0.4)
      if (!timer) { idx = 0; nextAt = ctx.currentTime + 0.1; timer = setInterval(schedule, 120) }
      return true
    } catch { return false }
  },
  stop() {
    if (timer) { clearInterval(timer); timer = null }
    if (ctx && master) { master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(0, ctx.currentTime, 0.15) }
  },
}
