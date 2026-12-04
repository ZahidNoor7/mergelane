import { electronApp, is, optimizer } from '@electron-toolkit/utils'
import {
  app,
  BrowserWindow,
  Menu,
  nativeImage,
  nativeTheme,
  Notification,
  screen,
  shell,
  Tray
} from 'electron'
import { join } from 'path'
import icon from '../../resources/icon-dark.png?asset'
// The unpacked copy (electron-builder.yml asarUnpack): a real file for Windows' own icon loader.
import trayIcon from '../../resources/tray.ico?asset&asarUnpack'
import { registerIpcHandlers } from './ipc/handlers'
import { keepsRunningForBrowser, markAppReady, startBridge } from './browserBridge'
import { registerNativeHost, registerNativeHostWindows } from './nativeHost'
import { installedWindowsHosts, refreshExtensionCopies } from './browsers'
import { acceptedLink, bringForward, linkFromArgs, offerLink } from './openLinks'
import {
  loadSettings,
  loadThemeSource,
  migrateLegacyNetworkPreferences,
  saveSettings
} from './settings'
import {
  applyWindowMaterial,
  CLEAR,
  currentWindowBackground,
  glassWindow,
  micaWindow,
  setSolidGlass,
  setWindowTheme,
  titleBarOverlay
} from './windowBackground'
import { openedAtLogin } from './loginItem'
import { applyMenuBarSettings, startMenuBar, statusItemShown } from './menuBar'
import { windowsShell } from './notificationArea'
import {
  setSystemMerge,
  systemMergeAtLaunch,
  systemMergeLinkTraffic,
  systemMergeSnapshot
} from './daemon/daemon'
import { startMenuBarPanel } from './menuBarPanel'
import { IpcChannels } from '../shared/ipc-channels'
import { speedBesideIcon } from '../shared/menuBarPanel'
import { DEFAULT_THEME_ID } from '../shared/themes'
import type { AppSettings } from '../shared/types'
import type { ShowPlace } from '../shared/trayFlyout'
import { startClipboardOffers } from './clipboardOffers'
import { startUpdater } from './updater'
import { testKnobs } from './testKnobs'
import { MIN_WINDOW, openingSize } from '../shared/windowSize'
import type { DownloadManager } from './download/downloadManager'

// In dev mode the app runs as the raw `electron` binary, which otherwise shows "Electron" in
// the Dock tooltip/menu bar — must be set before the app is ready. Packaged builds already get
// this from electron-builder's productName, but setting it here keeps dev and packaged in sync.
app.setName('Mergelane')

// Each e2e test runs against its own throwaway userData folder (downloads, manifests, settings).
if (testKnobs.userDataDir) app.setPath('userData', testKnobs.userDataDir)

// One Mergelane at a time (per userData folder, so parallel e2e runs each have their own): a second
// launch — a magnet link clicked, a .torrent opened — hands its link to the first and exits.
if (!app.requestSingleInstanceLock()) app.exit(0)

let mainWindow: BrowserWindow | null = null
let downloadManager: DownloadManager | null = null
let quitAfterSuspending = false
let tray: Tray | null = null
let isQuitting = false
let hasShownTrayNotification = false
/** The first window waits to be asked for when macOS opened Mergelane at login (ADR-0037). */
let startHidden = false

/** A tray icon while the window is closed and Mergelane keeps running. Windows already has the
 * notification-area icon (menuBar.ts) unless Settings turned it off; then this one is the same mark,
 * there only while downloads run or a browser needs Mergelane. */
function ensureTray(): void {
  if (windowsShell() && statusItemShown()) return
  // A test run never puts an icon on the Mac's menu bar.
  if (testKnobs.userDataDir) return
  if (tray && !tray.isDestroyed()) return
  tray = new Tray(
    process.platform === 'win32'
      ? trayIcon
      : nativeImage.createFromPath(icon).resize({ width: 16, height: 16 })
  )
  tray.setToolTip('Mergelane')
  tray.on('click', () => bringForward(ensureWindow()))
  tray.on('double-click', () => bringForward(ensureWindow()))
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Open Mergelane', click: () => bringForward(ensureWindow()) },
      { type: 'separator' },
      {
        label: process.platform === 'win32' ? 'Exit' : 'Quit Mergelane',
        click: () => {
          isQuitting = true
          app.quit()
        }
      }
    ])
  )
}

/** Whether the menu bar shows the speed beside its icon now, by `settings` and the networks (ADR-0069). */
function speedShownNow(settings: AppSettings): boolean {
  return speedBesideIcon(
    settings.menuBarSpeedText,
    (downloadManager?.currentNetworks() ?? []).map((network) => network.id),
    settings.networkPreferences ?? {}
  )
}

/** Only once the app is ready. */
function ensureWindow(): BrowserWindow {
  if (!mainWindow || mainWindow.isDestroyed()) createWindow()
  return mainWindow as BrowserWindow
}

/** The window, brought forward on one of its places: the notification area's Settings, or Networks when
 * System merge was refused there (notificationArea.ts). A window opened just now hears it once loaded. */
function showPlace(place: ShowPlace): void {
  const window = ensureWindow()
  bringForward(window)
  const send = (): void => {
    if (!window.isDestroyed()) window.webContents.send(IpcChannels.showPlace, place)
  }
  if (window.webContents.isLoading()) window.webContents.once('did-finish-load', send)
  else send()
}

/** A link the OS handed over goes to the window's link field (see openLinks.ts). */
function offer(candidate: string): void {
  const link = acceptedLink(candidate)
  if (!link) return
  // Before the app is ready the link waits; the window takes it once it opens.
  offerLink({ url: link }, app.isReady() ? ensureWindow() : null)
}

// A mergelane:// link from the browser extension arrives here too, with no link in it.
app.on('second-instance', (_event, argv) => {
  const link = linkFromArgs(argv)
  if (link) return offer(link)
  bringForward(ensureWindow())
})
// macOS hands links over as events, and may do so before the app is ready.
app.on('open-url', (event, url) => {
  event.preventDefault()
  offer(url)
})
app.on('open-file', (event, path) => {
  event.preventDefault()
  offer(path)
})
// Windows and Linux put the first launch's link on its command line.
const launchLink = linkFromArgs(process.argv)
if (launchLink) offer(launchLink)

function createWindow(): void {
  mainWindow = new BrowserWindow({
    // The final design's window, where a download's details sit beside the list, fitted to the
    // screen's work area (shared/windowSize.ts). The sidebar gives way to a compact bar below 760px
    // (renderer components/WindowChrome.tsx).
    ...openingSize(screen.getPrimaryDisplay().workAreaSize),
    minWidth: MIN_WINDOW.width,
    minHeight: MIN_WINDOW.height,
    show: false,
    autoHideMenuBar: true,
    title: 'Mergelane',
    // The theme's ground in the current mode, so a live window resize (which briefly exposes the
    // raw window background) and the first frame don't flash another colour.
    backgroundColor: glassWindow() || micaWindow() ? CLEAR : currentWindowBackground(),
    ...(glassWindow() ? { vibrancy: 'under-window' as const } : {}),
    ...(micaWindow() ? { backgroundMaterial: 'mica' as const } : {}),
    ...(process.platform !== 'darwin' ? { icon } : {}),
    // No title bar: the renderer's sidebar (or compact bar) holds macOS's window buttons at its top
    // left, on a strip the window is dragged by (components/WindowChrome.tsx). On Windows the renderer
    // draws a 32px title bar and Windows its window buttons at that bar's right (WinTitleBar).
    titleBarStyle: 'hidden',
    ...(process.platform === 'darwin'
      ? // Inside the sidebar's 40px top strip (its panel is inset 8px from the window's edge).
        { trafficLightPosition: { x: 22, y: 22 } }
      : { titleBarOverlay: titleBarOverlay() }),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      // A hidden e2e window would otherwise have its timers throttled.
      backgroundThrottling: !testKnobs.hideWindow
    }
  })

  mainWindow.on('ready-to-show', () => {
    // Opened at login, Mergelane starts in the menu bar and the Dock, its window shown on request.
    if (!testKnobs.hideWindow && !startHidden) mainWindow?.show()
    startHidden = false
    markAppReady()
  })

  mainWindow.on('session-end', () => {
    isQuitting = true
  })
  mainWindow.on('query-session-end', () => {
    isQuitting = true
  })

  mainWindow.on('close', (event) => {
    if (isQuitting || (process.platform === 'darwin' && !windowsShell())) return

    const activeCount = downloadManager?.activeDownloadCount() ?? 0
    const runsForBrowser = keepsRunningForBrowser()
    // On Windows, Settings' "Keep running in the notification area when I close the window" (the
    // notification-area icon's switch, ADR-0061) keeps Mergelane there whatever is running.
    const keepsRunning = windowsShell() && statusItemShown()

    if (keepsRunning || activeCount > 0 || runsForBrowser) {
      event.preventDefault()
      mainWindow?.hide()
      ensureTray()
      if (!hasShownTrayNotification && activeCount > 0) {
        hasShownTrayNotification = true
        if (!testKnobs.userDataDir && Notification.isSupported()) {
          new Notification({
            title: 'Mergelane is still downloading',
            body: windowsShell()
              ? 'Downloads carry on. Right-click the Mergelane icon in the notification area to exit.'
              : 'Downloads will continue in the background. Open Mergelane again, or use its tray icon, to quit.'
          }).show()
        }
      }
    }
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    // Only hand http(s) links to the OS shell — an arbitrary scheme (e.g. a custom protocol
    // handler) reaching shell.openExternal is a known Electron risk if this ever fires with
    // attacker- or server-influenced data.
    if (/^https?:/i.test(details.url)) void shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // Electron shows no right-click menu of its own: give every text field Cut/Copy/Paste, and any
  // selected text Copy.
  mainWindow.webContents.on('context-menu', (_, { isEditable, selectionText, editFlags }) => {
    const template: Electron.MenuItemConstructorOptions[] = isEditable
      ? [
          { role: 'cut', enabled: editFlags.canCut },
          { role: 'copy', enabled: editFlags.canCopy },
          { role: 'paste', enabled: editFlags.canPaste },
          { type: 'separator' },
          { role: 'selectAll', enabled: editFlags.canSelectAll }
        ]
      : selectionText.trim()
        ? [{ role: 'copy' }]
        : []
    if (template.length) Menu.buildFromTemplate(template).popup()
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(async () => {
  startHidden = openedAtLogin()
  electronApp.setAppUserModelId('io.github.zahidnoor7.mergelane')

  // A failed move keeps the old file, to retry next launch — it must never stop the window opening.
  await migrateLegacyNetworkPreferences().catch((error) =>
    console.error('[mergelane] failed to migrate network-preferences.json', error)
  )

  // The macOS About window (Mergelane › About Mergelane); its copyright comes from electron-builder.yml.
  app.setAboutPanelOptions({
    credits:
      'Based on Plexo by Anmol Kapil and Net Merge by Rohit Mahto (both MIT). See THIRD-PARTY-NOTICES.md.'
  })

  // Applied before the window is created so the initial background/icon already match —
  // the saved preference otherwise only takes effect on the next 'updated' event.
  nativeTheme.themeSource = await loadThemeSource()
  const saved = await loadSettings()
  setWindowTheme(saved.appearanceTheme)
  setSolidGlass(saved.solidGlass === true)

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  downloadManager = registerIpcHandlers(() => mainWindow, showPlace)
  // System merge is on by default whenever the helper is installed (ADR-0086).
  void systemMergeAtLaunch()
  void startBridge({
    manager: downloadManager,
    offer: (link) => offerLink(link, ensureWindow())
  }).catch((error) => console.error('[mergelane] browser bridge failed to start', error))
  // The browsers find mergelane-nmhost through a manifest in each profile folder; written on every
  // start, so it always points at this copy of the app.
  const nativeHost =
    testKnobs.nativeHostBinary ??
    (app.isPackaged
      ? join(process.resourcesPath, `mergelane-nmhost${process.platform === 'win32' ? '.exe' : ''}`)
      : undefined)
  if (nativeHost && process.platform === 'win32') {
    // Windows: per-user registry keys. A run with its own --user-data-dir is a test, whose copy of the
    // app must not take the browsers over (as with mergelane:// below).
    if (!app.commandLine.hasSwitch('user-data-dir')) {
      void registerNativeHostWindows(
        nativeHost,
        app.getPath('userData'),
        installedWindowsHosts()
      ).catch((error) => console.error('[mergelane] browser host registration failed', error))
    }
  } else if (nativeHost) {
    void registerNativeHost(nativeHost, testKnobs.nativeHostHome ?? app.getPath('home')).catch(
      (error) => console.error('[mergelane] browser host registration failed', error)
    )
  }
  // The extension folders Mergelane saved for the browsers, brought up to this version at once, so a
  // browser that loads one gets the new extension when it restarts (ADR-0047).
  void refreshExtensionCopies().catch((error) =>
    console.error('[mergelane] couldn’t update the saved extension folders', error)
  )
  // Unlike magnet:, mergelane:// is Mergelane's own, so registering it takes nothing from another app. A
  // development build has no fixed path to register, and a run with its own --user-data-dir is a test (the
  // package test, the Windows test kit) whose copy of the app must not take the links over.
  if (app.isPackaged && !app.commandLine.hasSwitch('user-data-dir'))
    app.setAsDefaultProtocolClient('mergelane')

  nativeTheme.on('updated', () => {
    // On Windows this also recolours the window buttons for the new mode.
    applyWindowMaterial(mainWindow)
  })

  createWindow()
  if (testKnobs.hideWindow) app.dock?.hide()
  const settings = await loadSettings()
  startUpdater(() => mainWindow, settings)
  startClipboardOffers(settings)
  // The menu under the menu bar icon (ADR-0067): it reads the settings afresh, as the window may change them.
  startMenuBarPanel({
    open: () => bringForward(ensureWindow()),
    pauseAll: async () => {
      await downloadManager?.pauseAll()
    },
    newDownload: () => showPlace('newDownload'),
    settings: () => showPlace('settings'),
    quit: () => {
      isQuitting = true
      app.quit()
    },
    // The menu's switch: the opposite of what shows now, kept as a choice (ADR-0069).
    toggleSpeedBesideIcon: async () => {
      const saved = await loadSettings()
      const mode = speedShownNow(saved) ? 'off' : 'on'
      await saveSettings({ menuBarSpeedText: mode })
      applyMenuBarSettings(await loadSettings())
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(IpcChannels.menuBarSpeedTextChanged, mode)
      }
    },
    data: async () => {
      const [system, saved] = await Promise.all([systemMergeLinkTraffic(), loadSettings()])
      return {
        system,
        speedUnit: saved.speedUnit ?? 'bytes',
        appearanceTheme: saved.appearanceTheme ?? DEFAULT_THEME_ID,
        networkPreferences: saved.networkPreferences ?? {},
        speedBesideIcon: speedShownNow(saved)
      }
    }
  })
  startMenuBar(
    {
      totalSpeed: () => downloadManager?.totalSpeed() ?? 0,
      totalUploadSpeed: () => downloadManager?.totalUploadSpeed() ?? 0,
      systemTraffic: () => systemMergeLinkTraffic(),
      networks: () => downloadManager?.currentNetworks() ?? [],
      open: () => bringForward(ensureWindow()),
      quit: () => {
        isQuitting = true
        app.quit()
      },
      activeCount: () => downloadManager?.activeDownloadCount() ?? 0,
      pauseAll: async () => {
        await downloadManager?.pauseAll()
      },
      showPlace,
      systemMerge: () => systemMergeSnapshot(),
      setSystemMerge: (on) => setSystemMerge(on)
    },
    settings
  )

  app.on('activate', function () {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.show()
      mainWindow.focus()
    } else if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('before-quit', (event) => {
  isQuitting = true
  if (quitAfterSuspending || !downloadManager) return

  event.preventDefault()

  // Guarantee the process exits even if suspending hangs
  const forceQuitTimeout = setTimeout(() => {
    app.exit(0)
  }, 3000)

  const manager = downloadManager
  // Marked clean only once everything is paused and saved: a quit cut short by the timeout reads
  // as a crash at the next launch, which then resumes what was running (main/session.ts).
  void manager
    .suspendAll()
    .then(() => manager.endSession())
    .catch(() => {})
    .finally(() => {
      clearTimeout(forceQuitTimeout)
      quitAfterSuspending = true
      app.exit(0)
    })
})

app.on('window-all-closed', () => {
  if (process.platform === 'darwin' && !windowsShell()) return
  const activeCount = downloadManager?.activeDownloadCount() ?? 0
  if (!keepsRunningForBrowser() && activeCount === 0) return app.quit()
  ensureTray()
})
