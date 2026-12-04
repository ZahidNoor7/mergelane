import { describe, expect, it } from 'vitest'
import {
  addMono,
  addStereo,
  bassNote,
  bell,
  click,
  drop,
  encodeWav,
  envelope,
  fadeEdges,
  hat,
  highpass,
  kick,
  lowpass,
  noise,
  padNote,
  pan,
  peak,
  pluck,
  RATE,
  reverb,
  riser,
  stereo,
  sweptBandpass,
  tick,
  whoosh
} from '../audio/dsp'
import { BAR, BEAT, PROGRESSION, score, sections } from '../audio/score'
import { CUTS, TEASER_SCENES } from '../src/lib/timeline'

const rms = (signal: Float32Array, from = 0, to = signal.length) => {
  let sum = 0
  for (let i = from; i < to; i++) sum += signal[i] * signal[i]
  return Math.sqrt(sum / Math.max(1, to - from))
}

const sine = (freq: number, seconds = 0.5) =>
  Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => Math.sin((2 * Math.PI * freq * i) / RATE))

describe('dsp building blocks', () => {
  it('makes deterministic noise in range', () => {
    const a = noise(9)
    const b = noise(9)
    for (let i = 0; i < 1000; i++) {
      const v = a()
      expect(v).toBe(b())
      expect(Math.abs(v)).toBeLessThanOrEqual(1)
    }
    expect(noise(0)()).not.toBeNaN()
  })

  it('pans with equal power', () => {
    const [l, r] = pan(0)
    expect(l * l + r * r).toBeCloseTo(1)
    expect(pan(-1)[1]).toBeCloseTo(0)
    expect(pan(5)[0]).toBeCloseTo(0)
  })

  it('mixes mono and stereo signals at an offset, within the buffer', () => {
    const target = stereo(0.01)
    const signal = new Float32Array(1000).fill(1)
    addMono(target, signal, 0.005, 0.5, -1)
    const at = Math.round(0.005 * RATE)
    expect(target.left[at - 1]).toBe(0)
    expect(target.left[at]).toBeCloseTo(0.5)
    expect(target.right[at]).toBeCloseTo(0)
    addMono(target, signal, -0.001)
    const source = stereo(0.02)
    source.left.fill(1)
    addStereo(target, source, 0.25, -0.001)
    expect(target.left[0]).toBeGreaterThan(0)
  })

  it('shapes notes with attack, hold and release', () => {
    expect(envelope(-1, 0.1, 1, 0.5)).toBe(0)
    expect(envelope(0.05, 0.1, 1, 0.5)).toBeCloseTo(0.5)
    expect(envelope(0.5, 0.1, 1, 0.5)).toBe(1)
    expect(envelope(1.25, 0.1, 1, 0.5)).toBeCloseTo(0.5)
    expect(envelope(2, 0.1, 1, 0.5)).toBe(0)
  })

  it('filters: low-pass keeps lows, high-pass keeps highs, band-pass follows its cutoff', () => {
    expect(rms(lowpass(sine(8000), 300))).toBeLessThan(rms(lowpass(sine(100), 300)))
    const dc = new Float32Array(4800).fill(1)
    expect(Math.abs(highpass(dc, 500)[4799])).toBeLessThan(0.01)
    const band = sweptBandpass(sine(1000), () => 1000)
    expect(rms(band, 12000)).toBeGreaterThan(rms(sweptBandpass(sine(1000), () => 8000), 12000))
  })

  it('synthesises each instrument and effect with sound in it', () => {
    const pad = padNote(220, 0.5)
    expect(pad.left.length).toBe(Math.ceil((0.5 + 1.8) * RATE))
    expect(rms(pad.left)).toBeGreaterThan(0)
    const string = pluck(440, 0.5)
    expect(rms(string, 0, 2400)).toBeGreaterThan(rms(string, 21600, 24000))
    const parts = [kick(), hat(1), bassNote(55, 0.3), bell(1000, 0.5), whoosh(), riser(), click(), tick(), drop()]
    for (const part of parts) {
      expect(part.length).toBeGreaterThan(0)
      expect(rms(part)).toBeGreaterThan(0)
      expect(part.every(Number.isFinite)).toBe(true)
    }
  })

  it('adds a reverb tail after the sound stops', () => {
    const input = stereo(1)
    input.left[0] = 1
    input.right[0] = 1
    const wet = reverb(input)
    expect(rms(wet.left, RATE / 4, RATE / 2)).toBeGreaterThan(0)
    expect(wet.right.length).toBe(input.right.length)
  })

  it('finds the peak, fades the edges and writes a valid WAV', () => {
    const buffer = stereo(0.1)
    buffer.left.fill(0.5)
    buffer.right.fill(-0.8)
    expect(peak(buffer)).toBeCloseTo(0.8)
    fadeEdges(buffer, 0.01, 0.01)
    expect(buffer.left[0]).toBe(0)
    expect(buffer.left[2400]).toBeCloseTo(0.5)
    expect(Math.abs(buffer.right[buffer.right.length - 1])).toBeLessThan(0.01)
    const wav = encodeWav(buffer)
    const text = (at: number) => String.fromCharCode(...wav.slice(at, at + 4))
    expect(text(0)).toBe('RIFF')
    expect(text(8)).toBe('WAVE')
    expect(text(36)).toBe('data')
    const view = new DataView(wav.buffer)
    expect(view.getUint32(24, true)).toBe(RATE)
    expect(view.getUint16(22, true)).toBe(2)
    expect(wav.length).toBe(44 + buffer.left.length * 4)
  })
})

describe('score', () => {
  it('times the sections from the cut', () => {
    expect(BAR).toBeCloseTo(BEAT * 4)
    expect(PROGRESSION).toHaveLength(4)
    const main = sections(CUTS.main)
    expect(main).toMatchObject({ total: 98, grooveFrom: 16, brightFrom: 65, closeAt: 89 })
    const teaser = sections(TEASER_SCENES)
    expect(teaser.grooveFrom).toBeUndefined()
    expect(teaser.closeAt).toBe(6.5)
    expect(sections([{ ...CUTS.main[1], duration: 4 }]).closeAt).toBe(4)
  })

  it('builds the same soundtrack every time, normalised below full scale', () => {
    const a = score(TEASER_SCENES)
    const b = score(TEASER_SCENES)
    expect(a.left.length).toBe(Math.ceil((15 + 0.5) * RATE))
    expect(peak(a)).toBeCloseTo(0.7, 3)
    expect(a.left.slice(RATE, RATE + 100)).toEqual(b.left.slice(RATE, RATE + 100))
  })

  it('scores a cut with a groove and a brighter layer', () => {
    const social = score(CUTS.social)
    expect(peak(social)).toBeCloseTo(0.7, 3)
    // The groove is louder than the opening.
    expect(rms(social.left, 8 * RATE, 12 * RATE)).toBeGreaterThan(rms(social.left, 1 * RATE, 3 * RATE))
  })

  it('scores a cut that has no problem scene with one opening chord', () => {
    const quiet = score([{ ...CUTS.main[0], duration: 3 }])
    expect(peak(quiet)).toBeCloseTo(0.7, 3)
  })
})
