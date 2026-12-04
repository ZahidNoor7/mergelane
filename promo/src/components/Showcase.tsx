import React from 'react'
import { AbsoluteFill, useVideoConfig } from 'remotion'
import { COLOR } from '../lib/brand'
import { regionCamera, type Region } from '../lib/camera'
import type { Scene } from '../lib/timeline'
import { AppWindow, type Shot } from './AppWindow'
import { useLayout } from './Stage'
import { FinePrint, Title } from './Title'

/** A scrim behind the words, so a zoomed window passing under them never fights the text. */
const Scrim: React.FC = () => {
  const layout = useLayout()
  const background =
    layout.format === 'wide'
      ? `linear-gradient(90deg, ${COLOR.desk} 0%, ${COLOR.desk} 35%, rgba(7,11,14,0.84) 42%, rgba(7,11,14,0) 52%)`
      : `linear-gradient(180deg, ${COLOR.desk} 0%, ${COLOR.desk} ${layout.format === 'tall' ? 30 : 34}%, rgba(7,11,14,0.8) ${layout.format === 'tall' ? 36 : 42}%, rgba(7,11,14,0) ${layout.format === 'tall' ? 44 : 52}%)`
  return <AbsoluteFill style={{ background, pointerEvents: 'none' }} />
}

/**
 * One feature: its words on one side, the real app window on the other, the camera moving between
 * regions of the window while the shots change (a network dropping, a switch turning on).
 */
export const Showcase: React.FC<{
  scene: Scene
  shots: Shot[]
  camera: { at: number; region: Region }[]
  /** Seconds the window takes to arrive. */
  enterAt?: number
  children?: React.ReactNode
}> = ({ scene, shots, camera, enterAt = 0.55, children }) => {
  const layout = useLayout()
  const { fps } = useVideoConfig()
  void fps
  const end = scene.duration
  return (
    <AbsoluteFill>
      <AppWindow
        shots={shots}
        camera={regionCamera(camera, layout)}
        place={{ x: layout.window.x, y: layout.window.y }}
        baseScale={layout.window.scale}
        enterAt={enterAt}
        exitAt={end - 0.05}
      />
      <Scrim />
      {children}
      <div
        style={{
          position: 'absolute',
          left: layout.text.x,
          top: layout.text.y,
          width: layout.format === 'wide' ? layout.text.width - 40 : layout.text.width
        }}
      >
        <Title
          lines={scene.title}
          sub={scene.sub}
          size={layout.text.size}
          subSize={layout.text.subSize}
          at={0.25}
          exitAt={end - 0.45}
        />
      </div>
      {scene.fine && (
        <div
          style={{
            position: 'absolute',
            left: layout.fine.x,
            top: layout.fine.y,
            width: layout.fine.width
          }}
        >
          <FinePrint text={scene.fine} at={1.2} exitAt={end - 0.4} size={layout.fine.size} />
        </div>
      )}
    </AbsoluteFill>
  )
}
