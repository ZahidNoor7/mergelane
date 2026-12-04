import { describe, expect, it } from 'vitest'
import { narrationCues, onScreenCues, srtTime, toSrt } from '../scripts/srt'
import { CUTS, SCENES } from '../src/lib/timeline'

describe('subtitles', () => {
  it('formats SubRip times', () => {
    expect(srtTime(0)).toBe('00:00:00,000')
    expect(srtTime(83.5)).toBe('00:01:23,500')
    expect(srtTime(3723.0456)).toBe('01:02:03,046')
    expect(srtTime(-1)).toBe('00:00:00,000')
  })

  it('numbers cues and writes them in SubRip form', () => {
    const text = toSrt([
      { start: 0, end: 1, text: 'One' },
      { start: 1, end: 2.5, text: 'Two\nlines' }
    ])
    expect(text).toBe('1\n00:00:00,000 --> 00:00:01,000\nOne\n\n2\n00:00:01,000 --> 00:00:02,500\nTwo\nlines\n')
  })

  it('captions what the screen says, inside each scene', () => {
    const cues = onScreenCues(CUTS.main)
    expect(cues).toHaveLength(SCENES.length)
    expect(cues[0].text).toBe('Every connection. One lane.')
    expect(cues.at(-1)?.text.startsWith('Mergelane\nFree and open source.')).toBe(true)
    cues.forEach((cue, i) => {
      expect(cue.end).toBeGreaterThan(cue.start)
      if (i > 0) expect(cue.start).toBeGreaterThan(cues[i - 1].end)
    })
  })

  it('times the narration to its scenes', () => {
    const cues = narrationCues(CUTS.main)
    expect(cues[2].text).toBe('Mergelane uses every connection, at the same time.')
    expect(cues[2].start).toBeCloseTo(16.4)
  })
})
