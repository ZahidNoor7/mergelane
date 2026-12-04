import React from 'react'
import { useCurrentFrame, useVideoConfig } from 'remotion'
import { COLOR, FONT, leading, tracking } from '../lib/brand'
import { clamp01, settle } from '../lib/motion'

/**
 * Kinetic headline: each line rises out of its own mask, one after another, on a critically
 * damped spring (no overshoot); the line under it fades up after. On exit everything fades and
 * lifts a little, faster than it arrived.
 */
export const Title: React.FC<{
  lines: string[]
  sub?: string
  size: number
  subSize?: number
  /** Seconds (in the sequence) when the first line starts to rise. */
  at?: number
  /** Seconds when it starts to leave; omit to stay. */
  exitAt?: number
  align?: 'left' | 'center'
  maxWidth?: number
  color?: string
  weight?: number
  style?: React.CSSProperties
}> = ({
  lines,
  sub,
  size,
  subSize,
  at = 0.15,
  exitAt,
  align = 'left',
  maxWidth,
  color = COLOR.ink,
  weight = 680,
  style
}) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const seconds = frame / fps
  const leave = exitAt === undefined ? 0 : clamp01((seconds - exitAt) / 0.4)
  const lineHeight = leading(size)
  const subPx = subSize ?? Math.round(size * 0.34)
  const subIn = settle(frame, fps, 0.7, at + 0.22 + lines.length * 0.09)
  return (
    <div
      style={{
        textAlign: align,
        maxWidth,
        opacity: 1 - leave,
        transform: `translateY(${-leave * 18}px)`,
        ...style
      }}
    >
      {lines.map((line, i) => {
        const p = settle(frame, fps, 0.62, at + i * 0.09)
        return (
          <div key={i} style={{ overflow: 'hidden', paddingBottom: size * 0.08, marginBottom: -size * 0.08 }}>
            <div
              style={{
                fontFamily: FONT.sans,
                fontSize: size,
                fontWeight: weight,
                letterSpacing: tracking(size),
                lineHeight,
                color,
                transform: `translateY(${(1 - p) * 105}%)`,
                opacity: Math.min(1, p * 1.6),
                whiteSpace: 'pre-wrap'
              }}
            >
              {line}
            </div>
          </div>
        )
      })}
      {sub && (
        <div
          style={{
            marginTop: size * 0.36,
            fontFamily: FONT.sans,
            fontSize: subPx,
            fontWeight: 480,
            letterSpacing: tracking(subPx),
            lineHeight: 1.36,
            color: COLOR.ink2,
            opacity: subIn,
            transform: `translateY(${(1 - subIn) * 14}px)`,
            textWrap: 'pretty'
          }}
        >
          {sub}
        </div>
      )}
    </div>
  )
}

/** Small print: honest limits shown with a claim. */
export const FinePrint: React.FC<{ text: string; at?: number; exitAt?: number; size?: number; style?: React.CSSProperties }> = ({
  text,
  at = 1,
  exitAt,
  size = 17,
  style
}) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const p = settle(frame, fps, 0.8, at)
  const leave = exitAt === undefined ? 0 : clamp01((frame / fps - exitAt) / 0.3)
  return (
    <div
      style={{
        fontFamily: FONT.sans,
        fontSize: size,
        fontWeight: 460,
        lineHeight: 1.4,
        color: COLOR.ink3,
        opacity: p * (1 - leave),
        ...style
      }}
    >
      {text}
    </div>
  )
}
