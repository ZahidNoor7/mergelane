import { defineConfig } from 'vitest/config'

// Unit tests for the promo's logic: timing, geometry, camera, motion curves, the synthesizer and
// score, and subtitles. The Remotion components are checked by rendering stills and the draft.
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    testTimeout: 60_000,
    coverage: {
      provider: 'v8',
      include: ['src/lib/**/*.ts', 'audio/dsp.ts', 'audio/score.ts', 'scripts/srt.ts'],
      reporter: ['text'],
      thresholds: { lines: 90, statements: 90 }
    }
  }
})
