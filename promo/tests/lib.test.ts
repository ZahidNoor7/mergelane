import { describe, expect, it } from 'vitest'
import { COLOR, leading, NETWORK_COLORS, tracking } from '../src/lib/brand'
import { fit, REGION, regionCamera, VIEW } from '../src/lib/camera'
import { CAPACITY, confluenceGeometry, markingOffset } from '../src/lib/confluence'
import { LAYOUTS } from '../src/lib/layout'
import { clamp01, cubicBezier, mix, progress, settle, sheetEase, window01 } from '../src/lib/motion'
import { cameraAt, shotOpacities, WINDOW_H, WINDOW_W } from '../src/lib/shots'
import {
  CUTS,
  cues,
  FPS,
  SCENES,
  schedule,
  sceneStart,
  SOCIAL_SCENES,
  TEASER_SCENES,
  totalFrames,
  totalSeconds
} from '../src/lib/timeline'

describe('timeline', () => {
  it('runs 98 s for the main cut, 30 s social and 15 s teaser', () => {
    expect(totalSeconds()).toBe(98)
    expect(totalSeconds(SOCIAL_SCENES)).toBe(30)
    expect(totalSeconds(TEASER_SCENES)).toBe(15)
    expect(totalFrames()).toBe(98 * FPS)
    expect(totalFrames(SOCIAL_SCENES, 60)).toBe(1800)
  })

  it('lays scenes end to end with no gap or overlap', () => {
    for (const scenes of Object.values(CUTS)) {
      const timed = schedule(scenes)
      expect(timed[0].from).toBe(0)
      for (let i = 1; i < timed.length; i++) {
        expect(timed[i].from).toBe(timed[i - 1].from + timed[i - 1].frames)
        expect(timed[i].start).toBeCloseTo(timed[i - 1].end)
      }
    }
  })

  it('gives every scene words and narration', () => {
    for (const scene of SCENES) {
      expect(scene.title.length).toBeGreaterThan(0)
      expect(scene.narration.length).toBeGreaterThan(0)
    }
  })

  it('finds a scene start, and refuses a scene the cut lacks', () => {
    expect(sceneStart('reveal')).toBe(16)
    expect(sceneStart('close', TEASER_SCENES)).toBe(6.5)
    expect(() => sceneStart('routing', SOCIAL_SCENES)).toThrow('No scene routing')
  })

  it('places sound cues in order, inside the film, only for scenes in the cut', () => {
    for (const scenes of Object.values(CUTS)) {
      const list = cues(scenes)
      const total = totalSeconds(scenes)
      list.forEach((cue, i) => {
        expect(cue.at).toBeGreaterThanOrEqual(0)
        expect(cue.at).toBeLessThan(total)
        if (i > 0) expect(cue.at).toBeGreaterThanOrEqual(list[i - 1].at)
      })
    }
    expect(cues(TEASER_SCENES).some((cue) => cue.kind === 'drop')).toBe(false)
    expect(cues().find((cue) => cue.kind === 'hit')?.at).toBe(16)
  })
})

describe('confluence geometry (ported from the app)', () => {
  it('draws lanes as thick as their speed and merges them at 60% of the width', () => {
    const g = confluenceGeometry([{ speed: 5e6 }, { speed: 10e6 }], 500)
    expect(g.mergeX).toBe(300)
    expect(g.xEnd).toBe(499)
    expect(g.height).toBe(104)
    const [a, b] = g.lanes
    expect(b.thickness).toBeCloseTo(a.thickness * 2)
    expect(a.thickness).toBeCloseTo((5e6 * 104 * 0.66) / CAPACITY)
    expect(a.ribbonPath).toMatch(/^M/)
    // Stacked in the road 2 px apart, centred on the drawing.
    expect(b.centre - a.centre).toBeCloseTo(a.thickness / 2 + 2 + b.thickness / 2)
  })

  it('stretches the scale above capacity and caps a lane at its row', () => {
    const g = confluenceGeometry([{ speed: 500e6 }], 400, { rowHeight: 40 })
    expect(g.lanes[0].thickness).toBe(34)
    const scaled = confluenceGeometry([{ speed: 10e6 }], 400, { scale: 20e6, minHeight: 50 })
    expect(scaled.height).toBe(50)
    expect(scaled.lanes[0].thickness).toBeCloseTo((10e6 * 50 * 0.66) / 20e6)
  })

  it('draws an idle lane as an approach only', () => {
    const g = confluenceGeometry([{ speed: 0 }, { speed: 5e6 }, { speed: -3 }], 300)
    expect(g.lanes[0].ribbonPath).toBeNull()
    expect(g.lanes[0].centre).toBe(g.height / 2)
    expect(g.lanes[2].thickness).toBe(0)
    expect(g.lanes[0].approachPath).toContain(`${g.mergeX},${g.height / 2}`)
  })

  it('drifts markings faster on a faster lane', () => {
    expect(markingOffset(0, 1)).toBe(-6)
    expect(markingOffset(10e6, 2)).toBeCloseTo(-(6 + 18) * 2)
  })
})

describe('motion', () => {
  it('settles a critically damped spring from 0 to 1 without overshoot', () => {
    expect(settle(0, 30, 0.5, 0.2)).toBe(0)
    let last = 0
    for (let f = 0; f < 60; f++) {
      const v = settle(f, 30, 0.5)
      expect(v).toBeGreaterThanOrEqual(last)
      expect(v).toBeLessThanOrEqual(1)
      last = v
    }
    expect(settle(90, 30, 0.5)).toBe(1)
  })

  it('eases along a cubic Bézier and clamps its ends', () => {
    const ease = cubicBezier(0.2, 0.9, 0.25, 1)
    expect(ease(-1)).toBe(0)
    expect(ease(2)).toBe(1)
    expect(ease(0.5)).toBeGreaterThan(0.5)
    const linear = cubicBezier(0, 0, 1, 1)
    expect(linear(0.3)).toBeCloseTo(0.3, 4)
    // A curve whose slope vanishes mid-way falls back to bisection.
    const flat = cubicBezier(0.5, 0, 0.5, 1)
    expect(flat(0.5)).toBeCloseTo(0.5, 3)
    expect(sheetEase(1.5)).toBe(1)
    // Newton's step stalls where the curve is flat in x near its start: bisection finishes the job.
    const steep = cubicBezier(0, 0, 0, 1)
    const y = steep(0.0001)
    expect(y).toBeGreaterThan(0)
    expect(y).toBeLessThan(0.05)
    expect(steep(0.9)).toBeGreaterThan(steep(0.5))
  })

  it('measures progress, clamps and mixes', () => {
    expect(progress(45, 30, 1, 1)).toBe(0.5)
    expect(progress(10, 30, 1, 0)).toBe(0)
    expect(progress(31, 30, 1, 0)).toBe(1)
    expect(clamp01(-2)).toBe(0)
    expect(clamp01(3)).toBe(1)
    expect(mix(10, 20, 0.25)).toBe(12.5)
  })

  it('fades a window in and out', () => {
    expect(window01(0, 30, 1, 3)).toBe(0)
    expect(window01(60, 30, 1, 3)).toBe(1)
    expect(window01(89, 30, 1, 3)).toBeLessThan(0.2)
  })
})

describe('camera and shots', () => {
  it('fits a region into each shape, within its zoom limit', () => {
    for (const layout of Object.values(LAYOUTS)) {
      const full = fit(REGION.full, layout)
      expect(full.x).toBe(WINDOW_W / 2)
      expect(full.y).toBe(WINDOW_H / 2)
      expect(REGION.full.w * layout.window.scale * full.zoom).toBeLessThanOrEqual(VIEW[layout.format].w + 0.001)
      expect(fit({ x: 0, y: 0, w: 10, h: 10 }, layout).zoom).toBe(VIEW[layout.format].maxZoom)
    }
    const keys = regionCamera([{ at: 1, region: REGION.chunks }], LAYOUTS.wide)
    expect(keys[0].at).toBe(1)
    expect(keys[0].x).toBe(REGION.chunks.x + REGION.chunks.w / 2)
  })

  it('holds, then interpolates the camera between keys', () => {
    expect(cameraAt([], 3)).toEqual({ x: WINDOW_W / 2, y: WINDOW_H / 2, zoom: 1 })
    const keys = [
      { at: 1, x: 0, y: 0, zoom: 1 },
      { at: 2, x: 100, y: 50, zoom: 4 }
    ]
    expect(cameraAt(keys, 0)).toEqual(keys[0])
    expect(cameraAt(keys, 5)).toEqual(keys[1])
    const middle = cameraAt(keys, 1.5)
    expect(middle.x).toBeGreaterThan(50)
    expect(middle.zoom).toBeGreaterThan(1)
    expect(middle.zoom).toBeLessThan(4)
  })

  it('cross-fades each shot in over the one before', () => {
    const shots = [{ src: 'a', at: 0 }, { src: 'b', at: 2, fade: 1 }, { src: 'c', at: 4 }]
    expect(shotOpacities(shots, 0)).toEqual([1, 0, 0])
    expect(shotOpacities(shots, 1.5)).toEqual([1, 0.5, 0])
    expect(shotOpacities(shots, 4)).toEqual([1, 1, 1])
  })
})

describe('brand and layout', () => {
  it('tightens tracking and leading as type grows', () => {
    expect(tracking(140)).toBe('-0.035em')
    expect(tracking(70)).toBe('-0.028em')
    expect(tracking(40)).toBe('-0.018em')
    expect(tracking(16)).toBe('-0.005em')
    expect(leading(140)).toBeLessThan(leading(70))
    expect(leading(40)).toBeLessThan(leading(16))
  })

  it('uses the app’s network colours, and sizes each shape', () => {
    expect(NETWORK_COLORS).toEqual([COLOR.wifi, COLOR.usb, COLOR.ethernet])
    expect([LAYOUTS.wide.width, LAYOUTS.wide.height]).toEqual([1920, 1080])
    expect([LAYOUTS.tall.width, LAYOUTS.tall.height]).toEqual([1080, 1920])
    expect([LAYOUTS.square.width, LAYOUTS.square.height]).toEqual([1080, 1080])
  })
})
