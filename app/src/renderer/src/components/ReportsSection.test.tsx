import { localDay } from '@shared/networkActivity'
import { addDays, REPORT_CSV_HEADER } from '@shared/reports'
import type { UsageReport } from '@shared/usage'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAppStore } from '../store/useAppStore'
import { ReportsSection } from './ReportsSection'

const MB = 1024 * 1024
const TODAY = localDay(Date.now())
const YESTERDAY = addDays(TODAY, -1)

const REPORT: UsageReport = {
  networks: [
    { day: YESTERDAY, networkId: 'en0', bytes: 300 * MB, name: 'Wi-Fi', kind: 'wifi' },
    { day: YESTERDAY, networkId: 'en7', bytes: 100 * MB, name: 'iPhone USB', kind: 'usb' },
    { day: TODAY, networkId: 'en0', bytes: 50 * MB, name: 'Wi-Fi', kind: 'wifi' },
    // Six weeks ago: in 12 weeks, not in 7 or 30 days.
    { day: addDays(TODAY, -42), networkId: 'en7', bytes: 900 * MB, name: 'iPhone USB', kind: 'usb' }
  ],
  days: [
    { day: YESTERDAY, busyMs: 60_000, savedMs: 72 * 60_000, peakBytesPerSec: 6_000_000 },
    { day: TODAY, busyMs: 1000, savedMs: 0, peakBytesPerSec: 0 },
    { day: addDays(TODAY, -42), busyMs: 1000, savedMs: 0, peakBytesPerSec: 0 }
  ]
}

describe('ReportsSection', () => {
  let reply: UsageReport
  const usageReport = vi.fn<(from: string) => Promise<UsageReport>>(() => Promise.resolve(reply))
  const saveReportCsv = vi.fn<(csv: string) => Promise<{ fileName: string } | null>>(() =>
    Promise.resolve({ fileName: 'mergelane-report.csv' })
  )
  const updateSettings = vi.fn(() => Promise.resolve())
  let ticks: Array<() => void> = []

  beforeEach(() => {
    reply = REPORT
    ticks = []
    vi.stubGlobal('setInterval', (callback: () => void) => {
      ticks.push(callback)
      return 1
    })
    vi.stubGlobal('clearInterval', vi.fn())
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    }))
    window.mergelane = {
      ...window.mergelane,
      usageReport,
      saveReportCsv,
      updateSettings
    } as unknown as typeof window.mergelane
    useAppStore.setState({ weeklyReport: false })
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  const stat = (label: string): string =>
    screen.getByText(label, { selector: 'dt' }).nextElementSibling!.textContent!

  it('says the last 7 days: time saved, downloaded, busiest day, fastest, each network’s share', async () => {
    render(<ReportsSection />)
    await act(async () => {})
    // Asks for every day the longest range reaches.
    expect(usageReport.mock.calls[0][0] <= addDays(TODAY, -77)).toBe(true)
    expect(stat('Merging saved you')).toBe('1 h 12 min')
    expect(stat('Downloaded')).toBe('450.0 MB')
    expect(stat('Busiest day')).toBe('400.0 MB')
    expect(stat('Fastest merged speed')).toBe('6.0 MB/s')
    const shares = within(screen.getByRole('list', { name: 'Share by network' }))
    expect(shares.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Wi-Fi78%',
      'iPhone USB22%'
    ])
    expect(document.querySelectorAll('[data-report-bar]')).toHaveLength(7)
    // Networks not connected now still get a colour each.
    const swatches = shares
      .getAllByRole('listitem')
      .map((item) => (item.firstElementChild as HTMLElement).style.background)
    expect(new Set(swatches).size).toBe(2)
  })

  it('switches to 30 days and to 12 weeks', async () => {
    render(<ReportsSection />)
    await act(async () => {})
    fireEvent.click(screen.getByRole('button', { name: '30 days' }))
    expect(document.querySelectorAll('[data-report-bar]')).toHaveLength(30)
    expect(stat('Downloaded')).toBe('450.0 MB')
    fireEvent.click(screen.getByRole('button', { name: '12 weeks' }))
    expect(document.querySelectorAll('[data-report-bar]')).toHaveLength(12)
    expect(stat('Downloaded')).toBe('1.3 GB')
    expect(screen.getByRole('img', { name: /Downloaded per week/ })).toBeTruthy()
  })

  it('reads each bar with the arrow keys, and Escape puts it away', async () => {
    render(<ReportsSection />)
    await act(async () => {})
    const chart = screen.getByRole('img', { name: /Downloaded per day/ })
    // From the right: today, then yesterday.
    fireEvent.keyDown(chart, { key: 'ArrowLeft' })
    let tooltip = document.querySelector('[data-report-tooltip]')!
    expect(tooltip.textContent).toContain('Total50.0 MB')
    fireEvent.keyDown(chart, { key: 'ArrowLeft' })
    tooltip = document.querySelector('[data-report-tooltip]')!
    expect(tooltip.textContent).toContain('Wi-Fi300.0 MB')
    expect(tooltip.textContent).toContain('iPhone USB100.0 MB')
    expect(tooltip.textContent).toContain('Saved by merging1 h 12 min')
    expect(document.querySelector('[aria-live="polite"]')!.textContent).toMatch(
      /: 400\.0 MB, Wi-Fi 300\.0 MB, iPhone USB 100\.0 MB, saved by merging 1 h 12 min\.$/
    )
    fireEvent.keyDown(chart, { key: 'ArrowRight' })
    fireEvent.keyDown(chart, { key: 'ArrowRight' })
    expect(document.querySelector('[data-report-tooltip]')!.textContent).toContain('Total50.0 MB')
    fireEvent.keyDown(chart, { key: 'Escape' })
    expect(document.querySelector('[data-report-tooltip]')).toBeNull()
    // From the left, the first day; other keys do nothing.
    fireEvent.keyDown(chart, { key: 'ArrowRight' })
    fireEvent.keyDown(chart, { key: 'Enter' })
    expect(document.querySelector('[data-report-tooltip]')!.textContent).toContain('Total0 B')
    fireEvent.blur(chart)
    expect(document.querySelector('[data-report-tooltip]')).toBeNull()
  })

  it('shows a bar under the pointer, and dims the rest', async () => {
    render(<ReportsSection />)
    await act(async () => {})
    const bars = document.querySelectorAll<HTMLElement>('[data-report-bar]')
    fireEvent.pointerEnter(bars[5])
    expect(bars[0].style.opacity).toBe('0.45')
    expect(bars[5].style.opacity).toBe('1')
    expect(document.querySelector('[data-report-tooltip]')!.textContent).toContain('400.0 MB')
    fireEvent.pointerLeave(screen.getByRole('img', { name: /Downloaded per day/ }))
    expect(document.querySelector('[data-report-tooltip]')).toBeNull()
  })

  it('says when nothing came in, and reads again each minute', async () => {
    reply = { networks: [], days: [] }
    render(<ReportsSection />)
    await act(async () => {})
    expect(screen.getByText('Nothing downloaded in these 7 days yet.')).toBeTruthy()
    expect(stat('Busiest day')).toBe('—')
    expect(stat('Fastest merged speed')).toBe('—')
    expect(screen.queryByRole('list', { name: 'Share by network' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '12 weeks' }))
    expect(screen.getByText('Nothing downloaded in these 12 weeks yet.')).toBeTruthy()
    reply = REPORT
    await act(async () => ticks.forEach((tick) => tick()))
    expect(screen.queryByText(/Nothing downloaded/)).toBeNull()
    // A failed read leaves the last one shown.
    usageReport.mockImplementationOnce(() => Promise.reject(new Error('gone')))
    await act(async () => ticks.forEach((tick) => tick()))
    expect(stat('Downloaded')).toBe('1.3 GB')
  })

  it('exports the range as CSV, and says where it went or why it couldn’t', async () => {
    render(<ReportsSection />)
    await act(async () => {})
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Export CSV…' })))
    const csv = saveReportCsv.mock.calls[0][0]
    expect(csv.startsWith(`${REPORT_CSV_HEADER}\r\n`)).toBe(true)
    expect(csv).toContain(`${YESTERDAY},Wi-Fi,en0,${300 * MB},4320\r\n`)
    // The 7 days only: not six weeks ago.
    expect(csv).not.toContain(addDays(TODAY, -42))
    expect(screen.getByText('Exported mergelane-report.csv.')).toBeTruthy()
    // Cancelled: nothing said.
    saveReportCsv.mockImplementationOnce(() => Promise.resolve(null))
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Export CSV…' })))
    expect(screen.queryByText(/Exported/)).toBeNull()
    saveReportCsv.mockImplementationOnce(() =>
      Promise.reject(
        new Error(
          "Error invoking remote method 'saveReportCsv': Error: The report couldn’t be saved there. Choose another folder."
        )
      )
    )
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Export CSV…' })))
    expect(
      screen.getByText('The report couldn’t be saved there. Choose another folder.').className
    ).toContain('text-destructive')
  })

  it('turns the Monday summary on and off, and keeps the choice', async () => {
    render(<ReportsSection />)
    await act(async () => {})
    const toggle = screen.getByRole('switch', { name: 'A summary every Monday morning' })
    fireEvent.click(toggle)
    expect(useAppStore.getState().weeklyReport).toBe(true)
    expect(updateSettings).toHaveBeenLastCalledWith({ weeklyReport: true })
    fireEvent.click(toggle)
    expect(updateSettings).toHaveBeenLastCalledWith({ weeklyReport: undefined })
  })
})
