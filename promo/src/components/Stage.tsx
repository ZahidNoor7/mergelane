import { loadFont } from '@remotion/fonts'
import React from 'react'
import { AbsoluteFill, continueRender, delayRender, staticFile } from 'remotion'
import { COLOR } from '../lib/brand'
import { LAYOUTS, type Format, type Layout } from '../lib/layout'

// The app's own bundled fonts (OFL), loaded from public/fonts before the first frame renders.
const waitForFonts = delayRender('Loading Archivo and Fragment Mono')
Promise.all([
  loadFont({ family: 'Archivo', url: staticFile('fonts/Archivo-Variable.woff2'), weight: '100 900', stretch: '62% 125%' }),
  loadFont({ family: 'Fragment Mono', url: staticFile('fonts/FragmentMono-Regular.woff2'), weight: '400' })
])
  .then(() => continueRender(waitForFonts))
  .catch((error) => {
    console.error('Font loading failed', error)
    continueRender(waitForFonts)
  })

const LayoutContext = React.createContext<Layout>(LAYOUTS.wide)

export function useLayout(): Layout {
  return React.useContext(LayoutContext)
}

/** The desk: Porcelain dark's ground, with one soft pool of light so floating windows read as lifted. */
export const Stage: React.FC<{ format: Format; children: React.ReactNode }> = ({ format, children }) => {
  const layout = LAYOUTS[format]
  return (
    <LayoutContext.Provider value={layout}>
      <AbsoluteFill style={{ background: COLOR.desk, overflow: 'hidden' }}>
        <AbsoluteFill
          style={{
            background:
              format === 'tall'
                ? 'radial-gradient(70% 45% at 50% 62%, rgba(134,168,255,0.07), rgba(7,11,14,0) 70%)'
                : 'radial-gradient(55% 60% at 64% 52%, rgba(134,168,255,0.07), rgba(7,11,14,0) 70%)'
          }}
        />
        {children}
      </AbsoluteFill>
    </LayoutContext.Provider>
  )
}
