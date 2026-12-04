// The Confluence's geometry, ported from the app (app/src/renderer/src/components/Confluence.tsx)
// as a pure function, so the video can draw the same lanes frame by frame: each network a lane as
// thick as its speed, merging at 60% of the width into one road.

export interface LaneInput {
  /** Bytes a second; 0 draws a dashed approach. */
  speed: number
}

export interface LaneShape {
  thickness: number
  /** The lane's start, vertically. */
  start: number
  /** Its centre in the road. */
  centre: number
  /** The centre line, for the drifting markings. */
  centrePath: string
  /** The dashed approach drawn for a lane that carries nothing. */
  approachPath: string
  /** The filled ribbon; null when it carries nothing. */
  ribbonPath: string | null
}

export interface Geometry {
  width: number
  height: number
  x0: number
  mergeX: number
  xEnd: number
  lanes: LaneShape[]
}

/** The design's scale: at this merged speed the road is two thirds of the drawing's height. */
export const CAPACITY = 36_000_000

export function confluenceGeometry(
  lanes: LaneInput[],
  width: number,
  options: { rowHeight?: number; minHeight?: number; scale?: number } = {}
): Geometry {
  const rowHeight = options.rowHeight ?? 40
  const height = Math.max(lanes.length * rowHeight, options.minHeight ?? 104)
  const pad = (height - lanes.length * rowHeight) / 2
  const sum = lanes.reduce((acc, lane) => acc + Math.max(0, lane.speed), 0)
  const perByte = (height * 0.66) / Math.max(options.scale ?? CAPACITY, sum)
  const maxLane = rowHeight - 6
  const thickness = lanes.map((lane) => Math.min(Math.max(0, lane.speed) * perByte, maxLane))
  const x0 = maxLane / 2 + 2
  const mergeX = Math.round(width * 0.6)
  const xEnd = width - 1
  const xMid = (x0 + mergeX) / 2
  const gap = 2
  const drawn = thickness.map((t) => (t > 0.8 ? t : 0))
  const live = drawn.filter(Boolean).length
  const bandHeight = drawn.reduce((acc, t) => acc + t, 0) + gap * Math.max(0, live - 1)
  const centres = drawn.map((t, i) => {
    if (!t) return height / 2
    const offset = drawn
      .slice(0, i)
      .filter(Boolean)
      .reduce((acc, previous) => acc + previous + gap, 0)
    return height / 2 - bandHeight / 2 + offset + t / 2
  })
  return {
    width,
    height,
    x0,
    mergeX,
    xEnd,
    lanes: lanes.map((_, i) => {
      const t = drawn[i]
      const start = pad + (i + 0.5) * rowHeight
      const centre = centres[i]
      const half = t / 2
      return {
        thickness: t,
        start,
        centre,
        centrePath: `M${x0},${start} C${xMid},${start} ${xMid},${centre} ${mergeX},${centre} L${xEnd},${centre}`,
        approachPath: `M${x0},${start} C${xMid},${start} ${xMid},${height / 2} ${mergeX},${height / 2}`,
        ribbonPath: t
          ? `M${x0},${start - half} C${xMid},${start - half} ${xMid},${centre - half} ${mergeX},${centre - half} L${xEnd},${centre - half} L${xEnd},${centre + half} L${mergeX},${centre + half} C${xMid},${centre + half} ${xMid},${start + half} ${x0},${start + half} Z`
          : null
      }
    })
  }
}

/** How far the lane markings have drifted after `seconds`: a little faster on a faster lane, as in
 * the app (6 px/s plus 1.8 px/s per MB/s). */
export function markingOffset(speed: number, seconds: number): number {
  return -(6 + (speed / 1e6) * 1.8) * seconds
}
