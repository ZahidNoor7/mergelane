// Camera moves described as regions of the app window (CSS px of the 1440 × 900 captures), so one
// description serves every delivery shape: each layout fits the region into its own viewing box.

import type { CameraKey } from './shots'
import type { Format, Layout } from './layout'

export interface Region {
  x: number
  y: number
  w: number
  h: number
}

/** The viewing box a region is fitted into, and how far the camera may zoom, per shape. */
export const VIEW: Record<Format, { w: number; h: number; maxZoom: number }> = {
  wide: { w: 1150, h: 860, maxZoom: 1.7 },
  tall: { w: 1000, h: 1100, maxZoom: 3 },
  square: { w: 960, h: 560, maxZoom: 2.6 }
}

export function fit(region: Region, layout: Layout): { x: number; y: number; zoom: number } {
  const view = VIEW[layout.format]
  const scale = layout.window.scale
  const zoom = Math.min(view.maxZoom, view.w / (region.w * scale), view.h / (region.h * scale))
  return { x: region.x + region.w / 2, y: region.y + region.h / 2, zoom }
}

export function regionCamera(keys: { at: number; region: Region }[], layout: Layout): CameraKey[] {
  return keys.map((key) => ({ at: key.at, ...fit(key.region, layout) }))
}

/** Regions of the captures, measured on the 1440 × 900 window. */
export const REGION = {
  full: { x: 0, y: 0, w: 1440, h: 900 },
  content: { x: 236, y: 0, w: 1204, h: 900 },
  confluence: { x: 240, y: 62, w: 1190, h: 150 },
  listTop: { x: 240, y: 60, w: 1190, h: 460 },
  detailConfluence: { x: 1045, y: 195, w: 385, h: 290 },
  detailPane: { x: 1040, y: 0, w: 400, h: 900 },
  chunks: { x: 1045, y: 505, w: 385, h: 385 },
  networkTiles: { x: 240, y: 62, w: 860, h: 240 },
  routing: { x: 240, y: 335, w: 860, h: 385 },
  limits: { x: 370, y: 165, w: 700, h: 560 },
  otherApps: { x: 240, y: 735, w: 860, h: 165 },
  speedDial: { x: 240, y: 60, w: 860, h: 440 },
  speedResults: { x: 240, y: 440, w: 860, h: 260 },
  settingsMain: { x: 236, y: 40, w: 1204, h: 640 },
  extensions: { x: 450, y: 60, w: 760, h: 420 },
  settingsDownloads: { x: 450, y: 60, w: 760, h: 560 },
  listRows: { x: 240, y: 270, w: 1030, h: 340 },
  waiting: { x: 240, y: 360, w: 1190, h: 300 }
} satisfies Record<string, Region>
