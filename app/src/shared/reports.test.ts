import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  addDays,
  byteTicks,
  buildReport,
  dayDate,
  formatSavedTime,
  rangeDays,
  REPORT_CSV_HEADER,
  reportCsv,
  reportFrom,
  weeklyReportDue,
  weeklyReportSkip,
  weeklySummary,
  weekStart
} from './reports'
import type { UsageReport } from './usage'

// London has daylight saving: its clocks went forward on 2026-03-29 and back on 2026-10-25, so the
// days either side are 23 and 25 hours long. Set before any date is made, put back after.
const zone = process.env.TZ
beforeAll(() => {
  process.env.TZ = 'Europe/London'
})
afterAll(() => {
  process.env.TZ = zone
})

const MB = 1024 * 1024
const at = (day: string, hour: number, minute = 0): number => {
  const date = dayDate(day)
  date.setHours(hour, minute, 0, 0)
  return date.getTime()
}
const plain = (_id: string, name: string): string => name

function usage(
  rows: [day: string, id: string, bytes: number, name?: string][],
  days: [day: string, savedMs: number, peak?: number][] = []
): UsageReport {
  return {
    networks: rows.map(([day, networkId, bytes, name]) => ({
      day,
      networkId,
      bytes,
      name: name ?? (networkId === 'en0' ? 'Wi-Fi' : 'iPhone USB'),
      kind: networkId === 'en0' ? 'wifi' : 'usb'
    })),
    days: days.map(([day, savedMs, peak]) => ({
      day,
      busyMs: savedMs,
      savedMs,
      peakBytesPerSec: peak ?? 0
    }))
  }
}

describe('days', () => {
  it('adds days across the months, the year and both daylight saving changes', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29')
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30')
    expect(addDays('2026-10-25', 1)).toBe('2026-10-26')
    expect(addDays('2026-10-26', -1)).toBe('2026-10-25')
  })

  it('starts weeks on Monday', () => {
    // 2026-12-03 is a Thursday; 2026-12-06 a Sunday; 2026-11-30 a Monday.
    expect(weekStart('2026-12-03')).toBe('2026-11-30')
    expect(weekStart('2026-12-06')).toBe('2026-11-30')
    expect(weekStart('2026-11-30')).toBe('2026-11-30')
    expect(weekStart('2027-01-01')).toBe('2026-12-28')
  })

  it('covers 7 days, 30 days, or 12 weeks from a Monday, today last', () => {
    expect(rangeDays('7d', '2026-12-03')).toEqual([
      '2026-11-27',
      '2026-11-28',
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03'
    ])
    const month = rangeDays('30d', '2026-03-30')
    expect(month).toHaveLength(30)
    expect(month[0]).toBe('2026-03-01')
    expect(reportFrom('2026-12-03')).toBe('2026-09-14')
    const weeks = rangeDays('12w', '2026-12-03')
    expect(weeks[0]).toBe('2026-09-14')
    expect(weeks.at(-1)).toBe('2026-12-03')
    // 11 whole weeks, and this one up to Thursday; the autumn change in between is one day.
    expect(weeks).toHaveLength(81)
  })
})

describe('buildReport', () => {
  it('fills days with nothing, stacks each network, and adds up the range', () => {
    const report = buildReport(
      usage(
        [
          ['2026-12-01', 'en0', 300 * MB],
          ['2026-12-01', 'en7', 100 * MB],
          ['2026-12-03', 'en0', 50 * MB],
          // Before the range: left out.
          ['2026-11-20', 'en0', 999 * MB]
        ],
        [
          ['2026-12-01', 90_000, 5 * MB],
          ['2026-12-03', 0, 7 * MB],
          ['2026-11-20', 1_000_000, 50 * MB]
        ]
      ),
      '7d',
      '2026-12-03'
    )
    expect(report.bars.map((bar) => bar.start)).toEqual(rangeDays('7d', '2026-12-03'))
    expect(report.bars[4]).toEqual({
      start: '2026-12-01',
      week: false,
      bytes: { en0: 300 * MB, en7: 100 * MB },
      total: 400 * MB,
      savedMs: 90_000
    })
    expect(report.bars[0]).toEqual({
      start: '2026-11-27',
      week: false,
      bytes: {},
      total: 0,
      savedMs: 0
    })
    expect(report.total).toBe(450 * MB)
    expect(report.savedMs).toBe(90_000)
    expect(report.peak).toBe(7 * MB)
    expect(report.busiest).toEqual({ day: '2026-12-01', bytes: 400 * MB })
    expect(report.networks).toEqual([
      { id: 'en0', name: 'Wi-Fi', kind: 'wifi', bytes: 350 * MB, share: 350 / 450 },
      { id: 'en7', name: 'iPhone USB', kind: 'usb', bytes: 100 * MB, share: 100 / 450 }
    ])
  })

  it('is empty when nothing came in', () => {
    const report = buildReport(usage([]), '30d', '2026-12-03')
    expect(report.bars).toHaveLength(30)
    expect(report.total).toBe(0)
    expect(report.networks).toEqual([])
    expect(report.busiest).toBeUndefined()
    expect(report.peak).toBe(0)
  })

  it('groups 12 weeks by Monday, the busiest still a day', () => {
    const report = buildReport(
      usage(
        [
          ['2026-09-14', 'en0', 10],
          ['2026-09-20', 'en7', 20],
          ['2026-09-21', 'en0', 5],
          ['2026-10-25', 'en0', 7],
          ['2026-12-03', 'en0', 1],
          ['2026-12-03', 'en7', 2]
        ],
        [['2026-09-20', 4000]]
      ),
      '12w',
      '2026-12-03'
    )
    expect(report.bars).toHaveLength(12)
    expect(report.bars.every((bar) => bar.week)).toBe(true)
    expect(report.bars[0]).toEqual({
      start: '2026-09-14',
      week: true,
      bytes: { en0: 10, en7: 20 },
      total: 30,
      savedMs: 4000
    })
    expect(report.bars[1].start).toBe('2026-09-21')
    // The week with the 25-hour Sunday.
    expect(report.bars[5]).toMatchObject({ start: '2026-10-19', total: 7 })
    expect(report.bars[11]).toMatchObject({ start: '2026-11-30', total: 3 })
    expect(report.busiest).toEqual({ day: '2026-09-20', bytes: 20 })
  })

  it('names a network as it was last named, and skips rows of nothing', () => {
    const report = buildReport(
      usage([
        ['2026-12-02', 'en0', 10, 'Old name'],
        ['2026-12-03', 'en0', 10, 'New name'],
        ['2026-12-01', 'en0', 10, 'Older name'],
        ['2026-12-03', 'en7', 0]
      ]),
      '7d',
      '2026-12-03'
    )
    expect(report.networks).toEqual([
      { id: 'en0', name: 'New name', kind: 'wifi', bytes: 30, share: 1 }
    ])
  })

  it('puts networks with the same bytes in id order', () => {
    const report = buildReport(
      usage([
        ['2026-12-03', 'en7', 10],
        ['2026-12-03', 'en0', 10]
      ]),
      '7d',
      '2026-12-03'
    )
    expect(report.networks.map((network) => network.id)).toEqual(['en0', 'en7'])
  })

  it('never counts a negative time saved', () => {
    const report = buildReport(usage([], [['2026-12-03', -500]]), '7d', '2026-12-03')
    expect(report.savedMs).toBe(0)
  })
})

describe('formatSavedTime', () => {
  it('reads in seconds, minutes, then hours and minutes', () => {
    expect(formatSavedTime(0)).toBe('0 s')
    expect(formatSavedTime(-5)).toBe('0 s')
    expect(formatSavedTime(45_400)).toBe('45 s')
    expect(formatSavedTime(59_600)).toBe('1 min')
    expect(formatSavedTime(12 * 60_000)).toBe('12 min')
    expect(formatSavedTime(72 * 60_000)).toBe('1 h 12 min')
    expect(formatSavedTime(3 * 3_600_000)).toBe('3 h')
    // 1 h 59 min 40 s rounds to 2 h, never "1 h 60 min".
    expect(formatSavedTime(7_180_000)).toBe('2 h')
  })
})

describe('reportCsv', () => {
  it('writes a row per day and network, the most first, with the day’s time saved once', () => {
    const csv = reportCsv(
      usage(
        [
          ['2026-12-01', 'en7', 100],
          ['2026-12-01', 'en0', 300],
          ['2026-12-03', 'en0', 50],
          ['2026-11-01', 'en0', 1]
        ],
        [
          ['2026-12-01', 90_400],
          ['2026-12-03', 0]
        ]
      ),
      '7d',
      '2026-12-03',
      (id, name) => (id === 'en0' ? 'Home Wi-Fi' : name)
    )
    expect(csv).toBe(
      [
        REPORT_CSV_HEADER,
        '2026-12-01,Home Wi-Fi,en0,300,90',
        '2026-12-01,iPhone USB,en7,100,',
        '2026-12-03,Home Wi-Fi,en0,50,0',
        ''
      ].join('\r\n')
    )
  })

  it('quotes what needs quoting and never writes a formula', () => {
    const csv = reportCsv(
      usage([
        ['2026-12-03', 'en0', 3, 'Office, "fast"'],
        ['2026-12-03', 'en7', 2, '=HYPERLINK("x")'],
        ['2026-12-03', 'en9', 1, '-1+2']
      ]),
      '7d',
      '2026-12-03',
      plain
    )
    expect(csv.split('\r\n').slice(1, 4)).toEqual([
      '2026-12-03,"Office, ""fast""",en0,3,0',
      `2026-12-03,"'=HYPERLINK(""x"")",en7,2,`,
      "2026-12-03,'-1+2,en9,1,"
    ])
  })

  it('is the header alone when nothing came in', () => {
    expect(reportCsv(usage([]), '12w', '2026-12-03', plain)).toBe(`${REPORT_CSV_HEADER}\r\n`)
  })
})

describe('the Monday summary', () => {
  it('is due from Monday 09:00 until it is sent, all week', () => {
    expect(weeklyReportDue(at('2026-11-30', 8, 59), undefined)).toBeNull()
    expect(weeklyReportDue(at('2026-11-30', 9), undefined)).toBe('2026-11-30')
    // Not running on Monday: the next launch that week sends it.
    expect(weeklyReportDue(at('2026-12-03', 14), '2026-11-23')).toBe('2026-11-30')
    expect(weeklyReportDue(at('2026-12-06', 23), '2026-11-30')).toBeNull()
    // A week sent ahead (the clock went back) waits for its own Monday.
    expect(weeklyReportDue(at('2026-11-30', 10), '2026-12-07')).toBeNull()
    // Monday 09:00 on the day the clocks go back is still 09:00 local.
    expect(weeklyReportDue(at('2026-10-26', 9), undefined)).toBe('2026-10-26')
  })

  it('turned on after Monday 09:00, starts next week; before it, this one', () => {
    expect(weeklyReportSkip(at('2026-12-03', 12))).toBe('2026-11-30')
    expect(weeklyReportSkip(at('2026-11-30', 8))).toBeUndefined()
  })

  it('says last week’s total, each network’s share and the time saved', () => {
    const report = usage(
      [
        ['2026-11-23', 'en0', 600 * MB],
        ['2026-11-29', 'en7', 400 * MB],
        // This week and the week before last: not in it.
        ['2026-11-30', 'en0', 999 * MB],
        ['2026-11-22', 'en7', 999 * MB]
      ],
      [
        ['2026-11-23', 30 * 60_000],
        ['2026-11-29', 42 * 60_000],
        ['2026-11-30', 999_999]
      ]
    )
    expect(
      weeklySummary(report, '2026-11-30', (id, name) => (id === 'en7' ? 'Phone' : name))
    ).toEqual({
      title: 'Last week: 1000.0 MB downloaded',
      body: 'Wi-Fi 60%, Phone 40%. Merging saved you 1 h 12 min.'
    })
  })

  it('names the one network, and leaves out a time saved of nothing', () => {
    expect(weeklySummary(usage([['2026-11-24', 'en0', 2 * MB]]), '2026-11-30', plain)).toEqual({
      title: 'Last week: 2.0 MB downloaded',
      body: 'All of it over Wi-Fi.'
    })
  })

  it('is nothing when nothing came in', () => {
    expect(weeklySummary(usage([['2026-11-30', 'en0', 5]]), '2026-11-30', plain)).toBeNull()
  })
})

describe('byteTicks', () => {
  it('steps in 1, 2 or 5 of a unit, the top just clearing the tallest bar', () => {
    expect(byteTicks(0)).toEqual({
      top: 1024,
      ticks: [
        { value: 0, label: '0' },
        { value: 1024, label: '1 KB' }
      ]
    })
    const gigabytes = byteTicks(2.6 * 1024 ** 3)
    expect(gigabytes.top).toBe(3 * 1024 ** 3)
    expect(gigabytes.ticks.map((tick) => tick.label)).toEqual(['0', '1 GB', '2 GB', '3 GB'])
    const megabytes = byteTicks(700 * MB)
    expect(megabytes.ticks.map((tick) => tick.label)).toEqual(['0', '500 MB', '1000 MB'])
  })

  it('tops out at the largest step', () => {
    const huge = byteTicks(1e16)
    expect(huge.ticks.at(1)?.value).toBe(500 * 1024 ** 4)
    expect(huge.top).toBeGreaterThanOrEqual(1e16)
  })
})
