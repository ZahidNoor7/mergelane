import { Notification } from 'electron'
import { addDays, weeklyReportDue, weeklyReportSkip, weeklySummary } from '../shared/reports'
import type { AppSettings } from '../shared/types'
import type { UsageReport } from '../shared/usage'
import { loadSettings, saveSettings } from './settings'
import { testKnobs, testRecord } from './testKnobs'

// Reports' "A summary every Monday morning" (docs/plans/2026-11-new-features-plan.md, feature 8;
// ADR-0084): at the first moment after Monday 09:00 that Mergelane runs, once a week, a
// notification with last week's total, each network's share and the time merging saved. Checked at
// launch and once a minute, so a Monday the app wasn't running is caught at the next launch that
// week. Clicking it opens the Dashboard, where Reports is.

const CHECK_MS = 60_000

export interface WeeklyReportHost {
  /** Every day of usage from `from` ('YYYY-MM-DD'): main/store/usageStore.ts. */
  report: (from: string) => UsageReport
  showDashboard: () => void
}

/** A network's name as every screen shows it: the one the user gave it, else the system's. */
const nameIn =
  (settings: AppSettings) =>
  (id: string, name: string): string =>
    settings.networkPreferences?.[id]?.customName?.trim() || name

export class WeeklyReporter {
  private timer: NodeJS.Timeout | null = null
  private checking: Promise<void> = Promise.resolve()

  constructor(
    private readonly host: WeeklyReportHost,
    private readonly now: () => number = () => testKnobs.reportNow ?? Date.now()
  ) {}

  start(): void {
    this.timer = setInterval(() => void this.check(), CHECK_MS)
    this.timer.unref()
    void this.check()
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  /** The settings were saved. Turned on after this Monday's 09:00, the first summary waits for next
   * Monday, rather than arriving at once about a week the user never asked about. */
  async settingsChanged(before: AppSettings, after: AppSettings): Promise<void> {
    if (after.weeklyReport === true && before.weeklyReport !== true) {
      const skip = weeklyReportSkip(this.now())
      if (skip && !(after.weeklyReportSent && after.weeklyReportSent >= skip)) {
        await saveSettings({ weeklyReportSent: skip })
      }
    }
    await this.check()
  }

  /** Sends the summary if one is due. One check at a time, so two never send the same week. */
  check(): Promise<void> {
    this.checking = this.checking
      .then(() => this.checkNow())
      .catch((error) => console.error('[mergelane] weekly summary failed', error))
    return this.checking
  }

  private async checkNow(): Promise<void> {
    const settings = await loadSettings()
    if (settings.weeklyReport !== true) return
    const monday = weeklyReportDue(this.now(), settings.weeklyReportSent)
    if (!monday) return
    // Counted as sent before it is shown: a crash in between loses one summary, never sends two.
    await saveSettings({ weeklyReportSent: monday })
    const summary = weeklySummary(this.host.report(addDays(monday, -7)), monday, nameIn(settings))
    if (summary) this.notify(summary.title, summary.body)
  }

  private notify(title: string, body: string): void {
    // A test run never shows one on the Mac: it keeps what it would show, for the test to read.
    if (testKnobs.userDataDir) {
      testRecord('notifications', { title, body })
      return
    }
    if (!Notification.isSupported()) return
    const notification = new Notification({ title, body })
    notification.on('click', () => this.host.showDashboard())
    notification.on('failed', (_event, error) =>
      console.error('[mergelane] notification failed', error)
    )
    notification.show()
  }
}
