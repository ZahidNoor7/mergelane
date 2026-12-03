import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron'
import { IpcChannels } from '../shared/ipc-channels'
import type { IpcContract } from '../shared/ipc-contract'
import type { BrowserId } from '../shared/browsers'
import type { QueueEnd } from '../shared/queueEnd'
import type { DuplicateQuery } from '../shared/duplicates'
import type { NetworkActivity } from '../shared/networkActivity'
import type { SpeedTestLive, SpeedTestRequest, SpeedTestRun } from '../shared/speedTest'
import type { UpdateChannel } from '../shared/releases'
import type { MenuBarCommand, MenuBarSpeedText } from '../shared/menuBarPanel'
import type { ShowPlace, TrayStatus } from '../shared/trayFlyout'
import type {
  AppSettings,
  DownloadUpdate,
  InitialState,
  MagnetCheckStatus,
  NetworkInterfaceInfo,
  UpdateState,
  UsenetServerInput
} from '../shared/types'

/** Typed wrapper around ipcRenderer.invoke — the channel name picks its args/result shape out of
 * IpcContract, so a call here that doesn't match what registerIpcHandlers (main) actually handles
 * is a compile error instead of a silent runtime mismatch. */
function invoke<K extends keyof IpcContract>(
  channel: K,
  ...args: IpcContract[K]['args']
): Promise<IpcContract[K]['result']> {
  return ipcRenderer.invoke(IpcChannels[channel], ...args)
}

// Sync on purpose — see InitialState. One small read, once, before the renderer's first paint.
const initialState = ipcRenderer.sendSync(IpcChannels.getInitialState) as InitialState

const mergelaneApi = {
  // The window is drawn for this platform: this computer's, unless a test run asks for Windows'.
  platform: initialState.rendererPlatform ?? process.platform,
  /** "10.0.22631" on Windows: which system backdrops it can draw (shared/windowMaterial.ts). */
  systemVersion: process.getSystemVersion(),
  initialState,

  listInterfaces: () => invoke('listInterfaces'),
  deviceBindingSupported: () => invoke('deviceBindingSupported'),
  openNetworkSettings: () => invoke('openNetworkSettings'),
  updateSettings: (patch: AppSettings) => invoke('updateSettings', patch),
  probeUrl: (url: string) => invoke('probeUrl', url),
  chooseDestinationFolder: (defaultPath: string) => invoke('chooseDestinationFolder', defaultPath),
  chooseDownloadFile: () => invoke('chooseDownloadFile'),
  /** Where a file dropped on the window is on disk ('' for one that isn't a file). */
  pathForFile: (file: File) => webUtils.getPathForFile(file),
  readClipboardText: () => invoke('readClipboardText'),
  revealDownload: (id: string) => invoke('revealDownload', id),
  openDownload: (id: string) => invoke('openDownload', id),
  startDownload: (request: IpcContract['startDownload']['args'][0], linkId?: string) =>
    invoke('startDownload', request, linkId),
  listDownloads: () => invoke('listDownloads'),
  listHistory: () => invoke('listHistory'),
  historyEntries: () => invoke('historyEntries'),
  findDuplicate: (query: DuplicateQuery) => invoke('findDuplicate', query),
  usageReport: (from: string) => invoke('usageReport', from),
  saveReportCsv: (csv: string) => invoke('saveReportCsv', csv),
  historyLink: (id: string) => invoke('historyLink', id),
  revealHistoryEntry: (id: string) => invoke('revealHistoryEntry', id),
  forgetHistory: () => invoke('forgetHistory'),
  clearHistory: () => invoke('clearHistory'),
  networkUsage: () => invoke('networkUsage'),
  systemMerge: () => invoke('systemMerge'),
  setSystemMerge: (on) => invoke('setSystemMerge', on),
  installSystemMerge: () => invoke('installSystemMerge'),
  removeSystemMerge: () => invoke('removeSystemMerge'),
  setSystemMergeAutoResume: (enabled: boolean) => invoke('setSystemMergeAutoResume', enabled),
  setSystemMergeStickySites: (enabled: boolean) => invoke('setSystemMergeStickySites', enabled),
  resetNetworkUsage: (id) => invoke('resetNetworkUsage', id),
  freeSpace: (dir: string) => invoke('freeSpace', dir),
  appUsage: () => invoke('appUsage'),
  torrentFiles: (downloadId: string) => invoke('torrentFiles', downloadId),
  chooseTorrentFiles: (downloadId: string, selected: number[]) =>
    invoke('chooseTorrentFiles', downloadId, selected),
  torrentTrackers: (downloadId: string) => invoke('torrentTrackers', downloadId),
  addTorrentTrackers: (downloadId: string, trackers: string[]) =>
    invoke('addTorrentTrackers', downloadId, trackers),
  pauseDownload: (downloadId: string) => invoke('pauseDownload', downloadId),
  resumeDownload: (downloadId: string) => invoke('resumeDownload', downloadId),
  relinkDownload: (downloadId: string, url: string) => invoke('relinkDownload', downloadId, url),
  recovery: () => invoke('recovery'),
  dismissRecovery: () => invoke('dismissRecovery'),
  queueEnd: () => invoke('queueEnd'),
  cancelQueueEnd: () => invoke('cancelQueueEnd'),
  endQueueNow: () => invoke('endQueueNow'),
  setDownloadNetwork: (downloadId: string, networkId: string, enabled: boolean) =>
    invoke('setDownloadNetwork', downloadId, networkId, enabled),
  cancelDownload: (downloadId: string) => invoke('cancelDownload', downloadId),
  removeDownload: (downloadId: string, options?: { trashFile?: boolean }) =>
    invoke('removeDownload', downloadId, options),
  updateState: () => invoke('updateState'),
  checkForUpdates: () => invoke('checkForUpdates'),
  setUpdatePreferences: (preferences: {
    autoCheck?: boolean
    backgroundDownload?: boolean
    channel?: UpdateChannel
  }) => invoke('setUpdatePreferences', preferences),
  downloadUpdate: () => invoke('downloadUpdate'),
  cancelUpdateDownload: () => invoke('cancelUpdateDownload'),
  installUpdate: () => invoke('installUpdate'),
  skipUpdate: (version: string) => invoke('skipUpdate', version),
  openReleasePage: () => invoke('openReleasePage'),
  browsers: () => invoke('browsers'),
  saveExtension: (id: BrowserId) => invoke('saveExtension', id),
  revealExtension: (id: BrowserId) => invoke('revealExtension', id),
  chooseExtensionLocation: () => invoke('chooseExtensionLocation'),
  openBrowser: (id: BrowserId) => invoke('openBrowser', id),
  loginItem: () => invoke('loginItem'),
  setOpenAtLogin: (on: boolean) => invoke('setOpenAtLogin', on),
  pendingLinks: () => invoke('pendingLinks'),
  resumeFromLink: (linkId: string, downloadId: string) =>
    invoke('resumeFromLink', linkId, downloadId),
  dismissLink: (id: string) => invoke('dismissLink', id),
  usenetServer: () => invoke('usenetServer'),
  saveUsenetServer: (server: UsenetServerInput) => invoke('saveUsenetServer', server),
  testUsenetServer: (server: UsenetServerInput) => invoke('testUsenetServer', server),
  networkActivity: () => invoke('networkActivity'),
  saveDiagnostics: () => invoke('saveDiagnostics'),
  revealDiagnostics: () => invoke('revealDiagnostics'),
  pauseAllDownloads: () => invoke('pauseAllDownloads'),
  openMainWindow: () => invoke('openMainWindow'),
  publishTrayStatus: (status: TrayStatus) => invoke('publishTrayStatus', status),
  trayStatus: () => invoke('trayStatus'),
  resizeTrayFlyout: (height: number) => invoke('resizeTrayFlyout', height),
  closeTrayFlyout: () => invoke('closeTrayFlyout'),
  networkTraffic: () => invoke('networkTraffic'),
  menuBarPanel: () => invoke('menuBarPanel'),
  menuBarChoose: (command: MenuBarCommand) => invoke('menuBarChoose', command),
  resizeMenuBarPanel: (height: number) => invoke('resizeMenuBarPanel', height),
  closeMenuBarPanel: () => invoke('closeMenuBarPanel'),
  speedTestStart: (request: SpeedTestRequest) => invoke('speedTestStart', request),
  speedTestCancel: () => invoke('speedTestCancel'),
  speedTestLive: () => invoke('speedTestLive'),
  speedTestHistory: () => invoke('speedTestHistory'),
  speedTestClearHistory: () => invoke('speedTestClearHistory'),

  /** The speed test as it goes; null once it's over. */
  onSpeedTestLive: (callback: (live: SpeedTestLive | null) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, live: SpeedTestLive | null): void => callback(live)
    ipcRenderer.on(IpcChannels.speedTestLiveChanged, listener)
    return () => ipcRenderer.removeListener(IpcChannels.speedTestLiveChanged, listener)
  },

  /** A speed test ended: done, failed, unavailable or cancelled. */
  onSpeedTestFinished: (callback: (run: SpeedTestRun) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, run: SpeedTestRun): void => callback(run)
    ipcRenderer.on(IpcChannels.speedTestFinished, listener)
    return () => ipcRenderer.removeListener(IpcChannels.speedTestFinished, listener)
  },

  /** The notification area's or the menu bar's menu: show Settings, the Networks place, or New download. */
  onShowPlace: (callback: (place: ShowPlace) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, place: ShowPlace): void => callback(place)
    ipcRenderer.on(IpcChannels.showPlace, listener)
    return () => ipcRenderer.removeListener(IpcChannels.showPlace, listener)
  },

  /** The menu bar's menu opened: its page reads the latest at once. */
  onMenuBarPanelShown: (callback: () => void): (() => void) => {
    const listener = (): void => callback()
    ipcRenderer.on(IpcChannels.menuBarPanelShown, listener)
    return () => ipcRenderer.removeListener(IpcChannels.menuBarPanelShown, listener)
  },

  /** The menu bar's menu showed or hid the speed beside the icon: Settings shows the new choice. */
  onMenuBarSpeedTextChanged: (callback: (mode: MenuBarSpeedText) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, mode: MenuBarSpeedText): void => callback(mode)
    ipcRenderer.on(IpcChannels.menuBarSpeedTextChanged, listener)
    return () => ipcRenderer.removeListener(IpcChannels.menuBarSpeedTextChanged, listener)
  },

  /** The menu bar's menu closed: its page stops asking for numbers until it opens again. */
  onMenuBarPanelHidden: (callback: () => void): (() => void) => {
    const listener = (): void => callback()
    ipcRenderer.on(IpcChannels.menuBarPanelHidden, listener)
    return () => ipcRenderer.removeListener(IpcChannels.menuBarPanelHidden, listener)
  },

  /** The flyout's content changed (the window published a new status). */
  onTrayStatus: (callback: (status: TrayStatus) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, status: TrayStatus): void => callback(status)
    ipcRenderer.on(IpcChannels.trayStatusChanged, listener)
    return () => ipcRenderer.removeListener(IpcChannels.trayStatusChanged, listener)
  },

  /** A network dropped or came back, or the day's fastest merged speed rose. */
  /** The countdown to sleep or shut down started, or stopped (null), ADR-0079. */
  onQueueEndChanged: (callback: (end: QueueEnd | null) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, end: QueueEnd | null): void => callback(end)
    ipcRenderer.on(IpcChannels.queueEndChanged, listener)
    return () => ipcRenderer.removeListener(IpcChannels.queueEndChanged, listener)
  },
  onNetworkActivity: (callback: (activity: NetworkActivity) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, activity: NetworkActivity): void =>
      callback(activity)
    ipcRenderer.on(IpcChannels.networkActivityChanged, listener)
    return () => ipcRenderer.removeListener(IpcChannels.networkActivityChanged, listener)
  },

  /** The app menu's "Save Diagnostics…": show Settings › General and save one. */
  onSaveDiagnosticsRequested: (callback: () => void): (() => void) => {
    const listener = (): void => callback()
    ipcRenderer.on(IpcChannels.saveDiagnosticsRequested, listener)
    return () => ipcRenderer.removeListener(IpcChannels.saveDiagnosticsRequested, listener)
  },

  /** pendingLinks() has the new link. */
  onLinkReceived: (callback: () => void): (() => void) => {
    const listener = (): void => callback()
    ipcRenderer.on(IpcChannels.linkReceived, listener)
    return () => ipcRenderer.removeListener(IpcChannels.linkReceived, listener)
  },

  /** A link the user copied, as they switched to Mergelane with "Offer links I copy" on. */
  onCopiedLink: (callback: (link: string) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, link: string): void => callback(link)
    ipcRenderer.on(IpcChannels.copiedLink, listener)
    return () => ipcRenderer.removeListener(IpcChannels.copiedLink, listener)
  },

  onDownloadUpdated: (callback: (update: DownloadUpdate) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, update: DownloadUpdate): void => callback(update)
    ipcRenderer.on(IpcChannels.downloadUpdated, listener)
    return () => ipcRenderer.removeListener(IpcChannels.downloadUpdated, listener)
  },

  /** A download was added to the finished ones or forgotten: listHistory() has them. */
  onHistoryChanged: (callback: () => void): (() => void) => {
    const listener = (): void => callback()
    ipcRenderer.on(IpcChannels.historyChanged, listener)
    return () => ipcRenderer.removeListener(IpcChannels.historyChanged, listener)
  },

  onUpdateState: (callback: (state: UpdateState) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, state: UpdateState): void => callback(state)
    ipcRenderer.on(IpcChannels.updateStateChanged, listener)
    return () => ipcRenderer.removeListener(IpcChannels.updateStateChanged, listener)
  },

  /** The app menu's "Check for Updates…": show Settings › Updates. */
  onShowUpdates: (callback: () => void): (() => void) => {
    const listener = (): void => callback()
    ipcRenderer.on(IpcChannels.showUpdates, listener)
    return () => ipcRenderer.removeListener(IpcChannels.showUpdates, listener)
  },

  onNetworksChanged: (callback: (networks: NetworkInterfaceInfo[]) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, networks: NetworkInterfaceInfo[]): void =>
      callback(networks)
    ipcRenderer.on(IpcChannels.networksChanged, listener)
    return () => ipcRenderer.removeListener(IpcChannels.networksChanged, listener)
  },

  onMagnetCheckStatus: (callback: (status: MagnetCheckStatus) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, status: MagnetCheckStatus): void => callback(status)
    ipcRenderer.on(IpcChannels.magnetCheckStatus, listener)
    return () => ipcRenderer.removeListener(IpcChannels.magnetCheckStatus, listener)
  }
}

export type MergelaneApi = typeof mergelaneApi

// Nothing in the renderer needs raw Electron/Node access — only the typed mergelaneApi above is
// exposed. The @electron-toolkit/preload electronAPI (which hands the renderer an unrestricted
// ipcRenderer.invoke/send/on on any channel) is deliberately not bridged.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('mergelane', mergelaneApi)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.mergelane = mergelaneApi
}
