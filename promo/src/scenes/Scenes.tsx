import React from 'react'
import { AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { AppWindow, WINDOW_H, WINDOW_W } from '../components/AppWindow'
import { Lanes } from '../components/Lanes'
import { Showcase } from '../components/Showcase'
import { useLayout } from '../components/Stage'
import { FinePrint, Title } from '../components/Title'
import { COLOR, FONT, NETWORK_COLORS, tracking } from '../lib/brand'
import { REGION, regionCamera } from '../lib/camera'
import { clamp01, mix, progress, settle, sheetEase } from '../lib/motion'
import { REPO_URL, type Scene, type SceneId } from '../lib/timeline'

const MB = 1_000_000
/** The demo's network speeds, as the captures show them (bytes a second). */
const SPEEDS = [17.7 * MB, 6.9 * MB, 30.2 * MB]

const useSeconds = (): number => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  return frame / fps
}

/** Opening: three lanes draw in, thicken and merge into one road; then the mark. */
const Open: React.FC<{ scene: Scene }> = ({ scene }) => {
  const layout = useLayout()
  const seconds = useSeconds()
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const wide = layout.format === 'wide'
  const lanesWidth = wide ? 1500 : layout.format === 'tall' ? 960 : 940
  const rowHeight = wide ? 120 : 96
  const reveal = sheetEase(progress(frame, fps, 0.2, 2.2))
  const grow = settle(frame, fps, 1.4, 0.9)
  // Lanes fade back as the mark arrives.
  const lanesOut = sheetEase(progress(frame, fps, 4.0, 0.9))
  const markIn = settle(frame, fps, 0.8, 4.3)
  const markOut = progress(frame, fps, scene.duration - 0.5, 0.45)
  const lanes = NETWORK_COLORS.map((color, i) => ({ color, speed: SPEEDS[i] * (0.04 + 0.96 * grow) }))
  const height = Math.max(3 * rowHeight, 104)
  const titleSize = wide ? 104 : layout.format === 'tall' ? 92 : 72
  return (
    <AbsoluteFill>
      <div
        style={{
          position: 'absolute',
          left: (layout.width - lanesWidth) / 2,
          top: layout.height / 2 - height / 2 + (wide ? 90 : 120),
          opacity: 1 - lanesOut,
          transform: `translateX(${lanesOut * 60}px) scale(${1 - lanesOut * 0.06})`,
          filter: lanesOut > 0.01 ? `blur(${lanesOut * 8}px)` : undefined
        }}
      >
        <Lanes lanes={lanes} width={lanesWidth} rowHeight={rowHeight} reveal={reveal} scale={36 * MB * 1.35} />
      </div>
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: wide ? 220 : layout.format === 'tall' ? 480 : 150,
          display: 'flex',
          justifyContent: 'center',
          opacity: 1 - lanesOut
        }}
      >
        <Title lines={scene.title} size={titleSize} align="center" at={1.3} />
      </div>
      <AbsoluteFill
        style={{
          alignItems: 'center',
          justifyContent: 'center',
          opacity: markIn * (1 - markOut)
        }}
      >
        <Img
          src={staticFile('brand/mark.svg')}
          style={{
            width: wide ? 300 : 260,
            transform: `scale(${mix(0.86, 1, markIn)})`,
            filter: `drop-shadow(0 18px 60px rgba(26,140,255,${0.35 * markIn}))`
          }}
        />
      </AbsoluteFill>
      {void seconds}
    </AbsoluteFill>
  )
}

/** The product: icon and name, then the window, where one lane becomes three. */
const Reveal: React.FC<{ scene: Scene }> = ({ scene }) => {
  const layout = useLayout()
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const wide = layout.format === 'wide'
  const iconIn = settle(frame, fps, 0.7, 0.1)
  const brandOut = sheetEase(progress(frame, fps, 3.3, 0.6))
  const fullScale = wide ? 0.96 : layout.format === 'tall' ? 0.72 : 0.68
  const windowY = wide ? 556 : layout.format === 'tall' ? 1180 : 640
  return (
    <AbsoluteFill>
      <AbsoluteFill
        style={{
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'column',
          opacity: 1 - brandOut,
          transform: `translateY(${-brandOut * 40}px)`
        }}
      >
        <Img
          src={staticFile('brand/icon-default-1024.png')}
          style={{
            width: wide ? 260 : 240,
            marginBottom: 8,
            opacity: iconIn,
            transform: `scale(${mix(0.9, 1, iconIn)})`
          }}
        />
        <Title
          lines={scene.title}
          sub={scene.sub}
          size={wide ? 132 : 112}
          subSize={wide ? 34 : 34}
          align="center"
          at={0.35}
          weight={700}
          maxWidth={wide ? 1100 : 900}
        />
      </AbsoluteFill>
      <AppWindow
        shots={[
          { src: 'one-lane-dark', at: 0 },
          { src: 'downloads-dark', at: 5.6, fade: 0.7 }
        ]}
        camera={[
          { at: 3.6, x: WINDOW_W / 2, y: WINDOW_H / 2, zoom: 1 },
          { at: 7.2, x: WINDOW_W / 2, y: WINDOW_H / 2, zoom: 1 },
          { at: 10.8, x: 835, y: 150, zoom: wide ? 1.42 : layout.format === 'tall' ? 1.25 : 1.3 }
        ]}
        place={{ x: layout.width / 2, y: windowY }}
        baseScale={fullScale}
        enterAt={4.2}
        exitAt={scene.duration - 0.05}
      />
      {scene.fine && (
        <AbsoluteFill
          style={{
            background: `linear-gradient(0deg, ${COLOR.desk} 0%, rgba(7,11,14,0.9) ${(layout.height - layout.fine.y + 10) / layout.height * 100}%, rgba(7,11,14,0) ${(layout.height - layout.fine.y + 90) / layout.height * 100}%)`,
            pointerEvents: 'none'
          }}
        />
      )}
      {scene.fine && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: layout.fine.y, textAlign: 'center' }}>
          <FinePrint text={scene.fine} at={6} exitAt={scene.duration - 0.4} size={layout.fine.size} />
        </div>
      )}
    </AbsoluteFill>
  )
}

const THEME_SHOTS = [
  'theme-porcelain-light',
  'theme-graphite-dark',
  'theme-sandstone-light',
  'theme-dusk-dark',
  'theme-sage-light',
  'theme-contrast-light'
]

/** Themes: six real windows, one per theme, drifting slowly past. */
const Experience: React.FC<{ scene: Scene }> = ({ scene }) => {
  const layout = useLayout()
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const seconds = frame / fps
  const wide = layout.format === 'wide'
  const cardW = wide ? 520 : layout.format === 'tall' ? 440 : 400
  const cardH = (cardW * WINDOW_H) / WINDOW_W
  const cols = wide ? 3 : 2
  const gap = wide ? 36 : 28
  const rows = Math.ceil(THEME_SHOTS.length / cols)
  const gridW = cols * cardW + (cols - 1) * gap
  const gridH = rows * cardH + (rows - 1) * gap
  const top = wide ? 336 : layout.format === 'tall' ? 640 : 330
  const drift = -seconds * 12
  const leave = clamp01((seconds - (scene.duration - 0.4)) / 0.35)
  return (
    <AbsoluteFill style={{ opacity: 1 - leave }}>
      <div style={{ position: 'absolute', left: layout.text.x, top: wide ? 120 : layout.text.y, width: layout.format === 'wide' ? 1400 : layout.text.width }}>
        <Title lines={scene.title} sub={scene.sub} size={layout.text.size} subSize={layout.text.subSize} at={0.2} />
      </div>
      <div
        style={{
          position: 'absolute',
          left: (layout.width - gridW) / 2 + (wide ? drift : 0),
          top: top + (wide ? 0 : drift),
          width: gridW,
          height: gridH
        }}
      >
        {THEME_SHOTS.map((src, i) => {
          const col = i % cols
          const row = Math.floor(i / cols)
          const p = settle(frame, fps, 0.75, 0.5 + i * 0.12)
          return (
            <div
              key={src}
              style={{
                position: 'absolute',
                left: col * (cardW + gap),
                top: row * (cardH + gap),
                width: cardW,
                height: cardH,
                borderRadius: 12,
                overflow: 'hidden',
                boxShadow: '0 0 0 1px rgba(255,255,255,0.10), 0 24px 70px rgba(0,0,0,0.5)',
                opacity: p,
                transform: `translateY(${(1 - p) * 60}px) scale(${mix(0.96, 1, p)})`
              }}
            >
              <Img src={staticFile(`captures/${src}.png`)} style={{ width: cardW, height: cardH }} />
            </div>
          )
        })}
      </div>
    </AbsoluteFill>
  )
}

/** Close: the icon, the name, what it costs (nothing) and where to get it. */
const Close: React.FC<{ scene: Scene }> = ({ scene }) => {
  const layout = useLayout()
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const wide = layout.format === 'wide'
  const icon = settle(frame, fps, 0.8, 0.2)
  const name = settle(frame, fps, 0.7, 0.55)
  const url = settle(frame, fps, 0.8, 2.6)
  const fade = progress(frame, fps, scene.duration - 1.2, 1.1)
  const lanesIn = sheetEase(progress(frame, fps, 0.1, 1.6))
  return (
    <AbsoluteFill style={{ opacity: 1 - fade }}>
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: wide ? 70 : 140,
          display: 'flex',
          justifyContent: 'center',
          opacity: 0.22
        }}
      >
        <Lanes
          lanes={NETWORK_COLORS.map((color, i) => ({ color, speed: SPEEDS[i] }))}
          width={wide ? 1200 : 900}
          rowHeight={wide ? 34 : 30}
          reveal={lanesIn}
        />
      </div>
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', flexDirection: 'column', paddingBottom: wide ? 40 : 120 }}>
        <Img
          src={staticFile('brand/icon-default-1024.png')}
          style={{ width: wide ? 210 : 230, opacity: icon, transform: `scale(${mix(0.88, 1, icon)})` }}
        />
        <div
          style={{
            fontFamily: FONT.sans,
            fontWeight: 700,
            fontSize: wide ? 112 : 104,
            letterSpacing: tracking(112),
            color: COLOR.ink,
            lineHeight: 1,
            marginTop: 6,
            opacity: name,
            transform: `translateY(${(1 - name) * 24}px)`
          }}
        >
          Mergelane
        </div>
        <div style={{ marginTop: 34 }}>
          <Title lines={scene.title} sub={scene.sub} size={wide ? 52 : 50} subSize={wide ? 28 : 30} align="center" at={1.1} weight={620} />
        </div>
        <div
          style={{
            marginTop: 40,
            fontFamily: FONT.mono,
            fontSize: wide ? 30 : 30,
            color: COLOR.accent,
            opacity: url,
            transform: `translateY(${(1 - url) * 12}px)`
          }}
        >
          {REPO_URL}
        </div>
        {scene.fine && (
          <div style={{ marginTop: 22, textAlign: 'center' }}>
            <FinePrint text={scene.fine} at={3} size={wide ? 20 : 22} />
          </div>
        )}
      </AbsoluteFill>
    </AbsoluteFill>
  )
}

/** Every scene of the film, by id. */
export const SceneView: React.FC<{ scene: Scene }> = ({ scene }) => {
  const components: Record<SceneId, () => React.ReactNode> = {
    open: () => <Open scene={scene} />,
    problem: () => (
      <Showcase
        scene={scene}
        shots={[{ src: 'one-lane-dark', at: 0 }]}
        camera={[
          { at: 0, region: REGION.content },
          { at: 2.4, region: REGION.content },
          { at: 4.6, region: REGION.confluence }
        ]}
      />
    ),
    reveal: () => <Reveal scene={scene} />,
    chunks: () => (
      <Showcase
        scene={scene}
        shots={[{ src: 'detail-chunks-dark', at: 0 }]}
        camera={[
          { at: 0, region: REGION.detailPane },
          { at: 1.6, region: REGION.detailPane },
          { at: 4.2, region: REGION.chunks }
        ]}
      />
    ),
    failover: () => (
      <Showcase
        scene={scene}
        shots={[
          { src: 'detail-dark', at: 0 },
          { src: 'detail-dropped-dark', at: 2.6, fade: 0.35 },
          { src: 'detail-dark', at: 5.4, fade: 0.5 }
        ]}
        camera={[
          { at: 0, region: REGION.detailPane },
          { at: 1.2, region: REGION.detailConfluence }
        ]}
      />
    ),
    routing: () => (
      <Showcase
        scene={scene}
        shots={[
          { src: 'routing-dark', at: 0 },
          { src: 'limits-dark', at: 3.8, fade: 0.4 }
        ]}
        camera={[
          { at: 0, region: REGION.routing },
          { at: 3.0, region: REGION.routing },
          { at: 3.9, region: REGION.limits }
        ]}
      />
    ),
    everything: () => (
      <Showcase
        scene={scene}
        shots={[
          { src: 'downloads-dark', at: 0 },
          { src: 'settings-downloads-dark', at: 4.6, fade: 0.4 }
        ]}
        camera={[
          { at: 0, region: REGION.listRows },
          { at: 3.6, region: REGION.listRows },
          { at: 4.6, region: REGION.settingsDownloads }
        ]}
      />
    ),
    extension: () => (
      <Showcase
        scene={scene}
        shots={[{ src: 'settings-browser-extensions-dark', at: 0 }]}
        camera={[
          { at: 0, region: REGION.settingsMain },
          { at: 1.4, region: REGION.extensions }
        ]}
      />
    ),
    systemMerge: () => (
      <Showcase
        scene={scene}
        shots={[
          { src: 'system-merge-off-dark', at: 0 },
          { src: 'system-merge-on-dark', at: 3.3, fade: 0.25 }
        ]}
        camera={[
          { at: 0, region: REGION.content },
          { at: 1.5, region: REGION.otherApps }
        ]}
      />
    ),
    speedTest: () => (
      <Showcase
        scene={scene}
        shots={[
          { src: 'speedtest-live-dark', at: 0 },
          { src: 'speedtest-results-dark', at: 4.4, fade: 0.45 }
        ]}
        camera={[
          { at: 0, region: REGION.speedDial },
          { at: 3.8, region: REGION.speedDial },
          { at: 4.8, region: REGION.speedResults }
        ]}
      />
    ),
    experience: () => <Experience scene={scene} />,
    close: () => <Close scene={scene} />
  }
  return <>{components[scene.id]()}</>
}

export { regionCamera }
