// Motion rules for the promo, following the app's own (design-system MASTER.md › Motion) and Apple's
// spring guidance: critically damped springs for arrivals (no overshoot), a fast ease for exits,
// one orchestrated reveal per scene. Pure functions of the frame, so every render is identical.

/** Critically damped spring progress 0 → 1, `response` seconds to (nearly) settle. Matches a spring
 * with damping ratio 1: x(t) = 1 − (1 + ωt)·e^(−ωt), ω = 2π / response. */
export function settle(frame: number, fps: number, response = 0.5, delay = 0): number {
  const t = (frame - delay * fps) / fps
  if (t <= 0) return 0
  const omega = (2 * Math.PI) / response
  const value = 1 - (1 + omega * t) * Math.exp(-omega * t)
  return value > 0.9995 ? 1 : value
}

/** The app's sheet curve, cubic-bezier(0.2, 0.9, 0.25, 1), for eased fades and slides. */
export function sheetEase(x: number): number {
  return cubicBezier(0.2, 0.9, 0.25, 1)(clamp01(x))
}

export function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x
}

/** Linear progress of `frame` through [start, start + length] seconds, clamped. */
export function progress(frame: number, fps: number, start: number, length: number): number {
  if (length <= 0) return frame / fps >= start ? 1 : 0
  return clamp01((frame / fps - start) / length)
}

export function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

/** A CSS-style cubic Bézier easing, solved for x by Newton's method with a bisection fallback. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  const cx = 3 * x1
  const bx = 3 * (x2 - x1) - cx
  const ax = 1 - cx - bx
  const cy = 3 * y1
  const by = 3 * (y2 - y1) - cy
  const ay = 1 - cy - by
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t
  const slopeX = (t: number) => (3 * ax * t + 2 * bx) * t + cx
  return (x: number) => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    let t = x
    for (let i = 0; i < 8; i++) {
      const error = sampleX(t) - x
      const slope = slopeX(t)
      if (Math.abs(error) < 1e-6) return sampleY(t)
      if (Math.abs(slope) < 1e-6) break
      t -= error / slope
    }
    let lo = 0
    let hi = 1
    t = x
    for (let i = 0; i < 30; i++) {
      const value = sampleX(t)
      if (Math.abs(value - x) < 1e-6) break
      if (value < x) lo = t
      else hi = t
      t = (lo + hi) / 2
    }
    return sampleY(t)
  }
}

/** Fade in over `inLength` from `start`, and out over `outLength` ending at `end` (seconds). */
export function window01(
  frame: number,
  fps: number,
  start: number,
  end: number,
  inLength = 0.4,
  outLength = 0.3
): number {
  const fadeIn = sheetEase(progress(frame, fps, start, inLength))
  const fadeOut = 1 - progress(frame, fps, end - outLength, outLength)
  return Math.min(fadeIn, fadeOut)
}
