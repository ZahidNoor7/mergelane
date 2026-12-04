import React from 'react'
import { useCurrentFrame, useVideoConfig } from 'remotion'
import { COLOR } from '../lib/brand'
import { confluenceGeometry, markingOffset } from '../lib/confluence'

export interface LaneSpec {
  color: string
  /** Bytes a second at this frame. */
  speed: number
  /** Drawn dashed in the danger colour, as the app draws a dropped network. */
  down?: boolean
}

/**
 * The Confluence, drawn frame by frame with the app's geometry: lanes as thick as their speed
 * merging into one road. `reveal` (0–1) draws the lanes in from the left, `road` (0–1) how far the
 * merged road extends. Markings drift only on lanes that carry bytes, as in the app.
 */
export const Lanes: React.FC<{
  lanes: LaneSpec[]
  width: number
  rowHeight?: number
  reveal?: number
  scale?: number
  minHeight?: number
  style?: React.CSSProperties
}> = ({ lanes, width, rowHeight = 40, reveal = 1, scale, minHeight, style }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const geometry = confluenceGeometry(
    lanes.map((lane) => ({ speed: lane.down ? 0 : lane.speed })),
    width,
    { rowHeight, scale, minHeight }
  )
  const clipId = React.useId().replace(/:/g, '')
  const seconds = frame / fps
  return (
    <svg
      width={geometry.width}
      height={geometry.height}
      viewBox={`0 0 ${geometry.width} ${geometry.height}`}
      style={{ overflow: 'visible', display: 'block', ...style }}
    >
      <defs>
        <clipPath id={clipId}>
          <rect x={-40} y={-40} width={(geometry.width + 80) * reveal} height={geometry.height + 80} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        {geometry.lanes.map((shape, i) => {
          const lane = lanes[i]
          const color = lane.down ? COLOR.danger : lane.color
          if (!shape.ribbonPath) {
            return (
              <g key={i}>
                <path
                  d={shape.approachPath}
                  fill="none"
                  stroke={color}
                  strokeWidth={Math.max(1.5, rowHeight * 0.04)}
                  strokeDasharray={`${rowHeight * 0.05} ${rowHeight * 0.125}`}
                  strokeLinecap="round"
                  opacity={lane.down ? 0.9 : 0.75}
                />
                <circle cx={geometry.x0} cy={shape.start} r={Math.max(3, rowHeight * 0.075)} fill={color} />
              </g>
            )
          }
          const markWidth = Math.max(1, shape.thickness * 0.14)
          const dash = rowHeight * 0.1
          return (
            <g key={i}>
              <path d={shape.ribbonPath} fill={color} />
              <circle cx={geometry.x0} cy={shape.start} r={shape.thickness / 2} fill={color} />
              {shape.thickness >= 5 && (
                <path
                  d={shape.centrePath}
                  fill="none"
                  stroke={COLOR.laneMark}
                  strokeWidth={markWidth}
                  strokeDasharray={`${dash} ${dash * 2}`}
                  strokeDashoffset={markingOffset(lane.speed, seconds) * (rowHeight / 40) * 3}
                  strokeLinecap="round"
                  opacity={0.85}
                />
              )}
            </g>
          )
        })}
      </g>
    </svg>
  )
}
