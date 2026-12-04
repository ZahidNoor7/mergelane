// The promo's timeline: one place for every scene's start and length, its on-screen words, the
// narration written for it, and the sound cues. The video (src/), the soundtrack (audio/build.ts) and
// the subtitles (scripts/subtitles.ts) all read it, so changing a scene here moves all three.
// Self-contained on purpose (no imports): Node runs it directly for the audio and subtitle scripts.

export const FPS = 30

export type SceneId =
  | 'open'
  | 'problem'
  | 'reveal'
  | 'chunks'
  | 'failover'
  | 'routing'
  | 'everything'
  | 'extension'
  | 'systemMerge'
  | 'speedTest'
  | 'experience'
  | 'close'

export interface Scene {
  id: SceneId
  /** Seconds. */
  duration: number
  /** The headline on screen, line by line. */
  title: string[]
  /** A smaller line under it, if any. */
  sub?: string
  /** Small print shown with the scene. */
  fine?: string
  /** Narration written for a voice-over recorded later (the shipped cut is text-led). */
  narration: string
}

export const SCENES: Scene[] = [
  {
    id: 'open',
    duration: 7,
    title: ['Every connection.', 'One lane.'],
    narration: 'Your Mac has more internet than it uses.'
  },
  {
    id: 'problem',
    duration: 9,
    title: ['Three ways online.', 'Your downloads use one.'],
    narration: 'Wi-Fi. Ethernet. Your phone. But every download takes just one road.'
  },
  {
    id: 'reveal',
    duration: 12,
    title: ['Mergelane'],
    sub: 'The download manager that uses all of them, at once.',
    fine: 'Demo with simulated networks. Combined speed needs separate internet connections.',
    narration: 'Mergelane uses every connection, at the same time.'
  },
  {
    id: 'chunks',
    duration: 8,
    title: ['Every network', 'fetches its share.'],
    sub: 'Each file is split into chunks, coloured by the network that brought them.',
    narration: 'Each file is split into pieces, and every network brings back its share.'
  },
  {
    id: 'failover',
    duration: 8,
    title: ['Lose a network.', 'Keep the download.'],
    sub: 'The others carry on. When it comes back, it joins in.',
    narration: 'Lose a network, and the rest carry on. Bring it back, and it joins in.'
  },
  {
    id: 'routing',
    duration: 7,
    title: ['Your phone’s data,', 'on your terms.'],
    sub: 'Choose which network carries what. Set speed and data limits for each.',
    narration: 'Choose which network carries what, and set limits for each.'
  },
  {
    id: 'everything',
    duration: 8,
    title: ['Links, torrents, video.'],
    sub: 'HLS and DASH, YouTube via yt-dlp, Usenet. Queued, scheduled, resumed.',
    narration: 'Links, torrents, video. Queued, scheduled, resumed.'
  },
  {
    id: 'extension',
    duration: 6,
    title: ['One click', 'in your browser.'],
    sub: 'Chrome, Edge and Firefox. Ads and trackers blocked, with uBO Lite built in.',
    narration: 'One click in your browser, with ads and trackers blocked.'
  },
  {
    id: 'systemMerge',
    duration: 8,
    title: ['Other apps, too.'],
    sub: 'System merge spreads other apps’ connections over every network. It steps aside for your VPN.',
    fine: 'Apps gain speed when they open several connections. One connection always uses one network.',
    narration: 'Turn on System merge, and other apps use every network too.'
  },
  {
    id: 'speedTest',
    duration: 8,
    title: ['Measure what', 'you really get.'],
    sub: 'Test each network, or all of them together.',
    narration: 'Test each network, and all of them together.'
  },
  {
    id: 'experience',
    duration: 8,
    title: ['Quiet. Native. Yours.'],
    sub: 'Seven themes, light and dark. Speed in the menu bar.',
    narration: 'It feels at home on your Mac.'
  },
  {
    id: 'close',
    duration: 9,
    title: ['Free and open source.'],
    sub: 'No account. No servers. No telemetry.',
    fine: 'For macOS 27 on Apple silicon. Windows 10 and 11 in preview.',
    narration: 'Mergelane. Free, and open source.'
  }
]

/** The 30-second social cut (9:16 and 1:1): the hook, the product, the proof, the close. */
export const SOCIAL_SCENES: Scene[] = (
  [
    ['open', 6],
    ['reveal', 10],
    ['failover', 7],
    ['close', 7]
  ] as const
).map(([id, duration]) => ({ ...SCENES.find((scene) => scene.id === id)!, duration }))

/** The 15-second teaser: the hook and the close. */
export const TEASER_SCENES: Scene[] = (
  [
    ['open', 6.5],
    ['close', 8.5]
  ] as const
).map(([id, duration]) => ({ ...SCENES.find((scene) => scene.id === id)!, duration }))

export const CUTS = { main: SCENES, social: SOCIAL_SCENES, teaser: TEASER_SCENES } as const
export type Cut = keyof typeof CUTS

export const REPO_URL = 'github.com/ZahidNoor7/mergelane'

/** Each scene with its start, in frames and seconds. */
export function schedule(scenes: Scene[] = SCENES, fps = FPS) {
  let at = 0
  return scenes.map((scene) => {
    const from = Math.round(at * fps)
    const frames = Math.round(scene.duration * fps)
    const entry = { ...scene, from, frames, start: at, end: at + scene.duration }
    at += scene.duration
    return entry
  })
}

export function totalSeconds(scenes: Scene[] = SCENES): number {
  return scenes.reduce((sum, scene) => sum + scene.duration, 0)
}

export function totalFrames(scenes: Scene[] = SCENES, fps = FPS): number {
  return Math.round(totalSeconds(scenes) * fps)
}

export function sceneStart(id: SceneId, scenes: Scene[] = SCENES): number {
  const found = schedule(scenes).find((scene) => scene.id === id)
  if (!found) throw new Error(`No scene ${id}`)
  return found.start
}

export type CueKind = 'whoosh' | 'click' | 'swell' | 'hit' | 'chime' | 'tick' | 'drop' | 'rise'

export interface Cue {
  /** Seconds from the start of the video. */
  at: number
  kind: CueKind
  gain: number
}

/** Sound effects, placed relative to their scenes so they follow any change of length. A cue
 * whose scene isn't in the cut is left out. */
const CUE_SHEET: [SceneId, number, CueKind, number][] = [
  ['open', 0.2, 'rise', 0.5],
  ['open', 3.9, 'swell', 0.55],
  ['open', 5.1, 'chime', 0.45],
  ['problem', -0.3, 'whoosh', 0.35],
  ['problem', 4.2, 'tick', 0.4],
  ['reveal', -0.8, 'rise', 0.6],
  ['reveal', 0, 'hit', 0.75],
  ['reveal', 5.2, 'click', 0.5],
  ['chunks', -0.25, 'whoosh', 0.4],
  ['failover', -0.25, 'whoosh', 0.4],
  ['failover', 2.3, 'drop', 0.55],
  ['failover', 4.95, 'click', 0.5],
  ['routing', -0.25, 'whoosh', 0.4],
  ['routing', 3.45, 'click', 0.45],
  ['everything', -0.25, 'whoosh', 0.4],
  ['everything', 4.25, 'click', 0.4],
  ['extension', -0.25, 'whoosh', 0.4],
  ['extension', 1.4, 'tick', 0.35],
  ['systemMerge', -0.25, 'whoosh', 0.4],
  ['systemMerge', 3.05, 'click', 0.6],
  ['speedTest', -0.25, 'whoosh', 0.4],
  ['speedTest', 4.0, 'tick', 0.4],
  ['experience', -0.25, 'whoosh', 0.4],
  ['close', -0.6, 'rise', 0.55],
  ['close', 0, 'swell', 0.6],
  ['close', 0.9, 'chime', 0.6]
]

export function cues(scenes: Scene[] = SCENES): Cue[] {
  const starts = new Map(schedule(scenes).map((scene) => [scene.id, scene.start]))
  return CUE_SHEET.flatMap(([id, offset, kind, gain]) => {
    const start = starts.get(id)
    if (start === undefined) return []
    // The opening's lead-in cue can't start before the film does.
    return [{ at: Math.max(0, start + offset), kind, gain }]
  }).sort((a, b) => a.at - b.at)
}
