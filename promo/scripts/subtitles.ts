// Writes subtitles/*.srt from the timeline. Run: node scripts/subtitles.ts

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CUTS, type Cut } from '../src/lib/timeline.ts'
import { narrationCues, onScreenCues, toSrt } from './srt.ts'

const out = join(dirname(fileURLToPath(import.meta.url)), '../subtitles')
mkdirSync(out, { recursive: true })
for (const cut of Object.keys(CUTS) as Cut[]) {
  writeFileSync(join(out, `on-screen-${cut}.en.srt`), toSrt(onScreenCues(CUTS[cut])))
  console.log(`on-screen-${cut}.en.srt`)
}
writeFileSync(join(out, 'narration-main.en.srt'), toSrt(narrationCues(CUTS.main)))
console.log('narration-main.en.srt')
