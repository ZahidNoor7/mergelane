import { describe, expect, it } from 'vitest'
import type { Handover } from './handover'
import {
  appendNetworkEvents,
  attachHandover,
  dropoutsSince,
  fastestToday,
  HANDOVER_MATCH_MS,
  heldSpeed,
  HELD_SECONDS,
  localDay,
  NETWORK_EVENTS_KEPT,
  NETWORK_EVENTS_MAX_AGE_MS,
  pruneNetworkEvents,
  raiseFastest,
  reconcileAtLaunch,
  sanitizeNetworkActivity,
  type NetworkEvent
} from './networkActivity'
import type { NetworkInterfaceInfo } from './types'

const NOW = new Date(2026, 10, 11, 15).getTime()
const HOUR = 3600e3

const iface = (id: string, kind: NetworkInterfaceInfo['kind'] = 'wifi'): NetworkInterfaceInfo => ({
  id,
  device: id,
  displayName: `${id} name`,
  addresses: [],
  kind
})
const event = (fields: Partial<NetworkEvent>): NetworkEvent => ({
  id: 'en0',
  osName: 'Wi-Fi',
  kind: 'wifi',
  change: 'dropped',
  at: NOW,
  left: 0,
  ...fields
})

describe('the network log', () => {
  it('logs drops, recoveries with their downtime, and newcomers', () => {
    const a = iface('a')
    const b = iface('b', 'usb')
    let log = appendNetworkEvents([], [a, b], [a], NOW)
    expect(log).toEqual([
      { id: 'b', osName: 'b name', kind: 'usb', change: 'dropped', at: NOW, left: 1 }
    ])
    expect(appendNetworkEvents(log, [a], [a], NOW + 1)).toBe(log)
    log = appendNetworkEvents(log, [a], [a, b, iface('c')], NOW + 5000)
    expect(log.slice(1).map((each) => [each.id, each.change, each.downForMs])).toEqual([
      ['b', 'recovered', 5000],
      ['c', 'joined', undefined]
    ])
  })

  it('keeps a week, and at most NETWORK_EVENTS_KEPT', () => {
    const old = event({ at: NOW - NETWORK_EVENTS_MAX_AGE_MS })
    const fresh = event({ at: NOW - HOUR })
    expect(pruneNetworkEvents([old, fresh], NOW)).toEqual([fresh])
    const kept = [fresh]
    expect(pruneNetworkEvents(kept, NOW)).toBe(kept)
    const many = Array.from({ length: NETWORK_EVENTS_KEPT + 3 }, (_, index) =>
      event({ at: NOW - index })
    ).reverse()
    const pruned = pruneNetworkEvents(many, NOW)
    expect(pruned).toHaveLength(NETWORK_EVENTS_KEPT)
    expect(pruned.at(-1)!.at).toBe(NOW)
  })

  it('at launch, a network the last launch saw drop and that is here again came back while closed', () => {
    const log = [
      event({ id: 'en7', kind: 'usb', at: NOW - 2 * HOUR }),
      event({ id: 'en5', kind: 'ethernet', at: NOW - HOUR }),
      event({ id: 'en5', kind: 'ethernet', change: 'recovered', at: NOW - 1000 })
    ]
    const next = reconcileAtLaunch(log, [iface('en7', 'usb'), iface('en5', 'ethernet')], NOW)
    expect(next.slice(3)).toEqual([
      {
        id: 'en7',
        osName: 'en7 name',
        kind: 'usb',
        change: 'recovered',
        at: NOW,
        whileClosed: true,
        left: 2
      }
    ])
    // Nothing to say: the same log.
    expect(reconcileAtLaunch(next, [iface('en0')], NOW)).toBe(next)
  })

  it('counts the dropouts since a moment, and whether they are all back', () => {
    const events = [
      event({ at: NOW - 30 * HOUR }),
      event({ id: 'en7', at: NOW - 2 * HOUR }),
      event({ id: 'en7', change: 'recovered', at: NOW - HOUR }),
      event({ id: 'en0', change: 'joined', at: NOW - HOUR })
    ]
    expect(dropoutsSince(events, NOW - 24 * HOUR)).toEqual({ count: 1, allBack: true })
    expect(dropoutsSince([...events, event({ id: 'en5', at: NOW })], NOW - 24 * HOUR)).toEqual({
      count: 2,
      allBack: false
    })
    expect(dropoutsSince([], NOW)).toEqual({ count: 0, allBack: true })
  })
})

describe('the fastest merged speed', () => {
  it('names the local calendar day', () => {
    expect(localDay(NOW)).toBe('2026-11-11')
    expect(localDay(new Date(2026, 0, 5, 23, 59).getTime())).toBe('2026-01-05')
  })

  it('counts only a speed held for HELD_SECONDS', () => {
    expect(heldSpeed([])).toBeUndefined()
    expect(heldSpeed(Array(HELD_SECONDS - 1).fill(10))).toBeUndefined()
    expect(heldSpeed([10, 10, 0, 10, 10])).toBeUndefined()
    expect(heldSpeed([99, 10, 20, 30, 40, 50])).toBe(30)
  })

  it('rises through the day, starts over the next, and is the same object when unchanged', () => {
    expect(raiseFastest(undefined, undefined, NOW)).toBeUndefined()
    expect(raiseFastest(undefined, 0, NOW)).toBeUndefined()
    const first = raiseFastest(undefined, 100, NOW)!
    expect(first).toEqual({ day: '2026-11-11', bytesPerSec: 100 })
    expect(raiseFastest(first, 50, NOW)).toBe(first)
    expect(raiseFastest(first, 200, NOW)).toEqual({ day: '2026-11-11', bytesPerSec: 200 })
    expect(raiseFastest(first, 10, NOW + 24 * HOUR)).toEqual({
      day: '2026-11-12',
      bytesPerSec: 10
    })
    expect(fastestToday(first, NOW)).toBe(100)
    expect(fastestToday(first, NOW + 24 * HOUR)).toBeUndefined()
    expect(fastestToday(undefined, NOW)).toBeUndefined()
  })
})

describe('a handover in the log', () => {
  const handover = (fields: Partial<Handover> = {}): Handover => ({
    from: 'en0',
    to: ['en7'],
    chunks: 2,
    ms: 300,
    at: NOW + 200,
    ...fields
  })

  it('goes with its network’s latest drop', () => {
    const events = [
      event({ at: NOW - HOUR }),
      event({ id: 'en7', at: NOW }),
      event({ at: NOW }),
      event({ change: 'recovered', at: NOW + 100 })
    ]
    const attached = attachHandover(events, handover())
    expect(attached[2]).toEqual(event({ at: NOW, handover: handover() }))
    expect(attached.filter((entry) => entry.handover)).toHaveLength(1)
    // The log it was given is left as it was.
    expect(events[2].handover).toBeUndefined()
  })

  it('two downloads’ handovers from one drop are one', () => {
    const once = attachHandover([event({})], handover())
    const twice = attachHandover(once, handover({ to: ['en8'], chunks: 1, ms: 500, at: NOW }))
    expect(twice[0].handover).toEqual({
      from: 'en0',
      to: ['en7', 'en8'],
      chunks: 3,
      ms: 500,
      at: NOW
    })
  })

  it('is left out with no drop near it: a network that went quiet but never went away', () => {
    const events = [event({ at: NOW - HANDOVER_MATCH_MS - 201 }), event({ id: 'en7' })]
    expect(attachHandover(events, handover())).toBe(events)
    expect(attachHandover([], handover())).toEqual([])
  })

  it('is kept in the saved file, when well formed and on a drop', () => {
    const kept = handover()
    const saved = {
      events: [
        event({ at: NOW - 3000, handover: kept }),
        // Someone else's network in it: the event's own is what counts.
        { ...event({ at: NOW - 2500 }), handover: { ...kept, from: 'en9' } },
        { ...event({ at: NOW - 2000 }), handover: { ...kept, to: [] } },
        { ...event({ at: NOW - 1500 }), handover: { ...kept, to: ['en7', 4] } },
        { ...event({ at: NOW - 1000 }), handover: { ...kept, chunks: 0 } },
        { ...event({ at: NOW - 500 }), handover: 'quick' },
        { ...event({ change: 'recovered', at: NOW }), handover: kept }
      ]
    }
    expect(sanitizeNetworkActivity(saved, NOW).events).toEqual([
      event({ at: NOW - 3000, handover: kept }),
      event({ at: NOW - 2500, handover: kept }),
      event({ at: NOW - 2000 }),
      event({ at: NOW - 1500 }),
      event({ at: NOW - 1000 }),
      event({ at: NOW - 500 }),
      event({ change: 'recovered', at: NOW })
    ])
  })
})

describe('the saved file', () => {
  it('keeps what is well formed, sorted and bounded, and drops the rest', () => {
    const saved = {
      events: [
        event({ id: 'en7', change: 'recovered', at: NOW - 1000, downForMs: 5, whileClosed: true }),
        event({ at: NOW - 2000, downForMs: 9 }),
        { ...event({}), kind: 'satellite' },
        { ...event({}), change: 'vanished' },
        { ...event({}), id: '' },
        { ...event({}), osName: 3 },
        { ...event({}), at: -1 },
        { ...event({}), left: Number.NaN },
        'nonsense',
        event({ at: NOW - NETWORK_EVENTS_MAX_AGE_MS - 1 })
      ],
      fastest: { day: '2026-11-11', bytesPerSec: 42 }
    }
    expect(sanitizeNetworkActivity(saved, NOW)).toEqual({
      events: [
        // A drop has no downtime; only a recovery does.
        event({ at: NOW - 2000 }),
        event({ id: 'en7', change: 'recovered', at: NOW - 1000, downForMs: 5, whileClosed: true })
      ],
      fastest: { day: '2026-11-11', bytesPerSec: 42 }
    })
  })

  it('reads anything else as empty', () => {
    expect(sanitizeNetworkActivity(undefined, NOW)).toEqual({ events: [] })
    expect(sanitizeNetworkActivity([], NOW)).toEqual({ events: [] })
    expect(
      sanitizeNetworkActivity({ events: 'x', fastest: { day: 'today', bytesPerSec: 1 } }, NOW)
    ).toEqual({ events: [] })
    expect(
      sanitizeNetworkActivity({ fastest: { day: '2026-11-11', bytesPerSec: 0 } }, NOW)
    ).toEqual({ events: [] })
  })
})
