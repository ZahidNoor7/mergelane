import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { localDay } from '../src/shared/networkActivity'
import { REPORT_CSV_HEADER } from '../src/shared/reports'
import { formatBytes } from '../src/shared/speedText'
import { BLOCK, expect, LAN_ADDRESS, test, type MergelaneApp } from './fixtures'

// Reports (docs/plans/2026-11-new-features-plan.md, feature 8; ADR-0084): the Dashboard's section
// read from the daily usage mergelane.db keeps, its CSV export, and the Monday summary.

const MB = 1024 * 1024

interface Recorded {
  notifications?: Array<{ title: string; body: string }>
}

const notifications = async (mergelane: MergelaneApp): Promise<Recorded['notifications']> =>
  (
    await mergelane.evaluateMain(
      () => ((globalThis as Record<string, unknown>).__mergelaneTest ?? {}) as Recorded,
      null
    )
  ).notifications ?? []

const settings = async (mergelane: MergelaneApp): Promise<Record<string, unknown>> =>
  JSON.parse(await readFile(join(mergelane.dirs.userData, 'app-settings.json'), 'utf8'))

/** A local time, as the Monday summary reads its clock. */
const local = (year: number, month: number, day: number, hour: number): string =>
  String(new Date(year, month - 1, day, hour).getTime())

test.describe('reports', () => {
  test('a download shows in Reports by network, each bar reads out, and the range exports as CSV', async ({
    mergelane,
    serve
  }) => {
    // Slow enough per connection that every network gets some of it.
    const origin = await serve({ size: 24 * BLOCK, bytesPerSecond: 512 * 1024 })
    await mergelane.start(origin.url('/files/reported.bin'), origin.sha256, {
      networks: LAN_ADDRESS ? ['a', 'b'] : ['a'],
      connections: 2
    })
    const done = await mergelane.waitForHttpStatus('completed', 30_000)
    const carried = done.networks.filter((network) => network.bytesDownloaded > 0)

    const page = mergelane.page
    await page.getByRole('button', { name: 'Dashboard', exact: true }).click()
    const reports = page.getByRole('region', { name: 'Reports' })
    // Everything received counts, a retried piece too: at least the file.
    const day = localDay(Date.now())
    const counted = await mergelane.api.usageReport(day)
    const total = counted.networks
      .filter((row) => row.day === day)
      .reduce((sum, row) => sum + row.bytes, 0)
    expect(total).toBeGreaterThanOrEqual(24 * BLOCK)
    await expect(reports.locator('dt:text-is("Downloaded") + dd')).toHaveText(formatBytes(total))
    const shares = reports.getByRole('list', { name: 'Share by network' }).getByRole('listitem')
    await expect(shares).toHaveCount(carried.length)

    const chart = reports.getByRole('img', { name: /Downloaded per day/ })
    await chart.focus()
    await page.keyboard.press('ArrowLeft')
    const tooltip = reports.locator('[data-report-tooltip]')
    await expect(tooltip).toContainText(`Total${formatBytes(total)}`)
    await expect(tooltip).toContainText('Saved by merging')
    await page.keyboard.press('Escape')
    await expect(tooltip).toHaveCount(0)

    await reports.getByRole('button', { name: '12 weeks' }).click()
    await expect(reports.locator('[data-report-bar]')).toHaveCount(12)

    // Written where the test says, never to the real Downloads folder.
    const target = join(mergelane.dirs.dest, '..', 'report.csv')
    await mergelane.evaluateMain((_electron, path) => {
      process.env.MERGELANE_E2E_REPORT_CSV = path
    }, target)
    await reports.getByRole('button', { name: 'Export CSV…' }).click()
    await expect(reports.getByText('Exported report.csv.')).toBeVisible()
    const lines = (await readFile(target, 'utf8')).split('\r\n')
    expect(lines[0]).toBe(REPORT_CSV_HEADER)
    const rows = lines.slice(1, -1).map((line) => line.split(','))
    expect(rows.map((row) => row[2]).sort()).toEqual(carried.map((network) => network.id).sort())
    expect(rows.every((row) => row[0] === day)).toBe(true)
    expect(rows.reduce((sum, row) => sum + Number(row[3]), 0)).toBe(total)
  })

  test('the Monday summary: from the next Monday once turned on, once a week, at the next launch', async ({
    mergelane
  }) => {
    // Thursday 3 December 2026, after Monday's 09:00: turned on now, the first is next Monday's.
    await mergelane.relaunch({ MERGELANE_E2E_REPORT_NOW: local(2026, 12, 3, 12) })
    const page = mergelane.page
    await page.getByRole('button', { name: 'Dashboard', exact: true }).click()
    const reports = page.getByRole('region', { name: 'Reports' })
    await reports.getByRole('switch', { name: 'A summary every Monday morning' }).click()
    await expect
      .poll(async () => {
        const saved = await settings(mergelane)
        return [saved.weeklyReport, saved.weeklyReportSent]
      })
      .toEqual([true, '2026-11-30'])
    expect(await notifications(mergelane)).toEqual([])

    // That week's usage, as if downloaded then: Wi-Fi 600 MB, the iPhone 400 MB, 72 minutes saved.
    await mergelane.quit()
    const db = new DatabaseSync(join(mergelane.dirs.userData, 'mergelane.db'))
    try {
      const day = db.prepare(
        'INSERT INTO usage_days (day, network_id, network_name, kind, bytes) VALUES (?, ?, ?, ?, ?)'
      )
      day.run('2026-12-01', 'en0', 'Wi-Fi', 'wifi', 600 * MB)
      day.run('2026-12-05', 'en7', 'iPhone USB', 'usb', 400 * MB)
      db.prepare(
        'INSERT INTO usage_saved (day, busy_ms, saved_ms, peak_bytes_per_sec) VALUES (?, ?, ?, ?)'
      ).run('2026-12-05', 3_600_000, 72 * 60_000, 0)
    } finally {
      db.close()
    }

    // Not running on Monday morning: Tuesday's launch sends it.
    await mergelane.relaunch({ MERGELANE_E2E_REPORT_NOW: local(2026, 12, 8, 8) })
    await expect
      .poll(() => notifications(mergelane))
      .toEqual([
        {
          title: 'Last week: 1000.0 MB downloaded',
          body: 'Wi-Fi 60%, iPhone USB 40%. Merging saved you 1 h 12 min.'
        }
      ])
    expect((await settings(mergelane)).weeklyReportSent).toBe('2026-12-07')

    // Sent: not again that week.
    await mergelane.relaunch({ MERGELANE_E2E_REPORT_NOW: local(2026, 12, 9, 10) })
    await mergelane.page.getByRole('button', { name: 'Dashboard', exact: true }).click()
    await expect(
      mergelane.page.getByRole('switch', { name: 'A summary every Monday morning' })
    ).toBeChecked()
    expect(await notifications(mergelane)).toEqual([])
  })
})
