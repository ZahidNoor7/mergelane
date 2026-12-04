import type { DownloadState, NetworkInterfaceInfo } from '@shared/types'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NetworkEditPopover } from '../components/NetworkEditPopover'
import { TooltipProvider } from '../components/ui/tooltip'
import { useAppStore } from '../store/useAppStore'
import { NetworksScreen } from './NetworksScreen'

// The limits dialog and system merge have their own tests end to end; here they are stand-ins.
vi.mock('../components/LimitsDialog', () => ({
  LimitsDialog: ({ open, page }: { open: boolean; page: string | null }) =>
    open ? <div role="dialog">Limits {page ?? 'all'}</div> : null
}))
vi.mock('../components/SystemMergeSection', () => ({
  SystemMergeSection: () => <p>System merge switch</p>
}))
// The speed test has its own tests (components/speedTest/speedTest.test.tsx).
vi.mock('../components/speedTest/SpeedTestView', () => ({
  SpeedTestView: () => <p>Speed test view</p>
}))

const MB = 1024 * 1024
/** A megabyte a second, as speeds count it (1,000s; ADR-0071). Sizes keep MB. */
const MBPS = 1_000_000
const NOW = new Date(2026, 10, 11, 15).getTime()

const iface = (
  id: string,
  displayName: string,
  kind: NetworkInterfaceInfo['kind']
): NetworkInterfaceInfo => ({
  id,
  device: id,
  displayName,
  addresses: [],
  kind
})

const network = (id: string, fields: Record<string, unknown> = {}): unknown => ({
  id,
  kind: 'wifi',
  label: id,
  enabled: true,
  status: 'on',
  speedBytesPerSec: 0,
  bytesDownloaded: MB,
  transfer: 'http',
  ...fields
})

const running = {
  id: 'd',
  status: 'downloading',
  kind: 'torrent',
  streams: [],
  peers: [],
  speedHistory: { en0: [MBPS, 2 * MBPS] },
  networks: [
    network('en0', {
      speedBytesPerSec: 2 * MBPS,
      transfer: 'torrent',
      uploadSpeedBytesPerSec: MBPS
    }),
    // Gone from the Mac: it dropped.
    network('en9', { kind: 'ethernet', label: 'Dock' })
  ]
} as unknown as DownloadState

const initial = useAppStore.getState()
const networkUsage = vi.fn(() => Promise.resolve({ en7: 6 * MB } as Record<string, number>))

function show(): void {
  render(
    <TooltipProvider>
      <NetworksScreen />
    </TooltipProvider>
  )
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn()
  }))
  window.mergelane = {
    ...window.mergelane,
    networkUsage,
    updateSettings: vi.fn(() => Promise.resolve())
  } as unknown as typeof window.mergelane
  useAppStore.setState({
    interfaces: [
      iface('en0', 'Wi-Fi', 'wifi'),
      iface('en7', 'iPhone', 'usb'),
      iface('en5', 'Ethernet', 'ethernet')
    ],
    downloads: { d: running },
    networkPreferences: {
      en7: { dataLimit: 5 * MB, speedLimit: 2 * MBPS },
      en5: { off: true }
    },
    networkEvents: []
  })
})

afterEach(() => {
  cleanup()
  useAppStore.setState(initial, true)
  vi.clearAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('NetworksScreen', () => {
  it('lists every network with its type, what it is doing, its limits and speed', async () => {
    show()
    expect(screen.getByRole('heading', { level: 1, name: 'Networks' })).toBeTruthy()
    expect(screen.getByText('3 of 4 connected. New downloads use 2 of them.')).toBeTruthy()
    const rows = within(screen.getByRole('list', { name: 'Networks' })).getAllByRole('listitem')
    expect(rows).toHaveLength(4)
    const [wifi, phone, ethernet, dock] = rows
    expect(wifi.textContent).toContain('Wi-Fi')
    expect(wifi.textContent).toContain('Connected, carrying downloads')
    expect(wifi.textContent).toContain('2.0MB/s')
    expect(within(wifi).getByLabelText('Uploading')).toBeTruthy()
    expect(within(wifi).getByRole('img', { name: /last minute/ })).toBeTruthy()
    expect(phone.textContent).toContain('Tethered over USB')
    // Its data used up: paused, with what it used of its limit.
    await waitFor(() => expect(phone.textContent).toContain('Data limit reached'))
    expect(within(phone).getByRole('group', { name: /limits$/ }).textContent).toContain('Limit')
    expect(ethernet.textContent).toContain('Connected, left out of new downloads')
    expect(dock.textContent).toContain('Dropped. Its downloads moved to the other networks.')
    // A network that's gone has no role to pick.
    expect(within(dock).queryByRole('button', { name: /for downloads/ })).toBeNull()
  })

  it('says combined speed’s honest limits, all four, in the app and not only in the README', () => {
    show()
    const about = within(screen.getByRole('complementary', { name: 'About combined speed' }))
    expect(
      about.getAllByRole('listitem').map((item) => item.firstElementChild?.textContent)
    ).toEqual([
      'One connection always uses one network.',
      'A network that drops breaks the connections on it.',
      'Networks add speed only if they’re separate internet connections.',
      'VPNs come first.'
    ])
    expect(about.getByText(/a video call or a single-connection download won’t/)).toBeTruthy()
    expect(about.getByText(/has to reconnect/)).toBeTruthy()
  })

  it('sets a network’s role for downloads, and opens its limits or all of them', async () => {
    show()
    const user = userEvent.setup()
    // The line's pop-up says its role; Use by default, with what each one does in the menu.
    await user.click(screen.getByRole('button', { name: 'Ethernet for downloads: Use' }))
    const menu = await screen.findByRole('menu')
    expect(menu.textContent).toContain('Ethernet for downloads')
    expect(menu.textContent).toContain('Used only when no network set to Use is connected')
    expect(
      within(menu).getByRole('menuitemradio', { name: /^Use/ }).getAttribute('aria-checked')
    ).toBe('true')
    await user.click(within(menu).getByRole('menuitemradio', { name: /^Standby/ }))
    // Any choice also puts it back in New download's pick.
    expect(useAppStore.getState().networkPreferences['en5']).toEqual({ role: 'standby' })
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
    expect(screen.getByRole('button', { name: 'Ethernet for downloads: Standby' })).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Wi-Fi for downloads: Use' }))
    await user.click(await screen.findByRole('menuitemradio', { name: /^Don’t use/ }))
    expect(useAppStore.getState().networkPreferences['en0']?.role).toBe('never')
    await user.click(screen.getByRole('button', { name: 'Wi-Fi for downloads: Don’t use' }))
    await user.click(await screen.findByRole('menuitemradio', { name: /^Use/ }))
    expect(useAppStore.getState().networkPreferences['en0']?.role).toBeUndefined()

    await user.click(screen.getByRole('button', { name: 'Wi-Fi limits' }))
    expect(screen.getByRole('dialog').textContent).toBe('Limits en0')
    cleanup()
    show()
    await user.click(screen.getByRole('button', { name: 'Speed & data limits' }))
    expect(screen.getByRole('dialog').textContent).toBe('Limits all')
  })

  it('says what each role does on the line, and counts standby networks apart', () => {
    useAppStore.setState({
      downloads: {},
      networkPreferences: { en0: { role: 'standby' }, en7: { role: 'never' } }
    })
    show()
    expect(
      screen.getByText('3 of 3 connected. New downloads use 1 of them, 1 more on standby.')
    ).toBeTruthy()
    const [wifi, phone, ethernet] = within(
      screen.getByRole('list', { name: 'Networks' })
    ).getAllByRole('listitem')
    expect(wifi.textContent).toContain('Standby: used only when no network set to Use is connected')
    expect(phone.textContent).toContain('Connected, not used for downloads')
    expect(ethernet.textContent).toContain('Connected, idle')
  })

  it('a Standby network carrying downloads says so', () => {
    useAppStore.setState({ networkPreferences: { en0: { role: 'standby' } } })
    show()
    const wifi = within(screen.getByRole('list', { name: 'Networks' })).getAllByRole('listitem')[0]
    expect(wifi.textContent).toContain('Standby, carrying downloads')
  })

  it('logs networks that dropped or came back, newest first', () => {
    useAppStore.setState({
      networkEvents: [
        { id: 'en0', osName: 'Wi-Fi', kind: 'wifi', change: 'joined', at: NOW - 600_000, left: 2 },
        {
          id: 'en7',
          osName: 'iPhone',
          kind: 'usb',
          change: 'dropped',
          at: NOW - 120 * 60_000,
          left: 1
        },
        {
          id: 'en7',
          osName: 'iPhone',
          kind: 'usb',
          change: 'recovered',
          at: NOW - 5 * 60_000,
          downForMs: 30_000,
          left: 2
        },
        {
          id: 'en5',
          osName: 'Ethernet',
          kind: 'ethernet',
          change: 'dropped',
          at: NOW - 10_000,
          left: 1
        }
      ]
    })
    show()
    const items = within(screen.getByRole('log')).getAllByRole('listitem')
    expect(items.map((item) => item.textContent)).toEqual([
      'Ethernet en5 droppedjust now',
      'iPhone en7 came back after 30s5 min ago',
      'iPhone en7 dropped2 h ago'
    ])
  })

  it('a drop whose chunks the other networks took over mid-download says how many and how fast', () => {
    useAppStore.setState({
      networkEvents: [
        {
          id: 'en5',
          osName: 'Ethernet',
          kind: 'ethernet',
          change: 'dropped',
          at: NOW - 10_000,
          left: 1,
          handover: { from: 'en5', to: ['en0', 'en9'], chunks: 4, ms: 380, at: NOW - 10_000 }
        }
      ]
    })
    show()
    const [item] = within(screen.getByRole('log')).getAllByRole('listitem')
    expect(item.textContent).toBe(
      'Ethernet en5 dropped. 4 chunks moved to Wi-Fi and Dock in 0.4 s, no pausejust now'
    )
  })

  it('a dropout from before a restart: back while Mergelane was closed, days ago', () => {
    useAppStore.setState({
      networkEvents: [
        {
          id: 'en7',
          osName: 'iPhone',
          kind: 'usb',
          change: 'dropped',
          at: NOW - 3 * 24 * 3600e3,
          left: 1
        },
        {
          id: 'en7',
          osName: 'iPhone',
          kind: 'usb',
          change: 'recovered',
          at: NOW - 30 * 3600e3,
          whileClosed: true,
          left: 2
        }
      ]
    })
    show()
    const items = within(screen.getByRole('log')).getAllByRole('listitem')
    expect(items.map((item) => item.textContent)).toEqual([
      'iPhone en7 came back while Mergelane was closed30 h ago',
      'iPhone en7 dropped3 days ago'
    ])
  })

  it('with no network, says how to get one', () => {
    useAppStore.setState({ interfaces: [], downloads: {} })
    show()
    expect(screen.getByText('No network connected')).toBeTruthy()
    expect(screen.getByText(/Join a Wi-Fi network/)).toBeTruthy()
    expect(screen.getByText('No network has dropped in the last week.')).toBeTruthy()
    expect(screen.getByText('System merge switch')).toBeTruthy()
  })

  it('a network that can’t reach the server says so', () => {
    useAppStore.setState({
      networkPreferences: {},
      downloads: {
        d: {
          ...running,
          kind: 'http',
          networks: [network('en0', { status: 'unreachable' })]
        } as unknown as DownloadState
      }
    })
    show()
    expect(screen.getByText('Connected, but can’t reach the server')).toBeTruthy()
    expect(screen.getByText('3 of 3 connected. New downloads use all of them.')).toBeTruthy()
    expect(screen.getAllByText('Connected, idle')).toHaveLength(2)
  })
})

describe('the speed test', () => {
  it('opens for every network from the toolbar, or for one from its line, in place of the list', async () => {
    const user = userEvent.setup()
    show()
    const rows = within(screen.getByRole('list', { name: 'Networks' })).getAllByRole('listitem')
    // A network that has dropped can't be tested.
    expect(within(rows[3]).queryByRole('button', { name: /speed$/ })).toBeNull()
    await user.click(within(rows[1]).getByRole('button', { name: 'Test iPhone’s speed' }))
    expect(useAppStore.getState().speedTest).toEqual({ open: true, networkId: 'en7' })
    expect(screen.getByText('Speed test view')).toBeTruthy()
    act(() => useAppStore.getState().closeSpeedTest())
    await user.click(screen.getByRole('button', { name: 'Test speed' }))
    expect(useAppStore.getState().speedTest).toEqual({ open: true })
    // Going to another place closes it.
    act(() => useAppStore.getState().setScreen('downloads'))
    expect(useAppStore.getState().speedTest).toEqual({ open: false })
  })
})

describe('the network colour picker', () => {
  it('starts on the theme’s colour, pins a colour, and gives it back', async () => {
    useAppStore.setState({ networkPreferences: {} })
    render(
      <TooltipProvider>
        <NetworkEditPopover interfaceId="en0" interfaceKind="wifi" osName="Wi-Fi" />
      </TooltipProvider>
    )
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Edit Wi-Fi' }))
    const theme = await screen.findByRole('button', { name: 'Theme colour' })
    expect(theme.getAttribute('aria-pressed')).toBe('true')
    await user.click(screen.getByRole('button', { name: 'Violet' }))
    expect(theme.getAttribute('aria-pressed')).toBe('false')
    await user.click(screen.getByRole('button', { name: 'Done' }))
    await waitFor(() =>
      expect(useAppStore.getState().networkPreferences['en0']?.colorId).toBe('violet')
    )

    await user.click(screen.getByRole('button', { name: 'Edit Wi-Fi' }))
    expect(
      (await screen.findByRole('button', { name: 'Violet' })).getAttribute('aria-pressed')
    ).toBe('true')
    await user.click(screen.getByRole('button', { name: 'Theme colour' }))
    await user.click(screen.getByRole('button', { name: 'Done' }))
    await waitFor(() =>
      expect(useAppStore.getState().networkPreferences['en0']?.colorId).toBeUndefined()
    )
    await act(async () => {})
  })

  it('renames a network, sets its proxy, and keeps nothing on Escape', async () => {
    useAppStore.setState({ networkPreferences: {} })
    render(
      <TooltipProvider>
        <NetworkEditPopover interfaceId="en0" interfaceKind="wifi" osName="Wi-Fi" />
      </TooltipProvider>
    )
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Edit Wi-Fi' }))
    await user.clear(await screen.findByRole('textbox', { name: 'Name' }))
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Office')
    await user.click(screen.getByRole('checkbox', { name: 'Enable proxy' }))
    await user.click(screen.getByRole('button', { name: 'SOCKS5' }))
    await user.type(screen.getByRole('textbox', { name: 'Host / IP' }), ' proxy.example ')
    await user.type(screen.getByLabelText(/^User/), ' me ')
    await user.type(screen.getByLabelText(/^Password/), 'secret')
    await user.type(screen.getByLabelText(/^Port/), '99999{Enter}')
    await waitFor(() =>
      expect(useAppStore.getState().networkPreferences['en0']).toMatchObject({
        customName: 'Office',
        proxy: {
          enabled: true,
          type: 'socks5',
          host: 'proxy.example',
          port: 1080,
          username: 'me',
          password: 'secret'
        }
      })
    )

    // Opened again, it shows what was saved; SOCKS4 has no password.
    await user.click(screen.getByRole('button', { name: /^Edit Office/ }))
    expect(
      ((await screen.findByRole('textbox', { name: 'Host / IP' })) as HTMLInputElement).value
    ).toBe('proxy.example')
    await user.click(screen.getByRole('button', { name: 'SOCKS4' }))
    expect((screen.getByLabelText(/^Password/) as HTMLInputElement).disabled).toBe(true)
    await user.type(screen.getByLabelText(/^Port/), '{Backspace}{Backspace}{Backspace}{Backspace}8')
    await user.keyboard('{Escape}')
    expect(useAppStore.getState().networkPreferences['en0']?.proxy?.type).toBe('socks5')

    // Enter in the name, host or username saves and closes.
    for (const field of [/^Name/, /^Host/, /^User/, /^Password/]) {
      await user.click(screen.getByRole('button', { name: /^Edit Office/ }))
      if (field.source === '^Password')
        await user.click(await screen.findByRole('button', { name: 'HTTP' }))
      await user.type(await screen.findByLabelText(field), '{Enter}')
      await waitFor(() => expect(screen.queryByLabelText(/^Host/)).toBeNull())
    }
  })
})
