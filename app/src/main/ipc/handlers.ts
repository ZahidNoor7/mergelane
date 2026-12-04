import { stat, statfs } from 'node:fs/promises'
import { basename } from 'node:path'
import {
  clipboard,
  dialog,
  ipcMain,
  nativeTheme,
  powerMonitor,
  shell,
  type BrowserWindow,
  type IpcMainInvokeEvent
} from 'electron'
import { IpcChannels } from '../../shared/ipc-channels'
import type { IpcContract } from '../../shared/ipc-contract'
import {
  DEFAULT_ROUTING,
  DEFAULT_SLOW_MODE_SPEED,
  DOWNLOADS_AT_ONCE,
  type InitialState,
  type ThemeSource
} from '../../shared/types'
import { DownloadManager } from '../download/downloadManager'
import { getDefaultDownloadsDir, getHomeDir } from '../download/paths'
import { findDuplicate, isDuplicateCheck, worthAskingForDigest } from '../../shared/duplicates'
import { HelperLinkWatch } from '../../shared/handover'
import { plainLink } from '../../shared/history'
import { siblingDigest } from '../download/siblingDigest'
import {
  duplicateCandidates,
  forgetHistory,
  historyEntries,
  historyFile,
  historyLink,
  listHistory
} from '../store/historyStore'
import { probeUrl } from '../download/probe'
import { testUsenetServer } from '../download/nzb/nntp'
import {
  loadUsenetServer,
  saveUsenetServer,
  serverFromInput,
  viewOf
} from '../download/nzb/usenetServer'
import { onMagnetCheckStatus } from '../download/torrent/metadata'
import {
  installSystemMerge,
  removeSystemMerge,
  setSystemMerge,
  setSystemMergeAutoResume,
  setSystemMergeStickySites,
  systemMergeLinkStates,
  systemMergeSnapshot
} from '../daemon/daemon'
import { deviceBindingSupported } from '../network/deviceBinding'
import { pendingLink, pendingLinks, releaseLink } from '../openLinks'
import { testKnobs } from '../testKnobs'
import { saveReportCsv } from '../reportExport'
import { WeeklyReporter } from '../weeklyReport'
import type { ShowPlace } from '../../shared/trayFlyout'
import {
  closeTrayFlyout,
  openFromTray,
  publishTrayStatus,
  resizeTrayFlyout,
  trayStatus
} from '../notificationArea'
import {
  chooseFromMenuBar,
  closeMenuBarPanel,
  menuBarPanelData,
  resizeMenuBarPanel
} from '../menuBarPanel'
import { sendToOtherPages } from '../otherPages'
import { NetworkTraffic } from '../network/trafficCounters'
import { NetworkMonitor } from '../network/interfaces'
import { loadSettings, saveSettings } from '../settings'
import { DEFAULT_THEME_ID, isThemeId, validThemeSource } from '../../shared/themes'
import { applyWindowMaterial, setSolidGlass, setWindowTheme } from '../windowBackground'
import {
  cancelUpdateDownload,
  checkForUpdates,
  downloadUpdate,
  installUpdate,
  openReleasePage,
  setUpdatePreferences,
  skipUpdate,
  updateState
} from '../updater'
import { readAppUsage } from '../appUsage'
import {
  extensionLocation,
  openBrowser,
  revealExtension,
  saveExtension,
  scanBrowsers,
  setExtensionLocation
} from '../browsers'
import { DEFAULT_CAPTURE_RULES, sanitizeCaptureRules } from '../../shared/captureRules'
import { loginItemState, setOpenAtLogin } from '../loginItem'
import { applyMenuBarSettings } from '../menuBar'
import { applyClipboardSettings } from '../clipboardOffers'
import { NetworkActivityLog, networkActivityPath } from '../networkActivity'
import { registerDiagnostics, revealDiagnostics, saveDiagnostics } from '../diagnostics'
import { join } from 'node:path'
import { app } from 'electron'
import { StreamConnection } from '../network/routes'
import { DirectConnection } from '../speedTest/measure'
import { SpeedTester } from '../speedTest/runner'
import { SpeedTestHistory } from '../speedTest/history'
import { systemMergeForSpeedTest, systemMergeTraffic } from '../daemon/daemon'
import {
  DEFAULT_SPEED_TEST_SERVER,
  type SpeedTestRequest,
  type SpeedTestScope
} from '../../shared/speedTest'
import type { AppSettings } from '../../shared/types'

async function openNetworkSettings(): Promise<void> {
  if (process.platform === 'win32') {
    await shell.openExternal('ms-settings:network-status')
  } else if (process.platform === 'darwin') {
    await shell.openExternal('x-apple.systempreferences:com.apple.preference.network')
  } else if (process.platform === 'linux') {
    try {
      const { exec } = await import('node:child_process')
      exec('gnome-control-center network || nm-connection-editor || true')
    } catch {
      // Best-effort
    }
  }
}

/** Typed wrapper around ipcMain.handle — the channel name picks its args/result shape out of
 * IpcContract, so a handler here that doesn't match what mergelaneApi (preload) actually calls is a
 * compile error instead of a silent runtime mismatch. */
function handle<K extends keyof IpcContract>(
  channel: K,
  listener: (
    event: IpcMainInvokeEvent,
    ...args: IpcContract[K]['args']
  ) => IpcContract[K]['result'] | Promise<IpcContract[K]['result']>
): void {
  ipcMain.handle(
    IpcChannels[channel],
    listener as (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown
  )
}

const DESTINATION_CHECK_MS = 300

async function freeSpace(dir: string): Promise<number | null> {
  try {
    const stats = await statfs(dir)
    return stats.bavail * stats.bsize
  } catch {
    return null
  }
}

export function registerIpcHandlers(
  getWindow: () => BrowserWindow | null,
  showPlace: (place: ShowPlace) => void = () => {}
): DownloadManager {
  const send = (channel: string, value: unknown): void => {
    const window = getWindow()
    if (window && !window.isDestroyed()) window.webContents.send(channel, value)
  }
  /** To the window and to the menu bar's menu, which keeps its own network list (otherPages.ts). */
  const sendEverywhere = (channel: string, value: unknown): void => {
    send(channel, value)
    sendToOtherPages(channel, value)
  }
  // Networks that dropped or came back, and the day's fastest merged speed, kept across restarts.
  const activity = new NetworkActivityLog(networkActivityPath(), (value) =>
    send(IpcChannels.networkActivityChanged, value)
  )
  // The main process keeps the network list, for downloads and the window alike.
  const networks = new NetworkMonitor((list) => {
    manager.networksChanged()
    activity.networksChanged(list)
    sendEverywhere(IpcChannels.networksChanged, list)
  })
  const manager = new DownloadManager(getWindow, networks)
  manager.onHandover = (handover) => activity.handedOver(handover)
  // A link the system-merge helper finds down is a drop for the downloads on it (ADR-0083).
  const helperLinks = new HelperLinkWatch(
    () => systemMergeLinkStates(),
    () => manager.activeDownloadCount() > 0,
    (names) => manager.helperLinksDown(names)
  )
  setInterval(() => {
    const speed = manager.totalSpeed()
    activity.sample(speed)
    manager.usage.sample(speed)
    void helperLinks.tick()
  }, 1000).unref()
  registerDiagnostics({
    downloads: () => manager.listDownloads(),
    activity: () => activity.snapshot()
  })
  // Waking from sleep, the networks may have changed without a poll in between to see it.
  powerMonitor.on('resume', () => {
    manager.systemResumed()
    void networks.refresh()
  })

  handle('listInterfaces', () => networks.refresh())
  handle('networkActivity', () => activity.snapshot())
  handle('saveDiagnostics', async () => {
    const saved = await saveDiagnostics(getWindow())
    return saved === null ? null : { fileName: basename(saved) }
  })
  handle('revealDiagnostics', () => revealDiagnostics())

  // Started now so it has settled before the first download needs it.
  const bindingSupport = deviceBindingSupported()
  handle('deviceBindingSupported', async () => bindingSupport)

  // 'system' is Auto: follow the Mac (ADR-0034).
  const currentThemeSource = (): ThemeSource => nativeTheme.themeSource

  handle('updateSettings', async (_event, patch) => {
    // The appearance is applied before saving, so a failed write still shows what was picked: light
    // or dark (nativeTheme, which also drives prefers-color-scheme), and the theme's window ground.
    const source = validThemeSource(patch?.themeSource)
    if (source) nativeTheme.themeSource = source
    if (isThemeId(patch?.appearanceTheme)) setWindowTheme(patch.appearanceTheme)
    if (patch && 'solidGlass' in patch) setSolidGlass(patch.solidGlass === true)
    if (isThemeId(patch?.appearanceTheme) || (patch && 'solidGlass' in patch)) {
      applyWindowMaterial(getWindow())
    }
    const before = await loadSettings()
    await saveSettings(patch)
    // Read back rather than taken from the patch: what was saved is what passed the checks.
    const saved = await loadSettings()
    applyMenuBarSettings(saved)
    applyClipboardSettings(saved)
    await manager.applySettings(saved)
    await weekly.settingsChanged(before, saved)
  })

  // Answered via sendSync from the preload, which blocks the page until returnValue is set — so a
  // throw here must still reply (with no saved values) rather than leave the window never showing.
  ipcMain.on(IpcChannels.getInitialState, async (event) => {
    try {
      const settings = await loadSettings()
      const { destinationDir } = settings
      // Capped: a folder on a dropped network share can take many seconds to answer, and launch
      // waits on this reply — past the cap it's treated as gone and Downloads is used instead.
      const destinationExists =
        destinationDir !== undefined &&
        (await Promise.race([
          stat(destinationDir).then(
            (stats) => stats.isDirectory(),
            () => false
          ),
          new Promise<boolean>((resolve) => setTimeout(resolve, DESTINATION_CHECK_MS, false))
        ]))
      event.returnValue = {
        ...(testKnobs.rendererPlatform ? { rendererPlatform: testKnobs.rendererPlatform } : {}),
        downloadSchedule: settings.downloadSchedule,
        homeDir: getHomeDir(),
        downloadsDir: getDefaultDownloadsDir(),
        themeSource: currentThemeSource(),
        appearanceTheme: settings.appearanceTheme ?? DEFAULT_THEME_ID,
        networkPreferences: settings.networkPreferences ?? {},
        downloadsAtOnce: settings.downloadsAtOnce ?? DOWNLOADS_AT_ONCE.default,
        speedLimit: settings.speedLimit,
        uploadLimit: settings.uploadLimit,
        slowMode: settings.slowMode ?? false,
        slowModeSpeed: settings.slowModeSpeed ?? DEFAULT_SLOW_MODE_SPEED,
        speedUnit: settings.speedUnit ?? 'bytes',
        glassLook: settings.glassLook ?? 'clear',
        solidGlass: settings.solidGlass ?? false,
        menuBarSpeed: settings.menuBarSpeed !== false,
        menuBarSpeedText: settings.menuBarSpeedText ?? 'auto',
        notifyWhenDone: settings.notifyWhenDone !== false,
        offerCopiedLinks: settings.offerCopiedLinks === true,
        catchFreshLinks: settings.catchFreshLinks !== false,
        keepAwake: settings.keepAwake !== false,
        weeklyReport: settings.weeklyReport === true,
        afterQueue: settings.afterQueue ?? 'nothing',
        historyKeep: settings.historyKeep ?? 'forever',
        duplicateCheck: settings.duplicateCheck ?? 'both',
        captureRules: sanitizeCaptureRules(settings.captureRules),
        routing: settings.routing ?? DEFAULT_ROUTING,
        destinationDir: destinationExists ? destinationDir : undefined,
        ...(settings.speedTestServer ? { speedTestServer: settings.speedTestServer } : {})
      } satisfies InitialState
    } catch (error) {
      console.error('[mergelane] failed to read initial state', error)
      // No getPath() here — it may be what threw. An empty destination just keeps Start disabled.
      event.returnValue = {
        homeDir: '',
        downloadsDir: '',
        themeSource: currentThemeSource(),
        appearanceTheme: DEFAULT_THEME_ID,
        networkPreferences: {},
        downloadsAtOnce: DOWNLOADS_AT_ONCE.default,
        slowMode: false,
        slowModeSpeed: DEFAULT_SLOW_MODE_SPEED,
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
      } satisfies InitialState
    }
  })

  handle('openNetworkSettings', async () => {
    await openNetworkSettings()
  })

  handle('probeUrl', async (_event, url) => probeUrl(url))
  onMagnetCheckStatus((status) => {
    const window = getWindow()
    if (window && !window.isDestroyed())
      window.webContents.send(IpcChannels.magnetCheckStatus, status)
  })

  handle('chooseDestinationFolder', async (_event, defaultPath) => {
    const window = getWindow()
    if (!window) return null
    const result = await dialog.showOpenDialog(window, {
      defaultPath,
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || result.filePaths.length === 0) return null
    return result.filePaths[0]
  })

  handle('chooseDownloadFile', async () => {
    const window = getWindow()
    if (!window) return null
    const result = await dialog.showOpenDialog(window, {
      properties: ['openFile'],
      filters: [
        { name: 'Torrent or NZB', extensions: ['torrent', 'nzb'] },
        { name: 'Torrent', extensions: ['torrent'] },
        { name: 'NZB', extensions: ['nzb'] }
      ]
    })
    if (result.canceled || result.filePaths.length === 0) return null
    return result.filePaths[0]
  })

  handle('pendingLinks', async () => pendingLinks())
  handle('resumeFromLink', async (_event, linkId, downloadId) => {
    const link = pendingLink(linkId)
    if (link?.probe?.kind !== 'http') throw new Error('That download is no longer waiting.')
    await manager.relink(downloadId, link.probe.finalUrl, {
      probe: link.probe,
      browser: link.browser
    })
    releaseLink(linkId)
  })
  handle('dismissLink', async (_event, id) => releaseLink(id))

  handle('readClipboardText', async () => clipboard.readText())

  handle('revealDownload', async (_event, id) => manager.reveal(id))

  handle('openDownload', async (_event, id) => manager.open(id))

  // The browser's sign-in is attached here, so it never passes through the window.
  handle('startDownload', async (_event, request, linkId) => {
    const browser = linkId === undefined ? undefined : pendingLink(linkId)?.browser
    const id = await manager.start(
      browser && (request.kind === 'http' || request.kind === 'stream')
        ? { ...request, browser }
        : request
    )
    if (linkId !== undefined) releaseLink(linkId)
    return id
  })

  handle('listDownloads', async () => manager.listDownloads())

  handle('listHistory', async () => listHistory())
  // Daily usage for Reports (ADR-0082): every day from `from`, as written and as counted since.
  handle('usageReport', async (_event, from) => manager.usage.report(from))
  handle('saveReportCsv', async (_event, csv) => saveReportCsv(getWindow(), csv))
  // Reports' Monday summary (ADR-0084), from launch on.
  const weekly = new WeeklyReporter({
    report: (from) => manager.usage.report(from),
    showDashboard: () => showPlace('dashboard')
  })
  weekly.start()
  // Before a download starts (ADR-0081): one already had, by its link, or the same file elsewhere.
  handle('findDuplicate', async (_event, query) => {
    const settings = await loadSettings()
    const mode = isDuplicateCheck(settings.duplicateCheck) ? settings.duplicateCheck : 'both'
    if (mode === 'off') return null
    const finished = await duplicateCandidates({
      link: plainLink(query.url),
      name: query.name,
      infoHash: query.infoHash
    }).catch(() => [])
    const candidates = [...manager.liveCandidates(), ...finished]
    const published =
      query.publishedSha256 ??
      (worthAskingForDigest(candidates, query, mode)
        ? await siblingDigest(query.url, query.name)
        : undefined)
    return findDuplicate(candidates, { ...query, publishedSha256: published }, mode)
  })
  // History (ADR-0080): the window lists the unfinished ones in the list itself, live.
  handle('historyEntries', async () => historyEntries(manager.liveIds()))
  handle('historyLink', async (_event, id) => (await historyLink(id)) ?? null)
  handle('revealHistoryEntry', async (_event, id) => {
    const path = await historyFile(id)
    if (path) shell.showItemInFolder(path)
    return path !== undefined
  })
  handle('forgetHistory', async () => {
    const forgotten = await forgetHistory()
    manager.historyUpdated()
    return forgotten
  })

  handle('clearHistory', async () => manager.clearHistory())

  handle('networkUsage', async () => manager.limits.usedByPeriod())
  handle('systemMerge', async () => systemMergeSnapshot())
  handle('setSystemMerge', async (_event, on) => setSystemMerge(on))
  handle('installSystemMerge', async () => installSystemMerge())
  handle('removeSystemMerge', async () => removeSystemMerge())
  // `enabled` is checked with the daemon API's own guard (snapshot.ts) before it's sent.
  handle('setSystemMergeAutoResume', async (_event, enabled) => setSystemMergeAutoResume(enabled))
  handle('setSystemMergeStickySites', async (_event, enabled) => setSystemMergeStickySites(enabled))
  handle('resetNetworkUsage', async (_event, id) => manager.resetNetworkUsage(id))

  handle('freeSpace', async (_event, dir) => freeSpace(dir))
  handle('appUsage', async () => readAppUsage())

  handle('torrentFiles', async (_event, id) => manager.torrentFiles(id))
  handle('chooseTorrentFiles', async (_event, id, selected) =>
    manager.chooseTorrentFiles(id, selected)
  )
  handle('torrentTrackers', async (_event, id) => manager.torrentTrackers(id))
  handle('addTorrentTrackers', async (_event, id, trackers) => {
    if (!Array.isArray(trackers) || trackers.some((t) => typeof t !== 'string')) {
      throw new Error("That doesn't look like a tracker link")
    }
    return manager.addTorrentTrackers(id, trackers)
  })

  handle('pauseDownload', async (_event, id) => {
    await manager.pause(id)
  })
  handle('pauseAllDownloads', async () => {
    await manager.pauseAll()
  })

  // The notification-area flyout on Windows (notificationArea.ts, ADR-0061).
  handle('openMainWindow', () => openFromTray())
  handle('publishTrayStatus', (_event, status) => publishTrayStatus(status))
  handle('trayStatus', () => trayStatus())
  handle('resizeTrayFlyout', (_event, height) => resizeTrayFlyout(height))
  handle('closeTrayFlyout', () => closeTrayFlyout())

  // Each network's speed from every app, for the Dashboard's total (network/trafficCounters.ts, ADR-0070).
  const traffic = new NetworkTraffic()
  handle('networkTraffic', () => traffic.sample((networks.current ?? []).map((each) => each.id)))

  // The menu under the macOS menu bar icon (menuBarPanel.ts, ADR-0067).
  handle('menuBarPanel', () => menuBarPanelData())
  handle('menuBarChoose', (_event, command) => chooseFromMenuBar(command))
  handle('resizeMenuBarPanel', (_event, height) => resizeMenuBarPanel(height))
  handle('closeMenuBarPanel', () => closeMenuBarPanel())

  handle('resumeDownload', async (_event, id) => {
    manager.resume(id)
  })

  handle('relinkDownload', async (_event, id, url) => manager.relink(id, url))
  handle('recovery', () => manager.getRecovery())
  handle('dismissRecovery', async () => manager.dismissRecovery())
  handle('queueEnd', async () => manager.currentQueueEnd())
  handle('cancelQueueEnd', async () => manager.cancelQueueEnd())
  handle('endQueueNow', () => manager.endQueueNow())

  handle('setDownloadNetwork', async (_event, id, networkId, enabled) => {
    await manager.setNetworkEnabled(id, networkId, enabled)
  })

  handle('cancelDownload', async (_event, id) => manager.cancel(id))

  handle('removeDownload', async (_event, id, options) =>
    manager.remove(id, options?.trashFile === true)
  )

  handle('usenetServer', async () => {
    const server = await loadUsenetServer()
    return server && viewOf(server)
  })
  handle('saveUsenetServer', async (_event, input) => {
    const server = await saveUsenetServer(input)
    manager.usenetSwitched(server.enabled)
    return server
  })
  handle('testUsenetServer', async (_event, input) =>
    testUsenetServer(await serverFromInput(input))
  )

  handle('updateState', () => updateState())
  handle('browsers', () => scanBrowsers())
  handle('saveExtension', (_event, id) => saveExtension(id))
  handle('revealExtension', (_event, id) => revealExtension(id))
  handle('chooseExtensionLocation', async () => {
    const window = getWindow()
    if (!window) return null
    const result = await dialog.showOpenDialog(window, {
      title: 'Choose where to save the browser extension',
      buttonLabel: 'Choose',
      defaultPath: await extensionLocation(),
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || result.filePaths.length === 0) return null
    await setExtensionLocation(result.filePaths[0])
    return result.filePaths[0]
  })
  handle('openBrowser', (_event, id) => openBrowser(id))
  handle('loginItem', () => loginItemState())
  handle('setOpenAtLogin', (_event, on) => setOpenAtLogin(on === true))
  handle('checkForUpdates', () => checkForUpdates())
  handle('setUpdatePreferences', (_event, preferences) => setUpdatePreferences(preferences))
  handle('skipUpdate', (_event, version) => skipUpdate(version))
  handle('openReleasePage', () => openReleasePage())
  handle('downloadUpdate', () => downloadUpdate())
  handle('cancelUpdateDownload', () => cancelUpdateDownload())
  handle('installUpdate', () => installUpdate())

  registerSpeedTest(send, manager, networks)

  return manager
}

const SPEED_TEST_SCOPES: readonly SpeedTestScope[] = ['link', 'combined', 'system']
/** How long a speed test's request may wait for its reply, and for its connection to open. */
const SPEED_TEST_TIMEOUT_MS = 15_000
const SPEED_TEST_CONNECT_MS = 5_000

/** The speed test (docs/DECISIONS.md ADR-0064): one at a time, run in the main process with the
 * downloads' own pinned connections, its results kept in speed-tests.json. */
function registerSpeedTest(
  send: (channel: string, value: unknown) => void,
  manager: DownloadManager,
  networks: NetworkMonitor
): void {
  const history = new SpeedTestHistory(join(app.getPath('userData'), 'speed-tests.json'))
  // Read when a test starts, so it uses the server and proxies as they are then.
  let settings: AppSettings = {}
  const short = testKnobs.speedTestMs
  const tester = new SpeedTester({
    find: (id) => networks.find(id),
    limitReached: (id) => manager.limits.limitReached(id),
    countUsage: (id, bytes) => manager.limits.countUsage(id, bytes),
    server: () => settings.speedTestServer ?? DEFAULT_SPEED_TEST_SERVER,
    connect: (id) =>
      id === null
        ? new DirectConnection(SPEED_TEST_TIMEOUT_MS)
        : new StreamConnection(() => networks.find(id), {
            timeoutMs: SPEED_TEST_TIMEOUT_MS,
            connectTimeoutMs: Math.min(testKnobs.connectTimeoutMs, SPEED_TEST_CONNECT_MS),
            // Through the network's proxy, if it has one, as its downloads go.
            proxy: () => settings.networkPreferences?.[id]?.proxy
          }),
    pauseDownloads: () => manager.holdForSpeedTest(),
    resumeDownloads: () => manager.releaseSpeedTestHold(),
    systemMerge: () => systemMergeForSpeedTest(),
    traffic: () => systemMergeTraffic(),
    save: (run) => history.add(run),
    onLive: (live) => send(IpcChannels.speedTestLiveChanged, live),
    onFinished: (run) => send(IpcChannels.speedTestFinished, run),
    ...(short ? { timing: { downloadMs: short, uploadMs: short, latencySamples: 5 } } : {})
  })

  handle('speedTestStart', async (_event, request: SpeedTestRequest) => {
    if (
      !SPEED_TEST_SCOPES.includes(request?.scope) ||
      !Array.isArray(request.networkIds) ||
      request.networkIds.some((id) => typeof id !== 'string')
    ) {
      throw new Error('That isn’t a speed test Mergelane can run')
    }
    settings = await loadSettings()
    return tester.start({ scope: request.scope, networkIds: request.networkIds })
  })
  handle('speedTestCancel', () => tester.cancel())
  handle('speedTestLive', () => tester.current())
  handle('speedTestHistory', () => history.list())
  handle('speedTestClearHistory', () => history.clear())
}
