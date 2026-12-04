// Where text and the app window sit, for each delivery shape. Each shape gets its own composition
// rather than a crop of the 16:9 film: text above the window when tall, beside it when wide.

export type Format = 'wide' | 'tall' | 'square'

export interface Layout {
  format: Format
  width: number
  height: number
  /** The text column: its left edge, top, width, and headline size. */
  text: { x: number; y: number; width: number; size: number; subSize: number }
  /** Where a showcased window's focus point lands, and its scale at zoom 1. */
  window: { x: number; y: number; scale: number }
  /** Where the fine print sits. */
  fine: { x: number; y: number; width: number; size: number }
}

export const LAYOUTS: Record<Format, Layout> = {
  wide: {
    format: 'wide',
    width: 1920,
    height: 1080,
    text: { x: 128, y: 300, width: 640, size: 70, subSize: 26 },
    window: { x: 1330, y: 540, scale: 0.93 },
    fine: { x: 128, y: 1024, width: 900, size: 17 }
  },
  tall: {
    format: 'tall',
    width: 1080,
    height: 1920,
    text: { x: 84, y: 220, width: 912, size: 84, subSize: 32 },
    window: { x: 540, y: 1230, scale: 0.7 },
    fine: { x: 84, y: 1790, width: 912, size: 22 }
  },
  square: {
    format: 'square',
    width: 1080,
    height: 1080,
    text: { x: 72, y: 84, width: 936, size: 60, subSize: 24 },
    window: { x: 600, y: 700, scale: 0.62 },
    fine: { x: 72, y: 1020, width: 936, size: 16 }
  }
}
