import {
  BLOCK,
  expect,
  interfacesEnv,
  LAN_ADDRESS,
  NETWORKS,
  test,
  type MergelaneApp
} from './fixtures'
import type { LinkInfo } from '../../shared/daemon-api'
import { startFakeDaemon } from './fakeDaemon'
import type { LoggedRequest } from './origin'
import type { NetworkActivity } from '../src/shared/networkActivity'
import type { DownloadState, HttpDownloadState } from '../src/shared/types'

// Hot-swap handover (docs/plans/2026-11-new-features-plan.md, feature 1; ADR-0083): when a network
// drops mid-download, the blocks it was fetching go straight to the networks still up, and how
// long that took is shown on the download and kept with the drop in the dropouts log.

const SIZE = 128 * BLOCK

/** What the computer's networks are now, as the app will see them at its next look. */
const setNetworks = (mergelane: MergelaneApp, networks: Record<string, string>): Promise<void> =>
  mergelane.evaluateMain((_electron, value) => {
    process.env['MERGELANE_E2E_INTERFACES'] = value
  }, interfacesEnv(networks))

const overB = (request: Pick<LoggedRequest, 'from'>): boolean => request.from !== '127.0.0.1'
const network = (state: DownloadState, id: string): DownloadState['networks'][number] | undefined =>
  state.networks.find((entry) => entry.id === id)
const handedOver = (state: DownloadState): HttpDownloadState['handover'] =>
  state.kind === 'http' ? state.handover : undefined

test.describe('hot-swap handover @smoke', () => {
  test.skip(!LAN_ADDRESS, 'needs a LAN address to act as the second network')

  test('a network that drops mid-download hands its blocks to the one left within a second, and the drop says so', async ({
    mergelane,
    serve
  }) => {
    const origin = await serve({ size: SIZE, bytesPerSecond: 256 * 1024 })
    await mergelane.start(origin.url('/files/handed.bin'), origin.sha256, {
      networks: ['a', 'b'],
      connections: 2
    })
    await mergelane.waitUntil((state) => (network(state, 'b')?.bytesDownloaded ?? 0) > 0)

    await setNetworks(mergelane, { a: NETWORKS['a'] })
    // No pause: from the drop on, every second brings bytes in.
    const flowing = (async () => {
      const readings: number[] = []
      for (let tick = 0; tick <= 6; tick++) {
        readings.push((await mergelane.currentHttp())!.bytesDownloaded)
        await new Promise((resolve) => setTimeout(resolve, 500))
      }
      return readings
    })()
    const state = await mergelane.waitUntil((entry) => handedOver(entry) !== undefined)
    const handover = handedOver(state)!
    expect(handover.from).toBe('b')
    expect(handover.to).toEqual(['a'])
    expect(handover.chunks).toBeGreaterThan(0)
    expect(handover.ms, 'no pause worth the name').toBeLessThan(1000)
    expect(state.status).toBe('downloading')
    // The merge diagram says so, in place of the gain, for a few seconds.
    await expect(
      mergelane.page.getByRole('status').filter({ hasText: 'handed over' }).first()
    ).toHaveText(/dropped: \d+ chunks? handed over in \d\.\d s, no pause\./)

    const readings = await flowing
    for (let tick = 2; tick < readings.length; tick++) {
      expect(readings[tick], `bytes in the second before reading ${tick}`).toBeGreaterThan(
        readings[tick - 2]
      )
    }

    const done = await mergelane.waitForHttpStatus('completed')
    expect(done.handover).toEqual(handover)

    // Kept with the drop in the dropouts log, which outlives the download.
    await expect
      .poll(async () => {
        const activity = (await mergelane.api.networkActivity()) as NetworkActivity
        return activity.events.find((event) => event.id === 'b' && event.change === 'dropped')
          ?.handover
      })
      .toEqual(handover)
  })

  test('a network that stops getting through without going away is handed over too, but has no drop to log', async ({
    mergelane,
    serve
  }) => {
    const origin = await serve({ size: SIZE, bytesPerSecond: 256 * 1024 })
    await mergelane.start(origin.url('/files/quiet.bin'), origin.sha256, {
      networks: ['a', 'b'],
      connections: 2
    })
    await mergelane.waitUntil((state) => (network(state, 'b')?.bytesDownloaded ?? 0) > 0)

    const quietAt = Date.now()
    origin.mute(overB)
    const state = await mergelane.waitUntil((entry) => handedOver(entry) !== undefined)
    const handover = handedOver(state)!
    expect(handover.from).toBe('b')
    expect(handover.to).toEqual(['a'])
    expect(handover.chunks).toBeGreaterThan(0)
    expect(handover.ms).toBeLessThan(1000)
    // Seen as quiet well before a stalled connection would have timed out on its own.
    expect(handover.at - quietAt).toBeLessThan(4000)
    expect(network(state, 'b')?.status).toBe('unreachable')

    await mergelane.waitForHttpStatus('completed', 60_000)
    origin.unmute()
    const activity = (await mergelane.api.networkActivity()) as NetworkActivity
    expect(activity.events.some((event) => event.handover)).toBe(false)
  })

  test('a network the system-merge helper finds down is handed over at once, its interface still there', async ({
    mergelane,
    serve
  }) => {
    const fake = await startFakeDaemon()
    try {
      fake.state = 'on'
      const link = (name: string, state: 'up' | 'down'): LinkInfo => ({
        name,
        index: 1,
        up: true,
        state
      })
      fake.links = [link('a', 'up'), link('b', 'up')]
      await mergelane.relaunch({
        MERGELANE_E2E_DAEMON_SOCKET: fake.path,
        MERGELANE_E2E_DAEMON_INSTALLED: '1'
      })
      const origin = await serve({ size: SIZE, bytesPerSecond: 256 * 1024 })
      await mergelane.start(origin.url('/files/probed.bin'), origin.sha256, {
        networks: ['a', 'b'],
        connections: 2
      })
      await mergelane.waitUntil((state) => (network(state, 'b')?.bytesDownloaded ?? 0) > 0)
      // Let the app read both links up before one goes down.
      await new Promise((resolve) => setTimeout(resolve, 1500))

      const downAt = Date.now()
      fake.links = [link('a', 'up'), link('b', 'down')]
      const state = await mergelane.waitUntil((entry) => handedOver(entry) !== undefined)
      const handover = handedOver(state)!
      expect(handover.from).toBe('b')
      expect(handover.to).toEqual(['a'])
      expect(handover.chunks).toBeGreaterThan(0)
      // Read within the next second or so: well before its requests there would go quiet.
      expect(handover.at - downAt).toBeLessThan(2500)
      expect(network(state, 'b')?.status).toBe('unreachable')

      await mergelane.waitForHttpStatus('completed', 60_000)
      // The interface never went, so there is no drop to log.
      const activity = (await mergelane.api.networkActivity()) as NetworkActivity
      expect(activity.events.some((event) => event.handover)).toBe(false)
    } finally {
      await fake.close()
    }
  })

  test('a network switched off by the user is not a drop: nothing is handed over', async ({
    mergelane,
    serve
  }) => {
    const origin = await serve({ size: SIZE, bytesPerSecond: 256 * 1024 })
    const id = await mergelane.start(origin.url('/files/off.bin'), origin.sha256, {
      networks: ['a', 'b'],
      connections: 2
    })
    await mergelane.waitUntil((state) => (network(state, 'b')?.bytesDownloaded ?? 0) > 0)
    await mergelane.api.setDownloadNetwork(id, 'b', false)
    const done = await mergelane.waitForHttpStatus('completed')
    expect(done.handover).toBeUndefined()
  })
})
