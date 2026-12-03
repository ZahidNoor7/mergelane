// Reports (docs/plans/2026-11-new-features-plan.md, feature 8; ADR-0084): what the daily usage that
// main/store/usageStore.ts records says over 7 days, 30 days or 12 weeks, the CSV export of it, and
// the Monday summary. Pure, so it is unit-tested on its own.
//
// Days are local dates ('YYYY-MM-DD'), as they were counted (shared/usage.ts). Day arithmetic goes
// through local noon, so a day that daylight saving makes 23 or 25 hours long is still one day.

import { localDay } from './networkActivity'
import { formatBytes } from './speedText'
import type { NetworkInterfaceKind } from './types'
import type { UsageReport } from './usage'

export type ReportRange = '7d' | '30d' | '12w'

export const REPORT_RANGES: readonly { value: ReportRange; label: string }[] = [
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: '12w', label: '12 weeks' }
]

/** How many weeks the longest range shows, the week counting now included. */
export const REPORT_WEEKS = 12
/** The Monday summary goes at this local hour, or the first moment after it Mergelane runs. */
export const WEEKLY_REPORT_HOUR = 9

/** A day's date, at local noon. */
export function dayDate(day: string): Date {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year, month - 1, date, 12)
}

/** The day `days` after `day` (before, when negative). */
export function addDays(day: string, days: number): string {
  const date = dayDate(day)
  date.setDate(date.getDate() + days)
  return localDay(date.getTime())
}

/** The Monday of `day`'s week: weeks start on Monday, as ISO weeks do. */
export function weekStart(day: string): string {
  return addDays(day, -((dayDate(day).getDay() + 6) % 7))
}

/** The first day any range reaches back to from `today`: the Monday 11 weeks before this week's. */
export function reportFrom(today: string): string {
  return addDays(weekStart(today), -7 * (REPORT_WEEKS - 1))
}

/** The days a range covers, oldest first, today last. */
export function rangeDays(range: ReportRange, today: string): string[] {
  const first =
    range === '7d' ? addDays(today, -6) : range === '30d' ? addDays(today, -29) : reportFrom(today)
  const days: string[] = []
  for (let day = first; day <= today; day = addDays(day, 1)) days.push(day)
  return days
}

/** One bar of the chart: a day, or a week starting on Monday. */
export interface ReportBar {
  /** Its first day. */
  start: string
  week: boolean
  /** Bytes by network id. */
  bytes: Record<string, number>
  total: number
  savedMs: number
}

/** A network's part of a range, under the name it last had. */
export interface ReportNetwork {
  id: string
  name: string
  kind: NetworkInterfaceKind
  bytes: number
  /** Of everything downloaded in the range, 0 to 1. */
  share: number
}

export interface Report {
  bars: ReportBar[]
  /** The networks that brought anything in the range, the most first. */
  networks: ReportNetwork[]
  total: number
  savedMs: number
  /** The day that brought the most; undefined when nothing came in. */
  busiest?: { day: string; bytes: number }
  /** The fastest merged speed held on any day of the range, bytes a second; 0 when none. */
  peak: number
}

interface Day {
  bytes: Map<string, number>
  savedMs: number
  peak: number
}

/** The report's rows by day, and each network's latest name and kind. */
function byDay(usage: UsageReport): {
  days: Map<string, Day>
  named: Map<string, { name: string; kind: NetworkInterfaceKind }>
} {
  const days = new Map<string, Day>()
  const day = (key: string): Day => {
    let found = days.get(key)
    if (!found) {
      found = { bytes: new Map(), savedMs: 0, peak: 0 }
      days.set(key, found)
    }
    return found
  }
  const named = new Map<string, { name: string; kind: NetworkInterfaceKind; day: string }>()
  for (const row of usage.networks) {
    if (!(row.bytes > 0)) continue
    const counted = day(row.day).bytes
    counted.set(row.networkId, (counted.get(row.networkId) ?? 0) + row.bytes)
    const known = named.get(row.networkId)
    // A renamed network keeps its id: the name it had last is the one shown.
    if (!known || row.day >= known.day) {
      named.set(row.networkId, { name: row.name, kind: row.kind, day: row.day })
    }
  }
  for (const row of usage.days) {
    const counted = day(row.day)
    counted.savedMs += Math.max(0, row.savedMs)
    counted.peak = Math.max(counted.peak, row.peakBytesPerSec)
  }
  return { days, named }
}

/** What `usage` says over `range`, up to and including `today`. Days with nothing are bars of
 * nothing, so the chart always has the range's shape. */
export function buildReport(usage: UsageReport, range: ReportRange, today: string): Report {
  const { days, named } = byDay(usage)
  const covered = rangeDays(range, today)
  const totals = new Map<string, number>()
  let savedMs = 0
  let peak = 0
  let busiest: Report['busiest']
  const dayBars: ReportBar[] = covered.map((start) => {
    const counted = days.get(start)
    const bytes: Record<string, number> = {}
    let total = 0
    for (const [id, value] of counted?.bytes ?? []) {
      bytes[id] = value
      total += value
      totals.set(id, (totals.get(id) ?? 0) + value)
    }
    savedMs += counted?.savedMs ?? 0
    peak = Math.max(peak, counted?.peak ?? 0)
    if (total > 0 && (!busiest || total > busiest.bytes)) busiest = { day: start, bytes: total }
    return { start, week: false, bytes, total, savedMs: counted?.savedMs ?? 0 }
  })
  const bars = range === '12w' ? weeks(dayBars) : dayBars
  const total = [...totals.values()].reduce((sum, value) => sum + value, 0)
  const networks = [...totals]
    .map(([id, bytes]) => ({
      id,
      name: named.get(id)?.name ?? id,
      kind: named.get(id)?.kind ?? 'other',
      bytes,
      share: bytes / total
    }))
    .sort((a, b) => b.bytes - a.bytes || a.id.localeCompare(b.id))
  return { bars, networks, total, savedMs, busiest, peak }
}

/** Days grouped into weeks starting on Monday (the range starts on one). */
function weeks(days: ReportBar[]): ReportBar[] {
  const bars: ReportBar[] = []
  for (let first = 0; first < days.length; first += 7) {
    const bar: ReportBar = { start: days[first].start, week: true, bytes: {}, total: 0, savedMs: 0 }
    for (const day of days.slice(first, first + 7)) {
      for (const [id, value] of Object.entries(day.bytes)) {
        bar.bytes[id] = (bar.bytes[id] ?? 0) + value
      }
      bar.total += day.total
      bar.savedMs += day.savedMs
    }
    bars.push(bar)
  }
  return bars
}

/** "45 s", "12 min", "1 h 12 min", "3 h": time saved, as Reports writes it. */
export function formatSavedTime(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000))
  if (seconds < 60) return `${seconds} s`
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.round((seconds - hours * 3600) / 60)
  if (minutes === 60) return `${hours + 1} h`
  return minutes ? `${hours} h ${minutes} min` : `${hours} h`
}

/** A cell as a spreadsheet reads it, and never as a formula: a name starting =, +, - or @ would be
 * one in Excel and Numbers (OWASP's CSV injection advice), so it starts with ' instead. */
function cell(value: string | number): string {
  let text = String(value)
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

export const REPORT_CSV_HEADER = 'date,network,interface,bytes,saved_seconds'
export const REPORT_CSV_NAME = 'mergelane-report.csv'

/** The CSV export of a range: one row per day and network, the most first, with the day's time
 * saved on its first row. Days with nothing have no rows. `nameOf` gives a network the name every
 * screen shows (a name the user gave it). Lines end CRLF, as RFC 4180 has them. */
export function reportCsv(
  usage: UsageReport,
  range: ReportRange,
  today: string,
  nameOf: (id: string, name: string, kind: NetworkInterfaceKind) => string
): string {
  const { days, named } = byDay(usage)
  const lines = [REPORT_CSV_HEADER]
  for (const day of rangeDays(range, today)) {
    const counted = days.get(day)
    if (!counted) continue
    const rows = [...counted.bytes].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    rows.forEach(([id, bytes], index) => {
      const known = named.get(id) ?? { name: id, kind: 'other' as const }
      const saved = index === 0 ? Math.round(counted.savedMs / 1000) : ''
      lines.push([day, cell(nameOf(id, known.name, known.kind)), cell(id), bytes, saved].join(','))
    })
  }
  return `${lines.join('\r\n')}\r\n`
}

/** The Monday whose summary is due at `now`: this week's, once its 09:00 has passed, unless it was
 * sent already. Null when none is. */
export function weeklyReportDue(now: number, sent: string | undefined): string | null {
  const monday = weekStart(localDay(now))
  const at = dayDate(monday)
  at.setHours(WEEKLY_REPORT_HOUR, 0, 0, 0)
  if (now < at.getTime() || (sent !== undefined && sent >= monday)) return null
  return monday
}

/** The Monday to count as sent when the summary is turned on at `now`: this week's, once its 09:00
 * has passed, so the first summary comes next Monday rather than at once. */
export function weeklyReportSkip(now: number): string | undefined {
  return weeklyReportDue(now, undefined) ?? undefined
}

/** The Monday summary: the week before `monday`, what came in, each network's share and the time
 * merging saved. Null when nothing came in that week: nothing to say. */
export function weeklySummary(
  usage: UsageReport,
  monday: string,
  nameOf: (id: string, name: string, kind: NetworkInterfaceKind) => string
): { title: string; body: string } | null {
  const from = addDays(monday, -7)
  const week: UsageReport = {
    networks: usage.networks.filter((row) => row.day >= from && row.day < monday),
    days: usage.days.filter((row) => row.day >= from && row.day < monday)
  }
  const report = buildReport(week, '7d', addDays(monday, -1))
  if (report.total === 0) return null
  const names = report.networks.map((network) => ({
    ...network,
    name: nameOf(network.id, network.name, network.kind)
  }))
  const shares =
    names.length === 1
      ? `All of it over ${names[0].name}.`
      : `${names.map((network) => `${network.name} ${Math.round(network.share * 100)}%`).join(', ')}.`
  const saved =
    report.savedMs >= 1000 ? ` Merging saved you ${formatSavedTime(report.savedMs)}.` : ''
  return { title: `Last week: ${formatBytes(report.total)} downloaded`, body: `${shares}${saved}` }
}

/** The chart's scale for bars up to `max` bytes: steps of 1, 2 or 5 of a unit (KB, MB, GB, TB, in
 * 1,024s as sizes are), the top just clearing the tallest bar in at most three steps, each labelled
 * as sizes read ("500 MB", "1 GB"). */
export function byteTicks(max: number): { top: number; ticks: { value: number; label: string }[] } {
  const steps: number[] = []
  for (let exponent = 1; exponent <= 4; exponent++) {
    for (const multiple of [1, 2, 5, 10, 20, 50, 100, 200, 500]) {
      steps.push(multiple * 1024 ** exponent)
    }
  }
  const step = steps.find((each) => each * 3 >= max) ?? steps.at(-1)!
  const top = step * Math.max(1, Math.ceil(max / step))
  const ticks: { value: number; label: string }[] = []
  for (let value = 0; value <= top; value += step) {
    ticks.push({ value, label: value === 0 ? '0' : formatBytes(value).replace('.0 ', ' ') })
  }
  return { top, ticks }
}
