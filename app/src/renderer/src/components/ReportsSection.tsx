import { describeError } from '@shared/errors'
import { localDay } from '@shared/networkActivity'
import {
  buildReport,
  byteTicks,
  dayDate,
  formatSavedTime,
  REPORT_RANGES,
  reportCsv,
  reportFrom,
  type ReportBar,
  type ReportNetwork,
  type ReportRange
} from '@shared/reports'
import type { UsageReport } from '@shared/usage'
import { Download } from 'lucide-react'
import { useEffect, useId, useMemo, useState } from 'react'
import { useFormatSpeed } from '../hooks/useFormatSpeed'
import { useNetworkVisuals } from '../hooks/useNetworkVisuals'
import { useAppStore } from '../store/useAppStore'
import { formatBytes } from '../utils/format'
import { Button } from './ui/button'
import { Switch } from './ui/switch'
import { ToggleGroup, ToggleGroupItem } from './ui/toggle-group'

// The Dashboard's Reports, from the final design (prototype-features.html, ReportsSection and
// ReportChart; docs/plans/2026-11-new-features-plan.md, feature 8; ADR-0084): what each network
// brought in over 7 days, 30 days or 12 weeks, the time merging saved, the Monday summary's switch
// and the CSV export. Read from the daily usage main keeps (ADR-0082) when shown and once a minute.

const REFRESH_MS = 60_000
const CHART_HEIGHT = 150
const labelClass = 'figures text-[11.5px] leading-none text-ink-3'

type Format = (options: Intl.DateTimeFormatOptions) => (day: string) => string
const dateIn: Format = (options) => (day) => dayDate(day).toLocaleDateString(undefined, options)
const longDay = dateIn({ weekday: 'long', day: 'numeric', month: 'short' })
const shortDate = dateIn({ day: 'numeric', month: 'short' })
const weekday = dateIn({ weekday: 'short' })

/** A bar's name in the tooltip and to a screen reader: "Tuesday 1 Dec", "Week of 30 Nov". */
const barLabel = (bar: ReportBar): string =>
  bar.week ? `Week of ${shortDate(bar.start)}` : longDay(bar.start)

export function ReportsSection(): React.JSX.Element {
  const [range, setRange] = useState<ReportRange>('7d')
  const [usage, setUsage] = useState<UsageReport | null>(null)
  const [exported, setExported] = useState<{ error: boolean; text: string } | null>(null)
  const weeklyReport = useAppStore((store) => store.weeklyReport)
  const setWeeklyReport = useAppStore((store) => store.setWeeklyReport)
  // Every network in the 12 weeks, so each keeps one colour whichever range shows.
  const reported = useMemo(
    () => [...new Map((usage?.networks ?? []).map((row) => [row.networkId, row.kind] as const))],
    [usage]
  )
  const networkVisual = useNetworkVisuals(reported)
  const formatSpeed = useFormatSpeed()
  const weeklyId = useId()
  // Today moves on at midnight; read again each minute, as today's count grows.
  const [today, setToday] = useState(() => localDay(Date.now()))
  useEffect(() => {
    let stopped = false
    const read = (): void => {
      const day = localDay(Date.now())
      setToday(day)
      void window.mergelane
        .usageReport(reportFrom(day))
        .then((next) => {
          if (!stopped) setUsage(next)
        })
        .catch(() => {})
    }
    read()
    const timer = setInterval(read, REFRESH_MS)
    return () => {
      stopped = true
      clearInterval(timer)
    }
  }, [])

  const report = buildReport(usage ?? { networks: [], days: [] }, range, today)
  const visualOf = (
    network: Pick<ReportNetwork, 'id' | 'kind' | 'name'>
  ): ReturnType<typeof networkVisual> => networkVisual(network.id, network.kind, network.name)

  const exportCsv = async (): Promise<void> => {
    if (!usage) return
    setExported(null)
    const csv = reportCsv(
      usage,
      range,
      today,
      (id, name, kind) => networkVisual(id, kind, name).name
    )
    try {
      const saved = await window.mergelane.saveReportCsv(csv)
      if (saved) setExported({ error: false, text: `Exported ${saved.fileName}.` })
    } catch (error) {
      setExported({ error: true, text: describeError(error) })
    }
  }

  return (
    <section aria-labelledby="dashboard-reports" className="flex flex-col gap-4">
      <div className="flex min-h-7 flex-wrap items-center gap-x-3 gap-y-1 border-b border-rule pt-7 pb-2">
        <h2 id="dashboard-reports" className="text-[13px] font-[650] tracking-[-0.005em]">
          Reports
        </h2>
        <div className="flex-1" />
        <ToggleGroup
          aria-label="Report range"
          value={[range]}
          onValueChange={(values) => {
            if (values[0] !== undefined) setRange(values[0] as ReportRange)
          }}
        >
          {REPORT_RANGES.map((each) => (
            <ToggleGroupItem key={each.value} value={each.value}>
              {each.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <dl className="grid grid-cols-2 gap-4 @min-[768px]:grid-cols-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          <dt className="text-[12px] text-ink-3">Merging saved you</dt>
          <dd className="figures text-[28px] leading-none font-[700] tracking-[-0.02em] text-[var(--color-accent-ink)]">
            {formatSavedTime(report.savedMs)}
          </dd>
          <dd className="text-[11.5px] leading-snug text-ink-3">
            against your fastest single network
          </dd>
        </div>
        <Stat label="Downloaded">{formatBytes(report.total)}</Stat>
        <Stat label="Busiest day" note={report.busiest ? longDay(report.busiest.day) : undefined}>
          {report.busiest ? formatBytes(report.busiest.bytes) : '—'}
        </Stat>
        <Stat label="Fastest merged speed">{report.peak > 0 ? formatSpeed(report.peak) : '—'}</Stat>
      </dl>

      {report.networks.length > 0 && (
        <ul aria-label="Share by network" className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
          {report.networks.map((network) => {
            const visual = visualOf(network)
            return (
              <li key={network.id} className="flex items-center gap-2 text-[12.5px]">
                <span
                  aria-hidden
                  className="h-2 w-3.5 rounded-full"
                  style={{ background: visual.solid }}
                />
                <span className="font-[580]">{visual.name}</span>
                <span className="figures text-ink-2">{Math.round(network.share * 100)}%</span>
              </li>
            )
          })}
        </ul>
      )}

      <ReportChart
        bars={report.bars}
        networks={report.networks.map((network) => {
          const visual = visualOf(network)
          return { id: network.id, name: visual.name, solid: visual.solid }
        })}
        loaded={usage !== null}
      />

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-rule pt-3">
        <span className="flex items-center gap-2">
          <Switch id={weeklyId} checked={weeklyReport} onCheckedChange={setWeeklyReport} />
          <label htmlFor={weeklyId} className="text-[13px] font-[580]">
            A summary every Monday morning
          </label>
        </span>
        <Button size="sm" variant="outline" disabled={!usage} onClick={() => void exportCsv()}>
          <Download data-icon="inline-start" />
          Export CSV…
        </Button>
        <span
          role="status"
          className={`text-[12px] ${exported?.error ? 'text-destructive' : 'text-ink-2'}`}
        >
          {exported?.text}
        </span>
        <p className="basis-full text-[12px] leading-snug text-ink-3">
          The summary arrives as a notification: what you downloaded, each network’s share and the
          time merging saved.
        </p>
      </div>
    </section>
  )
}

function Stat({
  label,
  note,
  children
}: {
  label: string
  note?: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-[12px] text-ink-3">{label}</dt>
      <dd className="figures truncate text-[17px] leading-tight font-[640]">{children}</dd>
      {note && <dd className="truncate text-[11.5px] leading-snug text-ink-3">{note}</dd>}
    </div>
  )
}

/** Stacked bars, a day or a week each, in each network's colour; every network's bytes, the total
 * and the time saved for the bar pointed at, by the mouse or, once focused, the arrow keys. */
function ReportChart({
  bars,
  networks,
  loaded
}: {
  bars: ReportBar[]
  /** The most first: drawn from the bottom up. */
  networks: { id: string; name: string; solid: string }[]
  loaded: boolean
}): React.JSX.Element {
  const [hovered, setHovered] = useState<number | null>(null)
  const { top, ticks } = byteTicks(Math.max(0, ...bars.map((bar) => bar.total)))
  const empty = bars.every((bar) => bar.total === 0)
  const bar = hovered === null ? null : (bars[hovered] ?? null)
  const weeks = bars[0]?.week === true
  const last = bars.length - 1

  const onKeyDown = (event: React.KeyboardEvent): void => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      const step = event.key === 'ArrowLeft' ? -1 : 1
      setHovered((index) =>
        index === null ? (step < 0 ? last : 0) : Math.min(last, Math.max(0, index + step))
      )
    } else if (event.key === 'Escape') {
      setHovered(null)
    }
  }

  // Short names under the bars: every one when there are few, else the first, middle and last.
  const axis =
    bars.length <= 12
      ? bars.map((each) => (weeks ? shortDate(each.start) : weekday(each.start)))
      : [bars[0], bars[Math.floor(bars.length / 2)], bars[last]].map((each) =>
          shortDate(each.start)
        )

  return (
    <div className="flex gap-2">
      <div className="relative w-14 shrink-0" style={{ height: CHART_HEIGHT }} aria-hidden>
        {ticks.map((tick) => (
          <span
            key={tick.value}
            className={`absolute right-0 -translate-y-1/2 whitespace-nowrap ${labelClass}`}
            style={{ top: `${(1 - tick.value / top) * 100}%` }}
          >
            {tick.label}
          </span>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <div
          tabIndex={0}
          role="img"
          aria-label={`Downloaded per ${weeks ? 'week' : 'day'}, split by network. Focus and use the left and right arrow keys to read each bar.`}
          data-report-chart
          onKeyDown={onKeyDown}
          onBlur={() => setHovered(null)}
          onPointerLeave={() => setHovered(null)}
          className="relative rounded-[4px] outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
          style={{ height: CHART_HEIGHT }}
        >
          {ticks.map((tick) => (
            <span
              key={tick.value}
              aria-hidden
              className="absolute inset-x-0 border-t border-border"
              style={{ top: `${(1 - tick.value / top) * 100}%` }}
            />
          ))}
          <div aria-hidden className="absolute inset-0 flex items-end">
            {bars.map((each, index) => (
              <div
                key={each.start}
                data-report-bar={each.start}
                className="flex h-full min-w-0 flex-1 items-end justify-center transition-opacity duration-150 motion-reduce:transition-none"
                style={{ opacity: hovered !== null && hovered !== index ? 0.45 : 1 }}
                onPointerEnter={() => setHovered(index)}
              >
                <div
                  className={`flex w-full max-w-14 flex-col-reverse overflow-hidden rounded-t-[3px] ${bars.length > 20 ? 'mx-px' : 'mx-1'}`}
                  style={{ height: `${(each.total / top) * 100}%` }}
                >
                  {networks.map((network) =>
                    each.bytes[network.id] ? (
                      <span
                        key={network.id}
                        className="shrink-0 not-first:border-b not-first:border-background"
                        style={{
                          height: `${(each.bytes[network.id] / each.total) * 100}%`,
                          background: network.solid
                        }}
                      />
                    ) : null
                  )}
                </div>
              </div>
            ))}
          </div>
          {loaded && empty && (
            <p className="absolute inset-0 flex items-center justify-center text-[12.5px] text-ink-3">
              Nothing downloaded in {weeks ? 'these 12 weeks' : `these ${bars.length} days`} yet.
            </p>
          )}
          {bar && hovered !== null && (
            <div
              data-report-tooltip
              className="pointer-events-none absolute top-1 z-10 flex min-w-48 flex-col gap-1 rounded-[10px] bg-popover px-3 py-2 text-[12px] shadow-[var(--shadow-sheet)]"
              style={
                hovered >= bars.length / 2
                  ? { right: `calc(${100 - (hovered / bars.length) * 100}% + 6px)` }
                  : { left: `calc(${((hovered + 1) / bars.length) * 100}% + 6px)` }
              }
            >
              <span className="text-[11.5px] text-ink-3">{barLabel(bar)}</span>
              {networks
                .filter((network) => bar.bytes[network.id])
                .map((network) => (
                  <span key={network.id} className="flex items-center gap-2">
                    <span
                      aria-hidden
                      className="h-2 w-3.5 shrink-0 rounded-full"
                      style={{ background: network.solid }}
                    />
                    <span className="flex-1 truncate">{network.name}</span>
                    <span className="figures font-[600]">{formatBytes(bar.bytes[network.id])}</span>
                  </span>
                ))}
              <span className="flex items-center gap-2 border-t border-rule pt-1">
                <span className="flex-1 font-[600]">Total</span>
                <span className="figures font-[650]">{formatBytes(bar.total)}</span>
              </span>
              <span className="flex items-center gap-2 text-[var(--color-accent-ink)]">
                <span className="flex-1">Saved by merging</span>
                <span className="figures font-[650]">{formatSavedTime(bar.savedMs)}</span>
              </span>
            </div>
          )}
        </div>
        {/* What the arrow keys reach, read out as it changes. */}
        <p aria-live="polite" className="sr-only">
          {bar &&
            `${barLabel(bar)}: ${formatBytes(bar.total)}${networks
              .filter((network) => bar.bytes[network.id])
              .map((network) => `, ${network.name} ${formatBytes(bar.bytes[network.id])}`)
              .join('')}, saved by merging ${formatSavedTime(bar.savedMs)}.`}
        </p>
        {bars.length <= 12 ? (
          <div
            aria-hidden
            className={`mt-1.5 grid text-center ${labelClass}`}
            style={{ gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))` }}
          >
            {axis.map((label, index) => (
              <span key={index} className="truncate">
                {label}
              </span>
            ))}
          </div>
        ) : (
          <div aria-hidden className={`mt-1.5 flex justify-between ${labelClass}`}>
            {axis.map((label, index) => (
              <span key={index}>{label}</span>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
