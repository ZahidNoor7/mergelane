import React from 'react'
import { linearTiming, TransitionSeries } from '@remotion/transitions'
import { fade } from '@remotion/transitions/fade'
import { Html5Audio, staticFile } from 'remotion'
import { Stage } from './components/Stage'
import type { Format } from './lib/layout'
import { CUTS, schedule, type Cut } from './lib/timeline'
import { SceneView } from './scenes/Scenes'

export type PromoProps = {
  format: Format
  cut: Cut
  /** Leave the soundtrack out (e.g. for stills). */
  muted?: boolean
}

/** Frames two scenes overlap at a cut (0.4 s at 30 fps). */
export const OVERLAP = 12

/** The film: each scene of the cut in its own sequence, over one soundtrack made for that cut. */
export const Promo: React.FC<PromoProps> = ({ format, cut, muted }) => {
  const scenes = schedule(CUTS[cut])
  return (
    <Stage format={format}>
      {/* Each scene runs OVERLAP frames past its end while the next fades in over it. A transition
          shortens the series by its length, and every scene but the last is that much longer, so
          each scene still starts exactly where the timeline puts it (and the soundtrack's cues). */}
      <TransitionSeries>
        {scenes.flatMap((scene, i) => {
          const last = i === scenes.length - 1
          const items = [
            <TransitionSeries.Sequence
              key={scene.id}
              durationInFrames={scene.frames + (last ? 0 : OVERLAP)}
              name={scene.id}
            >
              <SceneView scene={scene} />
            </TransitionSeries.Sequence>
          ]
          if (!last)
            items.push(
              <TransitionSeries.Transition
                key={`${scene.id}-fade`}
                presentation={fade()}
                timing={linearTiming({ durationInFrames: OVERLAP })}
              />
            )
          return items
        })}
      </TransitionSeries>
      {!muted && <Html5Audio src={staticFile(`audio/soundtrack-${cut}.wav`)} />}
    </Stage>
  )
}
