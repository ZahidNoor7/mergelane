import { app } from 'electron'
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { SystemMergeRemoval, SystemMergeSnapshot } from '../../shared/types'
import { windowsHelperBinary } from '../../shared/windowsHelper'
import { loadSettings, saveSettings } from '../settings'
import { testDaemonInstalled, testKnobs, testRecord } from '../testKnobs'
import { installCommand } from './installCommand'
import { removeHelper, simulatedAdminPrompt } from './removal'
import {
  ElevationError,
  elevationFailure,
  installOnWindows,
  runProgram,
  uninstallOnWindows,
  type WindowsAdminContext
} from './windowsAdmin'
import {
  afterInstall,
  mergeIsOn,
  readSnapshot,
  readSpeedTestState,
  readSystemTraffic,
  readLinkStates,
  readTraffic,
  switchAutoResume,
  switchStickySites,
  switchMerge,
  turnOnByDefault,
  type SnapshotContext
} from './snapshot'

// System-wide merging is mergelane-daemon's job (CLAUDE.md architecture); the app only shows its
// state, switches it on and off, and installs it with an administrator password: once, and again
// whenever the running helper isn't the one this app bundles (M2.4). It removes it again the same
// way (ADR-0046). On Windows the helper is a service, installed and removed through Windows'
// administrator prompt (windowsAdmin.ts, ADR-0059).

const LABEL = 'io.github.zahidnoor7.mergelane.daemon'
const PLIST = `/Library/LaunchDaemons/${LABEL}.plist`
const WINDOWS = process.platform === 'win32'

function installed(): boolean {
  const claimed = testDaemonInstalled()
  if (claimed !== undefined) return claimed === '1'
  return existsSync(WINDOWS ? windowsHelperBinary(process.env['ProgramFiles']) : PLIST)
}

/** Windows' folder, and the temporary folder the helper's --report file goes in. */
function windowsAdmin(): WindowsAdminContext {
  return {
    run: runProgram,
    systemRoot: process.env['SystemRoot'] ?? 'C:\\Windows',
    tempDir: tmpdir()
  }
}

/** The bundled helper is built with the app's version, so a packaged app expects the running
 * helper to report the same. A development build's helper says 'dev' and the app's version is
 * package.json's, so there is nothing to compare there, unless a test claims a version with
 * MERGELANE_E2E_APP_VERSION (ignored by a packaged build, like every test knob). */
function versionCheck(): Pick<SnapshotContext, 'appVersion' | 'compareVersions'> {
  if (app.isPackaged) return { appVersion: app.getVersion(), compareVersions: true }
  const claimed = testKnobs.appVersion
  return claimed
    ? { appVersion: claimed, compareVersions: true }
    : { appVersion: app.getVersion(), compareVersions: false }
}

function context(): SnapshotContext {
  return {
    ...(testKnobs.daemonSocket ? { socketPath: testKnobs.daemonSocket } : {}),
    installed: installed(),
    ...versionCheck()
  }
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** The helper inside the app bundle, which installs and removes itself. */
function bundledHelper(): string {
  return join(process.resourcesPath, WINDOWS ? 'mergelane-daemon.exe' : 'mergelane-daemon')
}

/** Runs an AppleScript with osascript(1), whose `-e` gives the script as one line: here, the
 * administrator password prompt (installCommand.ts). A test run (MERGELANE_E2E_ADMIN_PROMPT)
 * records the command it would run and answers the prompt itself; nothing is run. */
async function runAsAdmin(script: string): Promise<void> {
  const argv = ['-e', script]
  if (testKnobs.adminPrompt !== undefined) {
    testRecord('adminCommands', ['/usr/bin/osascript', ...argv])
    return simulatedAdminPrompt(testKnobs.adminPrompt)
  }
  await promisify(execFile)('/usr/bin/osascript', argv)
}

/** What the networks menu shows: the helper's state, each link's merged traffic, its recent link
 * changes, and whether it needs updating. */
export function systemMergeSnapshot(error?: string): Promise<SystemMergeSnapshot> {
  return readSnapshot(context(), error)
}

/** Whether the speed test can go through system merge, and how (ADR-0064). */
export function systemMergeForSpeedTest(): ReturnType<typeof readSpeedTestState> {
  return readSpeedTestState(context())
}

/** Each network's traffic now, from the helper, for the speed test. */
export function systemMergeTraffic(): ReturnType<typeof readTraffic> {
  return readTraffic(context())
}

/** Each network's whole traffic while System merge is on, for the menu bar and its menu (ADR-0066,
 * ADR-0067); null otherwise. A test run asks only a fake helper (MERGELANE_E2E_DAEMON_SOCKET), never the
 * Mac's real one. */
export function systemMergeLinkTraffic(): ReturnType<typeof readSystemTraffic> {
  if (testKnobs.userDataDir && !testKnobs.daemonSocket) return Promise.resolve(null)
  return readSystemTraffic(context())
}

/** Each link's state from the helper's probes while System merge is on; null otherwise. A test run
 * asks only a fake helper (MERGELANE_E2E_DAEMON_SOCKET), never the Mac's real one. */
export function systemMergeLinkStates(): ReturnType<typeof readLinkStates> {
  if (testKnobs.userDataDir && !testKnobs.daemonSocket) return Promise.resolve(null)
  return readLinkStates(context())
}

/** Turns system-wide merging on or off, as the user asked: off is remembered, so it isn't turned
 * back on by itself at the next launch (ADR-0086); on forgets that. */
export async function setSystemMerge(on: boolean): Promise<SystemMergeSnapshot> {
  await saveSettings({ systemMergeOff: on ? undefined : true }).catch(() => undefined)
  return switchMerge(context(), on)
}

/** Whether the user switched System merge off. */
async function userTurnedOff(): Promise<boolean> {
  return (await loadSettings()).systemMergeOff === true
}

/** At launch: System merge is on by default whenever the helper is installed (ADR-0086), so it is
 * turned on unless the user switched it off. A test run asks only a fake helper. */
export async function systemMergeAtLaunch(): Promise<boolean> {
  if (testKnobs.userDataDir && !testKnobs.daemonSocket) return false
  return turnOnByDefault(context(), await userTurnedOff())
}

/** Turns "back on after a crash" on or off. */
export function setSystemMergeAutoResume(enabled: boolean): Promise<SystemMergeSnapshot> {
  return switchAutoResume(context(), enabled)
}

/** Turns "keep each site on one network" on or off. */
export function setSystemMergeStickySites(enabled: boolean): Promise<SystemMergeSnapshot> {
  return switchStickySites(context(), enabled)
}

/** Installs the bundled helper: macOS asks for an administrator password, Windows for an
 * administrator's permission. The same command updates an older helper, since the helper's install
 * stops the one already running; merging that was on then comes back on once the new helper answers. */
export async function installSystemMerge(): Promise<SystemMergeSnapshot> {
  if (!app.isPackaged) {
    return systemMergeSnapshot('Installing the helper needs the packaged app.')
  }
  const binary = bundledHelper()
  // On by default (ADR-0086): a first install turns merging on too, unless the user switched it off.
  const wasOn = (await mergeIsOn(context())) || !(await userTurnedOff())
  try {
    if (WINDOWS) await installOnWindows(binary, windowsAdmin())
    else await runAsAdmin(installCommand(binary, process.getuid?.() ?? 0))
    return await afterInstall(context(), wasOn)
  } catch (caught) {
    // osascript exits with -128 ("User canceled") when the password prompt is dismissed; on Windows
    // the prompt's No is an ElevationError that says so.
    const canceled =
      caught instanceof ElevationError
        ? caught.outcome.canceled
        : /-128|User canceled/i.test(message(caught))
    return systemMergeSnapshot(
      canceled ? 'Installation was canceled.' : `Couldn't install the helper: ${message(caught)}`
    )
  }
}

/** Turns system merge off, then removes the helper: macOS asks for an administrator password once
 * (removal.ts). Mergelane's own downloads don't use the helper, so they keep working. */
export async function removeSystemMerge(): Promise<SystemMergeRemoval> {
  // A development build has no bundled helper to run; a test run answers the prompt itself.
  if (!app.isPackaged && testKnobs.adminPrompt === undefined) {
    return {
      outcome: 'failed',
      message: 'Removing the helper needs the packaged app.',
      snapshot: await systemMergeSnapshot()
    }
  }
  if (WINDOWS && testKnobs.adminPrompt === undefined) {
    const admin = windowsAdmin()
    return removeHelper(context, bundledHelper(), (binary) => uninstallOnWindows(binary, admin), {
      command: (binary) => binary,
      failure: elevationFailure
    })
  }
  return removeHelper(context, bundledHelper(), runAsAdmin)
}
