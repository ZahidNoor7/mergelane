// Demo data for the promo captures: download states, history and logs in the exact shapes the app's
// main process sends and stores (app/src/shared/types.ts), so the real window draws them. Nothing here
// runs inside the app; capture.spec.ts hands these to it. Every number is deterministic (seeded), so
// a re-capture gives the same pictures.

import type {
  DownloadUpdate,
  FinishedDownload,
  HttpBlockState,
  HttpDownloadNetwork,
  HttpStreamState,
  NetworkInterfaceKind,
  NetworkStatus,
  StreamSegmentState,
  TorrentDownloadNetwork,
  TorrentPeerState,
  TorrentPieceState
} from '../../app/src/shared/types'
import type { NetworkActivity } from '../../app/src/shared/networkActivity'
import type { SpeedTestRun } from '../../app/src/shared/speedTest'

export const MB = 1_000_000

/** The three demo networks. Ids are what MERGELANE_E2E_INTERFACES gives them; names are set as the
 * user's own names (NetworkPreference.customName), as a real Mac shows "Wi-Fi" for en0. */
export const NETWORKS = [
  { id: 'en0', name: 'Wi-Fi', kind: 'wifi' as NetworkInterfaceKind, speed: 18.6 * MB },
  { id: 'en7', name: 'iPhone USB', kind: 'usb' as NetworkInterfaceKind, speed: 7.4 * MB },
  { id: 'en5', name: 'Ethernet', kind: 'ethernet' as NetworkInterfaceKind, speed: 31.2 * MB }
] as const

export type NetworkId = (typeof NETWORKS)[number]['id']

export const INTERFACES_ENV = NETWORKS.map((n) => `${n.id}=127.0.0.1==${n.kind}`).join(',')

/** Small deterministic PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Picks a network id with probability proportional to its speed. */
export function weightedPick(
  speeds: Partial<Record<NetworkId, number>>,
  random: () => number
): NetworkId {
  const entries = Object.entries(speeds).filter(([, s]) => (s ?? 0) > 0) as [NetworkId, number][]
  const total = entries.reduce((sum, [, s]) => sum + s, 0)
  let r = random() * total
  for (const [id, s] of entries) {
    r -= s
    if (r <= 0) return id
  }
  return entries[entries.length - 1][0]
}

/** Sixty one-second samples ramping up to `speed`, with gentle noise; zero while `downFrom..downTo`. */
export function history(
  speed: number,
  seed: number,
  options: { rampSeconds?: number; downFrom?: number; downTo?: number } = {}
): number[] {
  const random = rng(seed)
  const ramp = options.rampSeconds ?? 6
  return Array.from({ length: 60 }, (_, i) => {
    if (options.downFrom !== undefined && i >= options.downFrom && i < (options.downTo ?? 60)) return 0
    const warm = Math.min(1, (i + 1) / ramp)
    const wobble = 1 + 0.07 * Math.sin(i / 3.1 + seed) + (random() - 0.5) * 0.06
    return Math.round(speed * warm * wobble)
  })
}

export interface HttpDemo {
  id: string
  fileName: string
  url: string
  totalBytes: number
  fraction: number
  /** Each network's speed for this download; a network left out is off. */
  speeds: Partial<Record<NetworkId, number>>
  /** Networks shown dropped (offline) for this download. */
  dropped?: NetworkId[]
  status?: 'downloading' | 'queued' | 'paused'
  startedSecondsAgo: number
  totalBlocks?: number
  seed: number
  destinationDir: string
  fromBrowser?: string
}

function networkStatus(id: NetworkId, demo: HttpDemo): NetworkStatus {
  if (demo.dropped?.includes(id)) return 'offline'
  return demo.speeds[id] !== undefined ? 'on' : 'off'
}

/** An HTTP download part-way through, as one snapshot (every block in it). */
export function httpDownload(demo: HttpDemo, now: number): DownloadUpdate {
  const random = rng(demo.seed)
  const totalBlocks = demo.totalBlocks ?? 320
  const blockSize = Math.ceil(demo.totalBytes / totalBlocks)
  const status = demo.status ?? 'downloading'
  const running = status === 'downloading'
  const doneCount = Math.floor(totalBlocks * demo.fraction)
  const activeIds = (Object.keys(demo.speeds) as NetworkId[]).filter(
    (id) => !demo.dropped?.includes(id)
  )
  const streamsPerNetwork = 4
  const activeBlocks = running ? activeIds.length * streamsPerNetwork : 0

  const byNetwork: Record<string, number> = {}
  const blocks: HttpBlockState[] = []
  const streams: HttpStreamState[] = []
  for (let index = 0; index < totalBlocks; index++) {
    const rangeStart = index * blockSize
    const rangeEnd = Math.min(demo.totalBytes, rangeStart + blockSize) - 1
    const size = rangeEnd - rangeStart + 1
    if (index < doneCount) {
      // Every network that ever ran (dropped ones included) delivered its share of the done part.
      const id = weightedPick(
        Object.fromEntries(
          NETWORKS.filter((n) => demo.speeds[n.id] !== undefined).map((n) => [n.id, demo.speeds[n.id]])
        ),
        random
      )
      byNetwork[id] = (byNetwork[id] ?? 0) + size
      blocks.push({
        kind: 'http',
        index,
        rangeStart,
        rangeEnd,
        status: 'completed',
        interfaceId: id,
        bytesDownloaded: size,
        bytesByInterface: { [id]: size }
      })
    } else if (index < doneCount + activeBlocks) {
      const slot = index - doneCount
      const id = activeIds[slot % activeIds.length]
      const got = Math.floor(size * (0.15 + random() * 0.7))
      byNetwork[id] = (byNetwork[id] ?? 0) + got
      blocks.push({
        kind: 'http',
        index,
        rangeStart,
        rangeEnd,
        status: 'downloading',
        interfaceId: id,
        bytesDownloaded: got,
        bytesByInterface: { [id]: got }
      })
      streams.push({
        id: slot,
        interfaceId: id,
        rangeStart: rangeStart + got,
        rangeEnd,
        bytesDownloaded: got,
        speedBytesPerSec: Math.round((demo.speeds[id] ?? 0) / streamsPerNetwork),
        status: 'downloading',
        currentBlockIndex: index
      })
    } else {
      blocks.push({
        kind: 'http',
        index,
        rangeStart,
        rangeEnd,
        status: 'pending',
        bytesDownloaded: 0,
        bytesByInterface: {}
      })
    }
  }
  const bytesDownloaded = Object.values(byNetwork).reduce((a, b) => a + b, 0)
  const liveSpeed = running ? activeIds.reduce((sum, id) => sum + (demo.speeds[id] ?? 0), 0) : 0

  const networks: HttpDownloadNetwork[] = NETWORKS.map((n, i) => ({
    transfer: 'http',
    id: n.id,
    label: n.name,
    kind: n.kind,
    enabled: demo.speeds[n.id] !== undefined,
    status: networkStatus(n.id, demo),
    bytesDownloaded: byNetwork[n.id] ?? 0,
    speedBytesPerSec:
      running && networkStatus(n.id, demo) === 'on' ? Math.round(demo.speeds[n.id] ?? 0) : 0,
    retries: demo.dropped?.includes(n.id) ? 2 : i === 0 ? 1 : 0
  }))

  const speedHistory: Record<string, number[]> = {}
  NETWORKS.forEach((n, i) => {
    if (demo.speeds[n.id] === undefined) return
    speedHistory[n.id] = history(demo.speeds[n.id] ?? 0, demo.seed + i, {
      ...(demo.dropped?.includes(n.id) ? { downFrom: 52 } : {})
    })
  })

  return {
    seq: 1,
    blocks,
    state: {
      kind: 'http',
      id: demo.id,
      url: demo.url,
      fileName: demo.fileName,
      destinationPath: `${demo.destinationDir}/${demo.fileName}`,
      totalBytes: demo.totalBytes,
      bytesDownloaded,
      speedBytesPerSec: liveSpeed,
      ...(running && liveSpeed > 0
        ? { timeLeftSeconds: Math.round((demo.totalBytes - bytesDownloaded) / liveSpeed) }
        : {}),
      status,
      startedAt: now - demo.startedSecondsAgo * 1000,
      ...(status === 'queued' ? { queuedAt: now, held: true } : {}),
      networks,
      streams,
      peakStreams: Math.max(streams.length, 12),
      totalBlocks,
      blockSizeBytes: blockSize,
      speedHistory,
      peakSpeedBytesPerSec: Math.round(liveSpeed * 1.04),
      ...(demo.fromBrowser ? { fromBrowser: demo.fromBrowser } : {}),
      seq: 1
    }
  } as DownloadUpdate
}

export interface TorrentDemo {
  id: string
  fileName: string
  totalBytes: number
  fraction: number
  speeds: Partial<Record<NetworkId, number>>
  seed: number
  destinationDir: string
  startedSecondsAgo: number
}

/** A torrent part-way through, with peers on every network. */
export function torrentDownload(demo: TorrentDemo, now: number): DownloadUpdate {
  const random = rng(demo.seed)
  const totalPieces = 400
  const pieceLength = Math.ceil(demo.totalBytes / totalPieces)
  const byNetwork: Record<string, number> = {}
  const pieces: TorrentPieceState[] = []
  for (let index = 0; index < totalPieces; index++) {
    const rangeStart = index * pieceLength
    const rangeEnd = Math.min(demo.totalBytes, rangeStart + pieceLength) - 1
    const size = rangeEnd - rangeStart + 1
    // A torrent fills pieces out of order (rarest first): scatter the done ones.
    const done = random() < demo.fraction
    if (done) {
      const id = weightedPick(demo.speeds, random)
      byNetwork[id] = (byNetwork[id] ?? 0) + size
      pieces.push({
        kind: 'torrent',
        index,
        rangeStart,
        rangeEnd,
        status: 'completed',
        interfaceId: id,
        bytesDownloaded: size,
        bytesByInterface: { [id]: size },
        provisionalBytes: 0
      })
    } else {
      pieces.push({
        kind: 'torrent',
        index,
        rangeStart,
        rangeEnd,
        status: 'pending',
        bytesDownloaded: 0,
        bytesByInterface: {},
        provisionalBytes: 0
      })
    }
  }
  const clients = ['qBittorrent 5.1.2', 'Transmission 4.0.6', 'Deluge 2.1.1', 'libtorrent 2.0.11']
  const peers: TorrentPeerState[] = Array.from({ length: 14 }, (_, i) => {
    const id = (Object.keys(demo.speeds) as NetworkId[])[i % Object.keys(demo.speeds).length]
    return {
      id: i,
      interfaceId: id,
      status: i % 4 === 3 ? 'connected' : 'receiving',
      client: clients[i % clients.length],
      bytesDownloaded: Math.round(demo.totalBytes * demo.fraction * (0.02 + random() * 0.08)),
      speedBytesPerSec: i % 4 === 3 ? 0 : Math.round(((demo.speeds[id] ?? 0) / 4) * (0.6 + random())),
      bytesUploaded: Math.round(random() * 40 * MB),
      uploadSpeedBytesPerSec: Math.round(random() * 0.3 * MB)
    }
  })
  const bytesDownloaded = Object.values(byNetwork).reduce((a, b) => a + b, 0)
  const speed = Object.values(demo.speeds).reduce((a, b) => a + (b ?? 0), 0)
  const networks: TorrentDownloadNetwork[] = NETWORKS.map((n) => ({
    transfer: 'torrent',
    id: n.id,
    label: n.name,
    kind: n.kind,
    enabled: demo.speeds[n.id] !== undefined,
    status: demo.speeds[n.id] !== undefined ? 'on' : 'off',
    bytesDownloaded: byNetwork[n.id] ?? 0,
    speedBytesPerSec: Math.round(demo.speeds[n.id] ?? 0),
    retries: 0,
    bytesUploaded: Math.round(12 * MB),
    uploadSpeedBytesPerSec: Math.round(0.4 * MB)
  }))
  const speedHistory: Record<string, number[]> = {}
  NETWORKS.forEach((n, i) => {
    if (demo.speeds[n.id] !== undefined)
      speedHistory[n.id] = history(demo.speeds[n.id] ?? 0, demo.seed + 10 + i, { rampSeconds: 14 })
  })
  return {
    seq: 1,
    pieces,
    state: {
      kind: 'torrent',
      id: demo.id,
      url: `magnet:?xt=urn:btih:${'9f3c1a7be2d84c06a51f3e88b0d27c4f19a6e5d2'}&dn=${encodeURIComponent(demo.fileName)}`,
      fileName: demo.fileName,
      destinationPath: `${demo.destinationDir}/${demo.fileName}`,
      totalBytes: demo.totalBytes,
      bytesDownloaded,
      speedBytesPerSec: speed,
      timeLeftSeconds: Math.round((demo.totalBytes - bytesDownloaded) / speed),
      status: 'downloading',
      startedAt: now - demo.startedSecondsAgo * 1000,
      networks,
      peers,
      peakPeers: 18,
      totalPieces,
      pieceLength,
      files: { chosen: 1, total: 1 },
      folder: false,
      skippedBytes: 0,
      bytesUploaded: Math.round(36 * MB),
      uploadSpeedBytesPerSec: Math.round(1.2 * MB),
      speedHistory,
      peakSpeedBytesPerSec: Math.round(speed * 1.05),
      seq: 1
    }
  } as DownloadUpdate
}

export interface StreamDemo {
  id: string
  fileName: string
  url: string
  segments: number
  fraction: number
  speeds: Partial<Record<NetworkId, number>>
  seed: number
  destinationDir: string
  startedSecondsAgo: number
  fromBrowser?: string
}

/** An HLS video part-way through, its segments spread over every network. */
export function streamDownload(demo: StreamDemo, now: number): DownloadUpdate {
  const random = rng(demo.seed)
  const segmentBytes = Math.round(2.4 * MB)
  const byNetwork: Record<string, number> = {}
  const done = Math.floor(demo.segments * demo.fraction)
  const blocks: StreamSegmentState[] = Array.from({ length: demo.segments }, (_, index) => {
    const rangeStart = index * segmentBytes
    if (index < done) {
      const id = weightedPick(demo.speeds, random)
      byNetwork[id] = (byNetwork[id] ?? 0) + segmentBytes
      return {
        kind: 'stream',
        index,
        rangeStart,
        rangeEnd: rangeStart + segmentBytes - 1,
        status: 'completed',
        interfaceId: id,
        bytesDownloaded: segmentBytes,
        bytesByInterface: { [id]: segmentBytes }
      }
    }
    return {
      kind: 'stream',
      index,
      rangeStart,
      rangeEnd: null,
      status: 'pending',
      bytesDownloaded: 0,
      bytesByInterface: {}
    }
  })
  const bytesDownloaded = Object.values(byNetwork).reduce((a, b) => a + b, 0)
  const speed = Object.values(demo.speeds).reduce((a, b) => a + (b ?? 0), 0)
  const totalBytes = demo.segments * segmentBytes
  const speedHistory: Record<string, number[]> = {}
  NETWORKS.forEach((n, i) => {
    if (demo.speeds[n.id] !== undefined)
      speedHistory[n.id] = history(demo.speeds[n.id] ?? 0, demo.seed + 20 + i)
  })
  return {
    seq: 1,
    blocks,
    state: {
      kind: 'stream',
      protocol: 'hls',
      quality: '1080p',
      id: demo.id,
      url: demo.url,
      fileName: demo.fileName,
      destinationPath: `${demo.destinationDir}/${demo.fileName}`,
      totalBytes,
      bytesDownloaded,
      speedBytesPerSec: speed,
      timeLeftSeconds: Math.round((totalBytes - bytesDownloaded) / speed),
      status: 'downloading',
      startedAt: now - demo.startedSecondsAgo * 1000,
      networks: NETWORKS.map((n) => ({
        transfer: 'http' as const,
        id: n.id,
        label: n.name,
        kind: n.kind,
        enabled: demo.speeds[n.id] !== undefined,
        status: (demo.speeds[n.id] !== undefined ? 'on' : 'off') as NetworkStatus,
        bytesDownloaded: byNetwork[n.id] ?? 0,
        speedBytesPerSec: Math.round(demo.speeds[n.id] ?? 0),
        retries: 0
      })),
      streams: [],
      peakStreams: 9,
      totalBlocks: demo.segments,
      trackSegments: [demo.segments],
      codecs: ['avc1.640028', 'mp4a.40.2'],
      durationSeconds: demo.segments * 6,
      speedHistory,
      peakSpeedBytesPerSec: Math.round(speed * 1.03),
      ...(demo.fromBrowser ? { fromBrowser: demo.fromBrowser } : {}),
      seq: 1
    }
  } as DownloadUpdate
}

/** Finished downloads for history.json, newest first. */
export function finished(destinationDir: string, now: number): FinishedDownload[] {
  const items = [
    { id: 'h1', name: 'Xcode_27.1.xip', size: 3_410 * MB, agoMin: 34, secs: 61 },
    { id: 'h2', name: 'ubuntu-26.04-desktop-arm64.iso', size: 6_120 * MB, agoMin: 95, secs: 108 },
    { id: 'h3', name: 'Blender-5.1-macos-arm64.dmg', size: 412 * MB, agoMin: 180, secs: 8 },
    { id: 'h4', name: 'Fieldwork-raw-footage.zip', size: 18_600 * MB, agoMin: 1_400, secs: 342 }
  ]
  return items.map((item, i) => {
    const completedAt = now - item.agoMin * 60_000
    const shares = [0.33, 0.13, 0.54]
    return {
      kind: 'http',
      id: item.id,
      url: `https://downloads.example.org/${item.name}`,
      fileName: item.name,
      destinationPath: `${destinationDir}/${item.name}`,
      totalBytes: item.size,
      bytesDownloaded: item.size,
      speedBytesPerSec: 0,
      status: 'completed',
      startedAt: completedAt - item.secs * 1000,
      completedAt,
      networks: NETWORKS.map((n, j) => ({
        transfer: 'http' as const,
        id: n.id,
        label: n.name,
        kind: n.kind,
        enabled: true,
        status: 'on' as NetworkStatus,
        bytesDownloaded: Math.round(item.size * shares[j]),
        speedBytesPerSec: 0,
        retries: 0
      })),
      peakStreams: 12,
      totalBlocks: 320,
      blockSizeBytes: Math.ceil(item.size / 320),
      peakSpeedBytesPerSec: Math.round((item.size / item.secs) * 1.08),
      unitsWritten: 320 + i
    } as FinishedDownload
  })
}

/** network-activity.json: today's fastest merged speed and one phone dropout that came back. */
export function activity(now: number): NetworkActivity {
  const d = new Date(now)
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return {
    events: [
      {
        id: 'en7',
        osName: 'iPhone USB',
        kind: 'usb',
        change: 'dropped',
        at: now - 3 * 3600_000,
        left: 2
      },
      {
        id: 'en7',
        osName: 'iPhone USB',
        kind: 'usb',
        change: 'recovered',
        at: now - 3 * 3600_000 + 41_000,
        downForMs: 41_000,
        left: 3
      }
    ],
    fastest: { day, bytesPerSec: Math.round(59.8 * MB) }
  }
}

/** speed-tests.json: two past tests, so the latest shows the change since the last. */
export function speedTests(now: number): { runs: SpeedTestRun[] } {
  const link = (
    id: NetworkId,
    down: number,
    up: number,
    latency: number,
    jitter: number
  ): SpeedTestRun['links'][number] => {
    const n = NETWORKS.find((x) => x.id === id)!
    return {
      networkId: id,
      kind: n.kind,
      name: n.id,
      status: 'done',
      latencyMs: latency,
      jitterMs: jitter,
      latencySamples: 20,
      downloadBytesPerSec: Math.round(down * MB),
      uploadBytesPerSec: Math.round(up * MB),
      bytesDown: Math.round(down * MB * 8),
      bytesUp: Math.round(up * MB * 8)
    }
  }
  const run = (
    id: string,
    minutesAgo: number,
    scale: number,
    scope: SpeedTestRun['scope']
  ): SpeedTestRun => {
    const startedAt = now - minutesAgo * 60_000
    const links = [
      link('en0', 18.9 * scale, 4.1 * scale, 14, 2.1),
      link('en7', 7.6 * scale, 2.2 * scale, 38, 6.4),
      link('en5', 31.8 * scale, 11.6 * scale, 6, 0.8)
    ]
    return {
      id,
      scope,
      server: 'https://speed.cloudflare.com',
      startedAt,
      finishedAt: startedAt + 74_000,
      status: 'done',
      links,
      ...(scope === 'combined'
        ? {
            combined: {
              downloadBytesPerSec: Math.round(56.4 * scale * MB),
              uploadBytesPerSec: Math.round(16.9 * scale * MB),
              latencyMs: 7,
              jitterMs: 1.2,
              share: { en0: Math.round(186 * MB), en7: Math.round(73 * MB), en5: Math.round(304 * MB) }
            }
          }
        : {}),
      notes: ['downloads-paused']
    }
  }
  return {
    runs: [
      run('t3', 2, 1, 'link'),
      run('t2', 60 * 26, 0.94, 'link'),
      run('t1', 60 * 50, 0.97, 'combined')
    ]
  }
}
