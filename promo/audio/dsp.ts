// A small synthesizer for the promo's original soundtrack: oscillators, plucked strings, drums,
// filters, a reverb and a WAV writer. Everything is generated here, so the score is Mergelane's own
// (MIT) with no samples or licensed music. Pure functions over Float32Array buffers.

export const RATE = 48_000

export interface Stereo {
  left: Float32Array
  right: Float32Array
}

export function stereo(seconds: number, rate = RATE): Stereo {
  const length = Math.ceil(seconds * rate)
  return { left: new Float32Array(length), right: new Float32Array(length) }
}

/** Deterministic noise (xorshift32), so every build of the soundtrack is identical. */
export function noise(seed = 1): () => number {
  let x = seed >>> 0 || 1
  return () => {
    x ^= x << 13
    x >>>= 0
    x ^= x >>> 17
    x ^= x << 5
    x >>>= 0
    return (x / 4294967296) * 2 - 1
  }
}

/** Equal-power pan: −1 left, 0 centre, 1 right. */
export function pan(position: number): [number, number] {
  const angle = ((Math.max(-1, Math.min(1, position)) + 1) * Math.PI) / 4
  return [Math.cos(angle), Math.sin(angle)]
}

/** Adds a mono signal into a stereo buffer at `start` seconds. */
export function addMono(target: Stereo, signal: Float32Array, start: number, gain = 1, position = 0, rate = RATE): void {
  const [l, r] = pan(position)
  const offset = Math.round(start * rate)
  for (let i = 0; i < signal.length; i++) {
    const j = offset + i
    if (j < 0) continue
    if (j >= target.left.length) break
    target.left[j] += signal[i] * gain * l
    target.right[j] += signal[i] * gain * r
  }
}

export function addStereo(target: Stereo, source: Stereo, gain = 1, start = 0, rate = RATE): void {
  const offset = Math.round(start * rate)
  for (let i = 0; i < source.left.length; i++) {
    const j = offset + i
    if (j < 0) continue
    if (j >= target.left.length) break
    target.left[j] += source.left[i] * gain
    target.right[j] += source.right[i] * gain
  }
}

/** Attack-hold-release envelope value at time t (seconds) for a note of `length` seconds. */
export function envelope(t: number, attack: number, length: number, release: number): number {
  if (t < 0) return 0
  if (t < attack) return t / attack
  if (t < length) return 1
  if (t < length + release) return 1 - (t - length) / release
  return 0
}

/** One-pole low-pass, in place. */
export function lowpass(signal: Float32Array, cutoff: number, rate = RATE): Float32Array {
  const a = Math.exp((-2 * Math.PI * cutoff) / rate)
  let y = 0
  for (let i = 0; i < signal.length; i++) {
    y = (1 - a) * signal[i] + a * y
    signal[i] = y
  }
  return signal
}

/** One-pole high-pass, in place. */
export function highpass(signal: Float32Array, cutoff: number, rate = RATE): Float32Array {
  const a = Math.exp((-2 * Math.PI * cutoff) / rate)
  let lp = 0
  for (let i = 0; i < signal.length; i++) {
    lp = (1 - a) * signal[i] + a * lp
    signal[i] = signal[i] - lp
  }
  return signal
}

/** State-variable band-pass with a cutoff that moves over time (Hz as a function of seconds). */
export function sweptBandpass(signal: Float32Array, cutoff: (t: number) => number, q = 1.2, rate = RATE): Float32Array {
  let low = 0
  let band = 0
  const out = new Float32Array(signal.length)
  for (let i = 0; i < signal.length; i++) {
    const f = 2 * Math.sin((Math.PI * Math.min(cutoff(i / rate), rate / 6)) / rate)
    const high = signal[i] - low - band / q
    band += f * high
    low += f * band
    out[i] = band
  }
  return out
}

/** A soft pad note: a few sine partials, slightly detuned per side, slow in and out. */
export function padNote(freq: number, length: number, options: { attack?: number; release?: number; detune?: number; bright?: number } = {}): Stereo {
  const attack = options.attack ?? 1.2
  const release = options.release ?? 1.8
  const detune = options.detune ?? 0.003
  const bright = options.bright ?? 0.35
  const out = stereo(length + release)
  const partials = [1, 2, 3, 4]
  const amps = [1, bright, bright * 0.45, bright * 0.2]
  for (let i = 0; i < out.left.length; i++) {
    const t = i / RATE
    const env = envelope(t, attack, length, release)
    if (env === 0) continue
    let l = 0
    let r = 0
    for (let p = 0; p < partials.length; p++) {
      const f = freq * partials[p]
      l += amps[p] * Math.sin(2 * Math.PI * f * (1 - detune) * t)
      r += amps[p] * Math.sin(2 * Math.PI * f * (1 + detune) * t + 0.7)
    }
    // A gentle tremolo keeps the pad alive without a slow 0.2 Hz wobble.
    const shimmer = 1 + 0.04 * Math.sin(2 * Math.PI * 3.1 * t)
    out.left[i] = l * env * shimmer * 0.25
    out.right[i] = r * env * shimmer * 0.25
  }
  return out
}

/** A plucked string (Karplus-Strong). */
export function pluck(freq: number, length: number, seed = 7, damping = 0.996): Float32Array {
  const period = Math.max(2, Math.round(RATE / freq))
  const random = noise(seed)
  const ring = new Float32Array(period)
  for (let i = 0; i < period; i++) ring[i] = random() * 0.8
  lowpass(lowpass(ring, 1800), 1800)
  const out = new Float32Array(Math.ceil(length * RATE))
  let index = 0
  for (let i = 0; i < out.length; i++) {
    const next = (index + 1) % period
    const value = damping * 0.5 * (ring[index] + ring[next])
    out[i] = ring[index]
    ring[index] = value
    index = next
  }
  // The excitation is noise: keep only the string's body, so a run of plucks never turns to hiss.
  return lowpass(lowpass(out, 3200), 3200)
}

/** A soft kick: a sine falling from 110 Hz to 45 Hz. */
export function kick(length = 0.42): Float32Array {
  const out = new Float32Array(Math.ceil(length * RATE))
  let phase = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE
    const f = 45 + 65 * Math.exp(-t / 0.045)
    phase += (2 * Math.PI * f) / RATE
    out[i] = Math.sin(phase) * Math.exp(-t / 0.16) * (t < 0.002 ? t / 0.002 : 1)
  }
  return out
}

/** A closed hi-hat: high-passed noise, 40 ms. */
export function hat(seed: number, length = 0.06): Float32Array {
  const random = noise(seed)
  const out = new Float32Array(Math.ceil(length * RATE))
  for (let i = 0; i < out.length; i++) out[i] = random() * Math.exp(-(i / RATE) / 0.014)
  return highpass(highpass(out, 6500), 6500)
}

/** A round bass note with a little second harmonic. */
export function bassNote(freq: number, length: number): Float32Array {
  const out = new Float32Array(Math.ceil((length + 0.08) * RATE))
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE
    const env = envelope(t, 0.008, length, 0.08) * Math.exp(-t / 1.2)
    out[i] = (Math.sin(2 * Math.PI * freq * t) + 0.22 * Math.sin(4 * Math.PI * freq * t)) * env
  }
  return out
}

/** A bell: inharmonic partials with their own decays. */
export function bell(freq: number, length = 3): Float32Array {
  const partials: [number, number, number][] = [
    [1, 1, 1.6],
    [2.76, 0.42, 0.7],
    [5.4, 0.2, 0.32],
    [8.93, 0.08, 0.18]
  ]
  const out = new Float32Array(Math.ceil(length * RATE))
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE
    let v = 0
    for (const [ratio, amp, decay] of partials) v += amp * Math.sin(2 * Math.PI * freq * ratio * t) * Math.exp(-t / decay)
    out[i] = v * (t < 0.003 ? t / 0.003 : 1) * 0.5
  }
  return out
}

/** Air moving past: noise through a band-pass sweeping up then down. */
export function whoosh(length = 0.7, seed = 3): Float32Array {
  const random = noise(seed)
  const source = new Float32Array(Math.ceil(length * RATE))
  for (let i = 0; i < source.length; i++) source[i] = random()
  const out = sweptBandpass(source, (t) => 400 + 3800 * Math.sin((Math.PI * t) / length), 0.9)
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE / length
    out[i] *= Math.sin(Math.PI * t) ** 2 * 0.9
  }
  return out
}

/** A rising sweep that ends on its cue: filtered noise opening up over `length` seconds. */
export function riser(length = 1, seed = 5): Float32Array {
  const random = noise(seed)
  const source = new Float32Array(Math.ceil(length * RATE))
  for (let i = 0; i < source.length; i++) source[i] = random()
  const out = sweptBandpass(source, (t) => 200 + 5000 * (t / length) ** 2, 1.6)
  for (let i = 0; i < out.length; i++) out[i] *= ((i / out.length) ** 2) * 0.8
  return out
}

/** A UI click: a 3 kHz blip with a tiny noise transient. */
export function click(seed = 11): Float32Array {
  const random = noise(seed)
  const out = new Float32Array(Math.ceil(0.05 * RATE))
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE
    out[i] = 0.6 * Math.sin(2 * Math.PI * 2900 * t) * Math.exp(-t / 0.008) + 0.3 * random() * Math.exp(-t / 0.0015)
  }
  return out
}

/** A short high tick. */
export function tick(): Float32Array {
  const out = new Float32Array(Math.ceil(0.04 * RATE))
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE
    out[i] = Math.sin(2 * Math.PI * 1760 * t) * Math.exp(-t / 0.01)
  }
  return out
}

/** A falling tone: a network going away. */
export function drop(): Float32Array {
  const out = new Float32Array(Math.ceil(0.45 * RATE))
  let phase = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE
    const f = 150 + 450 * Math.exp(-t / 0.12)
    phase += (2 * Math.PI * f) / RATE
    out[i] = Math.sin(phase) * Math.exp(-t / 0.15) * 0.8
  }
  return out
}

/** A small stereo reverb (Schroeder: parallel combs into series all-passes), returned wet only. */
export function reverb(input: Stereo, options: { room?: number; damp?: number } = {}): Stereo {
  const room = options.room ?? 0.82
  const damp = options.damp ?? 0.55
  const combs = [1557, 1617, 1491, 1422, 1277, 1356]
  const allpasses = [556, 441, 341]
  const process = (signal: Float32Array, spread: number): Float32Array => {
    const out = new Float32Array(signal.length)
    for (const base of combs) {
      const size = base + spread
      const buffer = new Float32Array(size)
      let index = 0
      let filter = 0
      for (let i = 0; i < signal.length; i++) {
        const y = buffer[index]
        filter = y * (1 - damp) + filter * damp
        buffer[index] = signal[i] + filter * room
        index = (index + 1) % size
        out[i] += y / combs.length
      }
    }
    for (const base of allpasses) {
      const size = base + spread
      const buffer = new Float32Array(size)
      let index = 0
      for (let i = 0; i < out.length; i++) {
        const delayed = buffer[index]
        const value = out[i]
        buffer[index] = value + delayed * 0.5
        out[i] = delayed - value * 0.5
        index = (index + 1) % size
      }
    }
    return out
  }
  return { left: process(input.left, 0), right: process(input.right, 23) }
}

/** Peak level of a stereo buffer. */
export function peak(buffer: Stereo): number {
  let max = 0
  for (let i = 0; i < buffer.left.length; i++) {
    max = Math.max(max, Math.abs(buffer.left[i]), Math.abs(buffer.right[i]))
  }
  return max
}

/** Fades the start and end of a buffer, in place. */
export function fadeEdges(buffer: Stereo, fadeIn: number, fadeOut: number, rate = RATE): void {
  const n = buffer.left.length
  const inSamples = Math.round(fadeIn * rate)
  const outSamples = Math.round(fadeOut * rate)
  for (let i = 0; i < n; i++) {
    let g = 1
    if (i < inSamples) g = i / inSamples
    if (i > n - outSamples) g = Math.min(g, (n - i) / outSamples)
    buffer.left[i] *= g
    buffer.right[i] *= g
  }
}

/** 16-bit PCM WAV bytes of a stereo buffer, soft-clipped so nothing wraps. */
export function encodeWav(buffer: Stereo, rate = RATE): Uint8Array {
  const frames = buffer.left.length
  const data = frames * 4
  const bytes = new Uint8Array(44 + data)
  const view = new DataView(bytes.buffer)
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i))
  }
  text(0, 'RIFF')
  view.setUint32(4, 36 + data, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 2, true)
  view.setUint32(24, rate, true)
  view.setUint32(28, rate * 4, true)
  view.setUint16(32, 4, true)
  view.setUint16(34, 16, true)
  text(36, 'data')
  view.setUint32(40, data, true)
  const clip = (x: number) => Math.tanh(x)
  for (let i = 0; i < frames; i++) {
    view.setInt16(44 + i * 4, Math.round(clip(buffer.left[i]) * 32767), true)
    view.setInt16(46 + i * 4, Math.round(clip(buffer.right[i]) * 32767), true)
  }
  return bytes
}
