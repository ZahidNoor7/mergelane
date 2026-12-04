// SubRip (.srt) subtitles from the timeline: one for the on-screen words of each cut (for viewers
// with sound off or using captions), and one for the narration written for a later voice-over.

import { schedule, type Scene } from '../src/lib/timeline.ts'

/** 83.5 → "00:01:23,500". */
export function srtTime(seconds: number): string {
  const ms = Math.max(0, Math.round(seconds * 1000))
  const h = Math.floor(ms / 3_600_000)
  const m = Math.floor((ms % 3_600_000) / 60_000)
  const s = Math.floor((ms % 60_000) / 1000)
  const rest = ms % 1000
  const pad = (n: number, w = 2) => String(n).padStart(w, '0')
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(rest, 3)}`
}

export interface Cue {
  start: number
  end: number
  text: string
}

export function toSrt(cues: Cue[]): string {
  return cues.map((cue, i) => `${i + 1}\n${srtTime(cue.start)} --> ${srtTime(cue.end)}\n${cue.text}\n`).join('\n')
}

/** What the screen says in each scene: the headline and the line under it, while they're shown. */
export function onScreenCues(scenes: Scene[]): Cue[] {
  return schedule(scenes).map((scene) => {
    const lines = [scene.title.join(' ')]
    if (scene.sub) lines.push(scene.sub)
    if (scene.id === 'close') lines.unshift('Mergelane')
    // Words arrive a beat after the cut and leave just before the next.
    return { start: scene.start + 0.3, end: scene.end - 0.4, text: lines.join('\n') }
  })
}

/** The narration, one line per scene, from just after the scene starts. */
export function narrationCues(scenes: Scene[]): Cue[] {
  return schedule(scenes).map((scene) => ({
    start: scene.start + 0.4,
    end: scene.end - 0.3,
    text: scene.narration
  }))
}
