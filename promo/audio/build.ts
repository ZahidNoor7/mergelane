// Builds the soundtrack for every cut: synthesises the score (score.ts), then brings it to −14 LUFS
// integrated with a −1 dBTP ceiling (two-pass FFmpeg loudnorm, linear), the usual target for online
// video. Writes public/audio/soundtrack-<cut>.wav. Run: node audio/build.ts

import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CUTS, type Cut } from '../src/lib/timeline.ts'
import { encodeWav } from './dsp.ts'
import { score } from './score.ts'

const here = dirname(fileURLToPath(import.meta.url))
const outDir = join(here, '../public/audio')
mkdirSync(outDir, { recursive: true })

export function loudnorm(input: string, output: string): void {
  const target = 'I=-14:TP=-1:LRA=11'
  // Pass 1 measures; FFmpeg prints the measurement as JSON on stderr.
  const measure = spawnSync(
    'ffmpeg',
    ['-hide_banner', '-nostats', '-i', input, '-af', `loudnorm=${target}:print_format=json`, '-f', 'null', '-'],
    { encoding: 'utf8' }
  )
  if (measure.status !== 0) throw new Error(`loudnorm measurement failed: ${measure.stderr}`)
  const text = measure.stderr
  const json = JSON.parse(text.slice(text.lastIndexOf('{'), text.lastIndexOf('}') + 1))
  // Pass 2 applies it as one linear gain, so the mix keeps its dynamics.
  const filter = `loudnorm=${target}:measured_I=${json.input_i}:measured_TP=${json.input_tp}:measured_LRA=${json.input_lra}:measured_thresh=${json.input_thresh}:offset=${json.target_offset}:linear=true`
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', input, '-af', filter, '-ar', '48000', '-c:a', 'pcm_s16le', output])
}

for (const cut of Object.keys(CUTS) as Cut[]) {
  const raw = join(outDir, `.raw-${cut}.wav`)
  const final = join(outDir, `soundtrack-${cut}.wav`)
  writeFileSync(raw, encodeWav(score(CUTS[cut])))
  loudnorm(raw, final)
  rmSync(raw)
  console.log(`soundtrack-${cut}.wav`)
}
