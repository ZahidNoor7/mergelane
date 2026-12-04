// The promo's score, written against the timeline: a quiet pad for the opening and the problem, a
// soft groove from the product reveal on, a brighter layer for the advanced features, and a held
// chord with a bell for the close. Sound effects land on the timeline's cues. D major, 100 BPM.

import { cues, schedule, totalSeconds, type Scene } from '../src/lib/timeline.ts'
import {
  addMono,
  addStereo,
  bassNote,
  bell,
  click,
  drop,
  fadeEdges,
  hat,
  kick,
  padNote,
  peak,
  pluck,
  reverb,
  riser,
  stereo,
  tick,
  whoosh,
  type Stereo
} from './dsp.ts'

export const BPM = 100
export const BEAT = 60 / BPM
export const BAR = BEAT * 4

/** Note frequencies (Hz). */
const N = {
  G2: 98.0,
  A2: 110.0,
  B2: 123.47,
  Cs3: 138.59,
  D3: 146.83,
  E3: 164.81,
  Fs3: 185.0,
  G3: 196.0,
  A3: 220.0,
  B3: 246.94,
  Cs4: 277.18,
  D4: 293.66,
  E4: 329.63,
  Fs4: 369.99,
  A4: 440.0,
  B4: 493.88,
  D5: 587.33,
  Fs5: 739.99,
  A5: 880.0,
  D6: 1174.66
}

/** D – A – Bm – G, two bars each: root (bass), pad voicing, arpeggio notes. */
export const PROGRESSION = [
  { root: N.D3 / 2, pad: [N.D3, N.Fs3, N.A3, N.D4], arp: [N.D4, N.Fs4, N.A4, N.D5] },
  { root: N.A2 / 2, pad: [N.Cs3, N.E3, N.A3, N.Cs4], arp: [N.Cs4, N.E4, N.A4, N.Cs4 * 2] },
  { root: N.B2 / 2, pad: [N.B2, N.D3, N.Fs3, N.B3], arp: [N.B3, N.D4, N.Fs4, N.B4] },
  { root: N.G2 / 2, pad: [N.G2, N.B2, N.D3, N.G3], arp: [N.G3, N.B3, N.D4, N.G3 * 2] }
]

export interface Sections {
  total: number
  /** The groove runs from here (the reveal) to the close; none in a cut without a reveal. */
  grooveFrom?: number
  /** A brighter layer joins here (System merge), if the cut has it. */
  brightFrom?: number
  closeAt: number
}

export function sections(scenes: Scene[]): Sections {
  const timed = schedule(scenes)
  const at = (id: string) => timed.find((scene) => scene.id === id)?.start
  return {
    total: totalSeconds(scenes),
    grooveFrom: at('reveal'),
    brightFrom: at('systemMerge'),
    closeAt: at('close') ?? totalSeconds(scenes)
  }
}

function addPadChord(bed: Stereo, freqs: number[], start: number, length: number, gain: number, bright = 0.3): void {
  for (const [i, f] of freqs.entries()) {
    addStereo(bed, padNote(f, length, { attack: Math.min(1.4, length / 3), release: 1.6, bright }), gain / freqs.length, start + i * 0.03)
  }
}

/** The whole soundtrack for a cut, before loudness normalisation. */
export function score(scenes: Scene[]): Stereo {
  const s = sections(scenes)
  const out = stereo(s.total + 0.5)
  const bed = stereo(s.total + 0.5)
  const send = stereo(s.total + 0.5)

  // Opening and problem: a held D, then B minor under the problem, quiet and wide.
  const introEnd = s.grooveFrom ?? s.closeAt
  const problemAt = schedule(scenes).find((scene) => scene.id === 'problem')?.start
  if (problemAt !== undefined) {
    addPadChord(bed, PROGRESSION[0].pad, 0, problemAt, 0.5)
    addPadChord(bed, PROGRESSION[2].pad, problemAt, introEnd - problemAt, 0.42)
  } else {
    addPadChord(bed, PROGRESSION[0].pad, 0, introEnd, 0.5)
  }
  // A few high notes over the opening lanes.
  ;[0.6, 1.8, 3.0].forEach((t, i) => {
    if (t < introEnd) addMono(send, pluck([N.A4, N.Fs5, N.D5][i], 2, 21 + i, 0.998), t, 0.16, [-0.5, 0.4, 0][i])
  })

  // The groove: pad, bass, kick, plucked arpeggio, and hats once the brighter layer joins.
  if (s.grooveFrom !== undefined) {
    const end = s.closeAt
    let bar = 0
    for (let t = s.grooveFrom; t < end - 0.01; t += BAR, bar++) {
      const chord = PROGRESSION[Math.floor(bar / 2) % PROGRESSION.length]
      const barLength = Math.min(BAR, end - t)
      if (bar % 2 === 0) addPadChord(bed, chord.pad, t, Math.min(BAR * 2, end - t), 0.36, 0.38)
      for (let beat = 0; beat < 4; beat++) {
        const bt = t + beat * BEAT
        if (bt >= end) break
        addMono(out, kick(), bt, beat === 0 ? 0.62 : 0.5)
        addMono(out, bassNote(chord.root * 2, BEAT * 0.9), bt, 0.3)
        if (s.brightFrom !== undefined && bt >= s.brightFrom) {
          addMono(out, hat(bar * 4 + beat), bt + BEAT / 2, 0.11, 0.3)
        }
      }
      // Sixteenth-note arpeggio, rising and falling, quieter at the start of the groove.
      const pattern = [0, 1, 2, 3, 2, 1, 2, 3]
      for (let step = 0; step < 16; step++) {
        const st = t + (step * BEAT) / 4
        if (st >= t + barLength) break
        const note = chord.arp[pattern[step % pattern.length]]
        const level = 0.07 + (s.brightFrom !== undefined && st >= s.brightFrom ? 0.035 : 0)
        addMono(send, pluck(note, 0.5, 100 + bar * 16 + step), st, level * (step % 4 === 0 ? 1.25 : 1), step % 2 ? 0.35 : -0.35)
      }
    }
  }

  // Close: the home chord held, with the bell.
  addPadChord(bed, [N.D3, N.A3, N.D4, N.Fs4, N.A4], s.closeAt, Math.max(1, s.total - s.closeAt - 1.2), 0.55, 0.42)
  addMono(out, bassNote(N.D3 / 2, 2.4), s.closeAt, 0.32)

  // Sound effects on the timeline's cues.
  for (const cue of cues(scenes)) {
    switch (cue.kind) {
      case 'whoosh':
        addMono(out, whoosh(0.6, Math.round(cue.at * 10)), cue.at - 0.3, cue.gain * 0.5, 0.2)
        break
      case 'rise':
        addMono(out, riser(0.9, Math.round(cue.at * 10)), cue.at, cue.gain * 0.35)
        break
      case 'swell':
        addPadChord(send, [N.D4, N.A4, N.D5], cue.at - 0.4, 1.4, cue.gain * 0.5, 0.5)
        break
      case 'hit':
        addMono(out, kick(0.8), cue.at, cue.gain)
        addMono(out, bassNote(N.D3 / 2, 1.6), cue.at, cue.gain * 0.5)
        addMono(send, bell(N.D5, 2.5), cue.at, cue.gain * 0.18)
        break
      case 'chime':
        addMono(send, bell(N.D6, 3.2), cue.at, cue.gain * 0.22, -0.1)
        addMono(send, bell(N.A5, 3.2), cue.at + 0.09, cue.gain * 0.14, 0.15)
        break
      case 'click':
        addMono(out, click(Math.round(cue.at * 100)), cue.at, cue.gain * 0.45, 0.1)
        break
      case 'tick':
        addMono(out, tick(), cue.at, cue.gain * 0.3, -0.1)
        break
      case 'drop':
        addMono(out, drop(), cue.at, cue.gain * 0.5, -0.2)
        break
    }
  }

  // The pads and plucks get the room; drums and effects stay mostly dry.
  addStereo(send, bed, 0.6)
  const wet = reverb(send)
  addStereo(out, bed, 1)
  addStereo(out, send, 1)
  addStereo(out, wet, 0.45)
  fadeEdges(out, 0.05, 1.4)
  const top = peak(out)
  if (top > 0) {
    for (let i = 0; i < out.left.length; i++) {
      out.left[i] *= 0.7 / top
      out.right[i] *= 0.7 / top
    }
  }
  return out
}
