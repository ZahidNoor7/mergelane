import React from 'react'
import { Composition } from 'remotion'
import { LAYOUTS } from './lib/layout'
import { CUTS, FPS, totalFrames } from './lib/timeline'
import { Promo, type PromoProps } from './Promo'

// Compositions are laid out at 1080p sizes; the 16:9 master renders with --scale=2 for 4K
// (3840 × 2160), so every size shares one set of measurements.
const variants: { id: string; props: PromoProps }[] = [
  { id: 'Promo-16x9', props: { format: 'wide', cut: 'main' } },
  { id: 'Promo-9x16', props: { format: 'tall', cut: 'social' } },
  { id: 'Promo-1x1', props: { format: 'square', cut: 'social' } },
  { id: 'Teaser-16x9', props: { format: 'wide', cut: 'teaser' } }
]

export const RemotionRoot: React.FC = () => (
  <>
    {variants.map(({ id, props }) => (
      <Composition
        key={id}
        id={id}
        component={Promo}
        durationInFrames={totalFrames(CUTS[props.cut], FPS)}
        fps={FPS}
        width={LAYOUTS[props.format].width}
        height={LAYOUTS[props.format].height}
        defaultProps={props}
      />
    ))}
  </>
)
