// Hot-swap handover (docs/plans/2026-11-new-features-plan.md, feature 1; ADR-0083): when a network
// drops mid-download, the blocks it was fetching go straight to the networks still up. This measures
// what that took, for the merge diagram's note and the dropouts log. Pure, so it is unit-tested on
// its own; main/download/httpTransfer.ts feeds it.
//
// - chunks: the dropped network's blocks that another network then received bytes of.
// - to: the networks that took at least one.
// - ms: from the drop being seen to the first byte of the last of them on another network.
// A tracker closes once every block has arrived elsewhere, or after HANDOVER_CLOSE_MS with what it
// has. No handover is recorded when nothing was in flight or no other network took a block.

/** How long a tracker waits for the dropped network's blocks to arrive elsewhere. */
export const HANDOVER_CLOSE_MS = 5000
/** How long the merge diagram shows a handover note after the drop. */
export const HANDOVER_SHOWN_MS = 7000

export interface Handover {
  /** The network that dropped. */
  from: string
  to: string[]
  chunks: number
  ms: number
  /** When the drop was seen. */
  at: number
}

export class HandoverTracker {
  private readonly waiting: Set<number>
  /** By block: when its first byte arrived on another network. */
  private readonly arrived = new Map<number, number>()
  private readonly to = new Set<string>()

  constructor(
    readonly from: string,
    blocks: Iterable<number>,
    readonly at: number
  ) {
    this.waiting = new Set(blocks)
  }

  /** How many blocks it waits for. */
  get size(): number {
    return this.waiting.size + this.arrived.size
  }

  /** Bytes of `block` arrived on `networkId`. A block counts once, however many attempts fetch it
   * (a hedge), and only from another network. */
  received(block: number, networkId: string, now: number): void {
    if (networkId === this.from || !this.waiting.has(block)) return
    this.waiting.delete(block)
    this.arrived.set(block, Math.max(0, now - this.at))
    this.to.add(networkId)
  }

  /** Every block has arrived elsewhere, or it has waited long enough. */
  done(now: number): boolean {
    return this.waiting.size === 0 || now - this.at >= HANDOVER_CLOSE_MS
  }

  /** What it measured; null when no block arrived elsewhere. */
  result(): Handover | null {
    if (this.arrived.size === 0) return null
    return {
      from: this.from,
      to: [...this.to].sort(),
      chunks: this.arrived.size,
      ms: Math.max(...this.arrived.values()),
      at: this.at
    }
  }
}

/** Two downloads' handovers from the same drop, as one: their chunks added up, the networks that
 * took them together, the slower time. */
export function mergeHandovers(a: Handover | undefined, b: Handover): Handover {
  if (!a) return b
  return {
    from: a.from,
    to: [...new Set([...a.to, ...b.to])].sort(),
    chunks: a.chunks + b.chunks,
    ms: Math.max(a.ms, b.ms),
    at: Math.min(a.at, b.at)
  }
}

/** Whether a handover is still worth showing at `now`. */
export const handoverShown = (handover: Handover | undefined | null, now: number): boolean =>
  !!handover && now - handover.at < HANDOVER_SHOWN_MS

const chunksText = (chunks: number): string => `${chunks} chunk${chunks === 1 ? '' : 's'}`
const secondsText = (ms: number): string => `${(ms / 1000).toFixed(1)} s`

/** "Wi-Fi and iPhone USB", "A, B and C". */
export function namesText(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}

/** The merge diagram's note, wide: "Wi-Fi dropped: 3 chunks handed over in 0.4 s, no pause." */
export function handoverNote(fromName: string, handover: Handover): string {
  return `${fromName} dropped: ${chunksText(handover.chunks)} handed over in ${secondsText(handover.ms)}, no pause.`
}

/** The merge diagram's note, narrow, and the end of a dropouts line: "3 chunks moved to Ethernet in
 * 0.4 s, no pause". */
export function handoverMoved(handover: Handover, toNames: readonly string[]): string {
  return `${chunksText(handover.chunks)} moved to ${namesText(toNames)} in ${secondsText(handover.ms)}, no pause`
}

/** What the merge diagram shows across downloads: the latest drop still worth showing, every
 * download's handover from that network as one. Undefined when none is. */
export function latestHandover(
  handovers: readonly (Handover | undefined)[],
  now: number
): Handover | undefined {
  const shown = handovers.filter((handover): handover is Handover => handoverShown(handover, now))
  if (shown.length === 0) return undefined
  const latest = shown.reduce((a, b) => (b.at > a.at ? b : a))
  return shown
    .filter((handover) => handover.from === latest.from)
    .reduce<Handover | undefined>((merged, handover) => mergeHandovers(merged, handover), undefined)
}

/** The links the system-merge helper has just found down (ADR-0083, follow-up): its probes say the
 * internet is not reachable through them, where before they weren't down, or weren't known. A
 * download's network of that name has dropped even though its interface is still there. */
export function linksNewlyDown(
  before: ReadonlyMap<string, string>,
  links: readonly { name: string; state: string }[]
): string[] {
  return links
    .filter((link) => link.state === 'down' && before.get(link.name) !== 'down')
    .map((link) => link.name)
}

// The system-merge helper probes each link while System merge is on and says when one can't reach
// the internet (state `down`), sometimes before a download's own requests there go quiet. Read once
// a second while something downloads; a link newly down is handed to the downloads as a drop
// (ADR-0083, follow-up). Nothing is read while nothing downloads.

export class HelperLinkWatch {
  private states = new Map<string, string>()
  private reading = false

  constructor(
    private readonly read: () => Promise<readonly { name: string; state: string }[] | null>,
    private readonly busy: () => boolean,
    private readonly linksDown: (names: string[]) => void
  ) {}

  /** One look. A look still waiting on the helper is not doubled. */
  async tick(): Promise<void> {
    if (this.reading || !this.busy()) return
    this.reading = true
    try {
      const links = await this.read()
      // Merging off, or no helper to ask: nothing is known, so a link found down later is new.
      if (!links) {
        this.states.clear()
        return
      }
      const down = linksNewlyDown(this.states, links)
      this.states = new Map(links.map((link) => [link.name, link.state]))
      if (down.length > 0) this.linksDown(down)
    } catch (error) {
      console.error('[mergelane] reading the helper’s links failed', error)
    } finally {
      this.reading = false
    }
  }
}
