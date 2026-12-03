import { describe, expect, it } from 'vitest'
import {
  HANDOVER_CLOSE_MS,
  HANDOVER_SHOWN_MS,
  handoverMoved,
  handoverNote,
  handoverShown,
  HandoverTracker,
  latestHandover,
  mergeHandovers,
  namesText,
  type Handover
} from './handover'

const AT = 1_000_000

describe('HandoverTracker', () => {
  it('counts each block once, the first time it arrives on another network', () => {
    const tracker = new HandoverTracker('en0', [3, 4, 5], AT)
    expect(tracker.size).toBe(3)
    tracker.received(3, 'en7', AT + 120)
    // A hedge on a third network, later: the block has already arrived.
    tracker.received(3, 'en8', AT + 400)
    tracker.received(4, 'en7', AT + 300)
    expect(tracker.size).toBe(3)
    expect(tracker.done(AT + 500)).toBe(false)
    tracker.received(5, 'en8', AT + 250)
    expect(tracker.done(AT + 500)).toBe(true)
    expect(tracker.result()).toEqual({
      from: 'en0',
      to: ['en7', 'en8'],
      chunks: 3,
      ms: 300,
      at: AT
    })
  })

  it('ignores the network that dropped, and blocks it never held', () => {
    const tracker = new HandoverTracker('en0', [1], AT)
    tracker.received(1, 'en0', AT + 10)
    tracker.received(2, 'en7', AT + 10)
    expect(tracker.result()).toBeNull()
    expect(tracker.done(AT + 10)).toBe(false)
  })

  it('closes after HANDOVER_CLOSE_MS with what arrived', () => {
    const tracker = new HandoverTracker('en0', [1, 2], AT)
    tracker.received(2, 'en7', AT + 700)
    expect(tracker.done(AT + HANDOVER_CLOSE_MS - 1)).toBe(false)
    expect(tracker.done(AT + HANDOVER_CLOSE_MS)).toBe(true)
    expect(tracker.result()).toEqual({ from: 'en0', to: ['en7'], chunks: 1, ms: 700, at: AT })
  })

  it('never measures less than nothing when a clock reading comes before the drop', () => {
    const tracker = new HandoverTracker('en0', [1], AT)
    tracker.received(1, 'en7', AT - 50)
    expect(tracker.result()?.ms).toBe(0)
  })
})

describe('mergeHandovers', () => {
  const one: Handover = { from: 'en0', to: ['en7'], chunks: 2, ms: 300, at: AT + 20 }
  const two: Handover = { from: 'en0', to: ['en8', 'en7'], chunks: 3, ms: 200, at: AT }

  it('is the other one when there is nothing yet', () => {
    expect(mergeHandovers(undefined, one)).toBe(one)
  })

  it('adds chunks, joins the networks, keeps the slower time and the earlier drop', () => {
    expect(mergeHandovers(one, two)).toEqual({
      from: 'en0',
      to: ['en7', 'en8'],
      chunks: 5,
      ms: 300,
      at: AT
    })
  })
})

describe('handoverShown', () => {
  const handover: Handover = { from: 'en0', to: ['en7'], chunks: 1, ms: 100, at: AT }

  it('shows for HANDOVER_SHOWN_MS after the drop', () => {
    expect(handoverShown(handover, AT)).toBe(true)
    expect(handoverShown(handover, AT + HANDOVER_SHOWN_MS - 1)).toBe(true)
    expect(handoverShown(handover, AT + HANDOVER_SHOWN_MS)).toBe(false)
  })

  it('never without one', () => {
    expect(handoverShown(undefined, AT)).toBe(false)
    expect(handoverShown(null, AT)).toBe(false)
  })
})

describe('the words', () => {
  it('names networks as a sentence would', () => {
    expect(namesText([])).toBe('')
    expect(namesText(['Wi-Fi'])).toBe('Wi-Fi')
    expect(namesText(['Wi-Fi', 'iPhone USB'])).toBe('Wi-Fi and iPhone USB')
    expect(namesText(['A', 'B', 'C'])).toBe('A, B and C')
  })

  it('says what was handed over, in tenths of a second', () => {
    const handover: Handover = { from: 'en0', to: ['en7'], chunks: 3, ms: 420, at: AT }
    expect(handoverNote('Wi-Fi', handover)).toBe(
      'Wi-Fi dropped: 3 chunks handed over in 0.4 s, no pause.'
    )
    expect(handoverMoved(handover, ['Ethernet'])).toBe(
      '3 chunks moved to Ethernet in 0.4 s, no pause'
    )
    expect(handoverMoved({ ...handover, chunks: 1, ms: 1250 }, ['A', 'B'])).toBe(
      '1 chunk moved to A and B in 1.3 s, no pause'
    )
  })
})

describe('latestHandover', () => {
  const at = (from: string, ms: number, chunks = 1): Handover => ({
    from,
    to: ['en7'],
    chunks,
    ms: 100,
    at: AT + ms
  })

  it('is the latest drop still shown, every download’s from it together', () => {
    const shown = latestHandover(
      [undefined, at('en0', 0, 2), at('en5', 300), at('en5', 500, 3)],
      AT + 1000
    )
    expect(shown).toEqual({ from: 'en5', to: ['en7'], chunks: 4, ms: 100, at: AT + 300 })
  })

  it('leaves out what is no longer shown', () => {
    expect(latestHandover([at('en0', 0)], AT + HANDOVER_SHOWN_MS)).toBeUndefined()
    expect(latestHandover([], AT)).toBeUndefined()
    expect(latestHandover([at('en0', 0), at('en5', -HANDOVER_SHOWN_MS)], AT + 10)?.from).toBe('en0')
  })
})
