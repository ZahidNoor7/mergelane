// Which capture shows when, and where the camera looks: pure functions of time, used by AppWindow.

import { clamp01, mix, sheetEase } from './motion'

/** The window the captures were taken at, in CSS pixels (capture/rig.ts). */
export const WINDOW_W = 1440
export const WINDOW_H = 900

export interface Shot {
  /** A capture's name in public/captures, without .png. */
  src: string
  /** Seconds into the scene when this shot has fully replaced the one before. */
  at: number
  /** Seconds the cross-fade takes. */
  fade?: number
}

export interface CameraKey {
  /** Seconds into the scene. */
  at: number
  /** The point of the window (CSS px) at the stage point `place`. */
  x: number
  y: number
  zoom: number
}

/** Interpolates camera keys with the app's sheet curve; holds before the first and after the last. */
export function cameraAt(keys: CameraKey[], seconds: number): { x: number; y: number; zoom: number } {
  if (keys.length === 0) return { x: WINDOW_W / 2, y: WINDOW_H / 2, zoom: 1 }
  if (seconds <= keys[0].at) return keys[0]
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1]
    const b = keys[i]
    if (seconds <= b.at) {
      const t = sheetEase((seconds - a.at) / Math.max(0.001, b.at - a.at))
      // Zoom moves in log space so a zoom-in and zoom-out feel even.
      const zoom = Math.exp(mix(Math.log(a.zoom), Math.log(b.zoom), t))
      return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), zoom }
    }
  }
  return keys[keys.length - 1]
}

/** Opacity of each shot at `seconds`: the later shot fades in over the earlier one. */
export function shotOpacities(shots: Shot[], seconds: number): number[] {
  return shots.map((shot, i) => {
    if (i === 0) return 1
    const fade = shot.fade ?? 0.5
    return clamp01((seconds - (shot.at - fade)) / fade)
  })
}

