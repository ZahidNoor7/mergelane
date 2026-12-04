import { dirname as __dn } from 'node:path'
import { fileURLToPath as __f2p } from 'node:url'
const __dirname = __dn(__f2p(import.meta.url))
// The capture rig: launches the real Mergelane window with three demo networks, a demo helper and
// seeded settings, hands it demo downloads through the same channel the main process uses, and
// saves screenshots at 2x. Uses only the development build's test switches (app/src/main/testKnobs.ts):
// no root, no routes, no internet, and nothing written outside the scratch folders it is given.

import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import type { DownloadUpdate } from '../../app/src/shared/types'
import { activity, finished, INTERFACES_ENV, NETWORKS, speedTests } from './demo'
import type { DemoDaemon } from './demoDaemon'

/** The checkout whose built app (app/out) and Electron are used. Defaults to the main checkout next
 * to this worktree, which has node_modules installed. */
export const APP_DIR = resolve(
  process.env.MERGELANE_APP_DIR ?? join(__dirname, '../../../mergelane/app')
)

export const OUT_DIR = resolve(__dirname, '../public/captures')

export interface LaunchOptions {
  scratch: string
  theme?: string
  mode?: 'dark' | 'light'
  daemon: DemoDaemon
  width?: number
  height?: number
  extraSettings?: Record<string, unknown>
  rendererPlatform?: 'win32'
}

export interface Rig {
  app: ElectronApplication
  page: Page
  dest: string
  close: () => Promise<void>
}

export async function launch(options: LaunchOptions): Promise<Rig> {
  const userData = join(options.scratch, `userdata-${options.theme ?? 'porcelain'}-${options.mode ?? 'dark'}`)
  // A home folder of its own, so paths read "~/Downloads" as on a real Mac, without touching the real one.
  const home = join(options.scratch, 'home')
  const dest = join(home, 'Downloads')
  const apps = join(options.scratch, 'Applications')
  for (const browser of ['Google Chrome.app', 'Microsoft Edge.app', 'Firefox.app'])
    mkdirSync(join(apps, browser), { recursive: true })
  rmSync(userData, { recursive: true, force: true })
  mkdirSync(userData, { recursive: true })
  mkdirSync(join(dest, 'Mergelane Extension'), { recursive: true })
  const now = Date.now()

  const history = finished(dest, now)
  for (const entry of history) writeFileSync(entry.destinationPath, '')
  writeFileSync(join(userData, 'history.json'), JSON.stringify(history))
  writeFileSync(join(userData, 'network-activity.json'), JSON.stringify(activity(now)))
  writeFileSync(join(userData, 'speed-tests.json'), JSON.stringify(speedTests(now)))
  writeFileSync(
    join(userData, 'app-settings.json'),
    JSON.stringify({
      themeSource: options.mode ?? 'dark',
      appearanceTheme: options.theme ?? 'porcelain',
      destinationDir: dest,
      extensionLocation: join(dest, 'Mergelane Extension'),
      updateAutoCheck: false,
      menuBarSpeed: true,
      notifyWhenDone: true,
      networkPreferences: Object.fromEntries(
        NETWORKS.map((n) => [
          n.id,
          n.id === 'en7' ? { customName: n.name, dataLimit: 25 * 1024 ** 3, dataLimitPeriod: 'month' } : { customName: n.name }
        ])
      ),
      ...options.extraSettings
    })
  )

  const require = createRequire(join(APP_DIR, 'package.json'))
  const executablePath = require('electron') as unknown as string
  const env = { ...(process.env as Record<string, string>) }
  delete env.ELECTRON_RUN_AS_NODE
  const app = await electron.launch({
    executablePath,
    args: [APP_DIR, `--force-device-scale-factor=${process.env.PROMO_DPR ?? '3'}`],
    env: {
      ...env,
      MERGELANE_USER_DATA: userData,
      MERGELANE_E2E_HIDE_WINDOW: '1',
      MERGELANE_E2E_INTERFACES: INTERFACES_ENV,
      MERGELANE_E2E_DHT: '0',
      MERGELANE_E2E_DAEMON_SOCKET: options.daemon.path,
      MERGELANE_E2E_DAEMON_INSTALLED: '1',
      MERGELANE_E2E_ADMIN_PROMPT: 'cancel',
      MERGELANE_E2E_LOGIN_ITEM: 'enabled',
      MERGELANE_E2E_APPLICATIONS: apps,
      HOME: home,
      ...(options.rendererPlatform ? { MERGELANE_E2E_RENDERER_PLATFORM: options.rendererPlatform } : {})
    }
  })
  const page = await app.firstWindow()
  await page.waitForLoadState('domcontentloaded')
  await app.evaluate(
    ({ BrowserWindow }, size) => {
      const window = BrowserWindow.getAllWindows()[0]
      window.setContentSize(size.width, size.height)
    },
    { width: options.width ?? 1440, height: options.height ?? 900 }
  )
  // Paths show as "~/Downloads": the window shortens them against the app's home folder, which
  // the HOME variable doesn't move on macOS.
  await app.evaluate(({ app: electronApp }, folder) => electronApp.setPath('home', folder), home)
  await page.reload()
  await page.waitForLoadState('domcontentloaded')
  await page.waitForTimeout(1500)
  return {
    app,
    page,
    dest,
    close: async () => {
      await app.close()
    }
  }
}

/** Sends download states to the window on the channel the download manager uses
 * (IpcChannels.downloadUpdated). */
export async function inject(rig: Rig, updates: DownloadUpdate[]): Promise<void> {
  await rig.app.evaluate(({ BrowserWindow }, list) => {
    const window = BrowserWindow.getAllWindows()[0]
    for (const update of list) window.webContents.send('download:updated', update)
  }, updates)
}

/** Sends any main-to-window event (e.g. the speed test's live readings). */
export async function send(rig: Rig, channel: string, payload: unknown): Promise<void> {
  await rig.app.evaluate(
    ({ BrowserWindow }, arg) => {
      BrowserWindow.getAllWindows()[0].webContents.send(arg.channel, arg.payload)
    },
    { channel, payload }
  )
}

export async function shot(rig: Rig, name: string): Promise<string> {
  mkdirSync(OUT_DIR, { recursive: true })
  const path = join(OUT_DIR, `${name}.png`)
  await rig.page.screenshot({ path, animations: 'allow' })
  return path
}
