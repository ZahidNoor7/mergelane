import React from 'react'
import { Img, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { clamp01, sheetEase } from '../lib/motion'
import { cameraAt, shotOpacities, WINDOW_H, WINDOW_W, type CameraKey, type Shot } from '../lib/shots'

export { WINDOW_H, WINDOW_W, type CameraKey, type Shot }

/**
 * A captured Mergelane screen in a macOS window: rounded corners, a hairline edge, the window
 * buttons where the app puts them (trafficLightPosition 22, 22), and a soft floating shadow. The
 * camera keys say which point of the window sits at `place` on the stage, and how large.
 */
export const AppWindow: React.FC<{
  shots: Shot[]
  camera: CameraKey[]
  /** Stage point (px) the camera's focus point lands on. */
  place: { x: number; y: number }
  /** Stage px per window px at zoom 1. */
  baseScale: number
  /** Seconds into the sequence when the window has arrived (rises in before). */
  enterAt?: number
  /** Seconds when it starts to leave; omit to stay. */
  exitAt?: number
  /** Seconds this element's sequence started, so `at` values are scene-relative. */
  offset?: number
  windowButtons?: boolean
  dim?: number
}> = ({ shots, camera, place, baseScale, enterAt, exitAt, offset = 0, windowButtons = true, dim = 0 }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const seconds = frame / fps - offset
  const cam = cameraAt(camera, seconds)
  const scale = baseScale * cam.zoom
  const arrive = enterAt === undefined ? 1 : sheetEase(clamp01((seconds - (enterAt - 0.9)) / 0.9))
  const leave = exitAt === undefined ? 0 : clamp01((seconds - exitAt) / 0.32)
  const rise = (1 - arrive) * 120 + leave * -40
  const opacity = arrive * (1 - leave)
  const blur = (1 - arrive) * 18 + leave * 10
  const opacities = shotOpacities(shots, seconds)
  const radius = 14
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: WINDOW_W,
        height: WINDOW_H,
        transformOrigin: '0 0',
        transform: `translate(${place.x}px, ${place.y + rise}px) scale(${scale}) translate(${-cam.x}px, ${-cam.y}px)`,
        opacity,
        filter: blur > 0.2 ? `blur(${blur}px)` : undefined
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          borderRadius: radius,
          boxShadow:
            '0 1px 0 rgba(255,255,255,0.06) inset, 0 40px 120px rgba(0,0,0,0.55), 0 12px 36px rgba(0,0,0,0.4)',
          background: '#151D22'
        }}
      />
      <div style={{ position: 'absolute', inset: 0, borderRadius: radius, overflow: 'hidden' }}>
        {shots.map((shot, i) =>
          opacities[i] > 0 ? (
            <Img
              key={shot.src + i}
              src={staticFile(`captures/${shot.src}.png`)}
              style={{
                position: 'absolute',
                inset: 0,
                width: WINDOW_W,
                height: WINDOW_H,
                opacity: opacities[i]
              }}
            />
          ) : null
        )}
        {dim > 0 && <div style={{ position: 'absolute', inset: 0, background: `rgba(7,11,14,${dim})` }} />}
      </div>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          borderRadius: radius,
          boxShadow: '0 0 0 1px rgba(255,255,255,0.10)',
          pointerEvents: 'none'
        }}
      />
      {windowButtons &&
        ['#FF5F57', '#FEBC2E', '#28C840'].map((color, i) => (
          <div
            key={color}
            style={{
              position: 'absolute',
              left: 22 + i * 20,
              top: 22,
              width: 12,
              height: 12,
              borderRadius: 6,
              background: color,
              boxShadow: 'inset 0 0 0 0.5px rgba(0,0,0,0.25)'
            }}
          />
        ))}
    </div>
  )
}
