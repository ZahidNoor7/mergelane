// Runs before every Vitest file (vitest.config.ts). Two jobs:
// 1. Testing Library's cleanup after each test. Its automatic cleanup needs Vitest's globals, which
//    are off here, so it is called by hand, as Testing Library's setup docs show.
// 2. A stand-in for the preload bridge. Renderer modules read window.mergelane when they load
//    (theme.ts's platform, the store's initial state), before any test can set it up. Tests that
//    call one of its methods add that method themselves, so a missing one fails loudly.
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'
import { DEFAULT_CAPTURE_RULES } from '@shared/captureRules'
import { DEFAULT_ROUTING, type InitialState } from '@shared/types'

const initialState: InitialState = {
  homeDir: '/Users/test',
  downloadsDir: '/Users/test/Downloads',
  themeSource: 'light',
  appearanceTheme: 'porcelain',
  networkPreferences: {},
  downloadsAtOnce: 3,
  slowMode: false,
  slowModeSpeed: 2_000_000,
  speedUnit: 'bytes',
  glassLook: 'clear',
  solidGlass: false,
  menuBarSpeed: true,
  menuBarSpeedText: 'auto',
  notifyWhenDone: true,
  offerCopiedLinks: false,
  catchFreshLinks: true,
  keepAwake: true,
  weeklyReport: false,
  afterQueue: 'nothing',
  historyKeep: 'forever',
  duplicateCheck: 'both',
  captureRules: DEFAULT_CAPTURE_RULES,
  routing: DEFAULT_ROUTING
}

Object.defineProperty(window, 'mergelane', {
  configurable: true,
  writable: true,
  value: { platform: 'darwin', initialState }
})

afterEach(() => {
  cleanup()
})
