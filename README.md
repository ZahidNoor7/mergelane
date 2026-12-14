<p align="center">
  <img src="icon.png" width="128" height="128" alt="Mergelane app icon">
</p>

# Mergelane

Mergelane is a free download manager for macOS, and now Windows as a preview, that can use every
internet connection your computer has at the same time: Wi-Fi, Ethernet, and a tethered iPhone or Android phone.

- **Downloads:** segmented multi-connection downloads, pause and resume, also across a restart, a crash or a power
  cut, and a schedule. It handles direct links, torrents (`.torrent` and magnet links), Usenet (`.nzb`, with your
  own news server), HLS and DASH video, and YouTube videos through yt-dlp.
- **Queue and limits:** ten downloads run at once by default (1 to 32), with High, Normal and Low priority. Speed
  limits for each download, each network and all together, and data limits for each network. When a signed link
  expires, the download keeps its progress and asks for a fresh one. Your computer can sleep or shut down when the
  queue finishes.
- **History and reports:** every download you've started, a warning before you download the same file twice, and
  what each network downloaded over 7 days, 30 days or 12 weeks.
- **Network merging:** Mergelane's own downloads spread their connections across all your networks, and you choose
  which network carries what (Networks › Which network carries what). If a network drops mid-download, the others
  take over its part. An optional system-wide mode, **System merge**, lets other apps' connections use every network
  too. On a Mac, the Dashboard shows the total speed on each network, from every app; the Downloads view, the
  download speed alone. Speeds read in KB/s, MB/s or Mbps, as you choose.
- **Browser extension** for Chrome, Edge, Chromium and Firefox: the downloads you click go to Mergelane, it lists
  the videos a page plays, and it blocks ads and trackers (with uBO Lite).
- **Everyday:** your speeds in the Mac's menu bar or the Windows notification area, opening at login, a notification
  when a download finishes, offering links you copy (off by default), colour themes (with Liquid Glass on a Mac), a
  speed test for your networks, and updates from GitHub that it downloads and checks for you.

## Download

- [**Download for Mac** (Apple silicon)](https://github.com/ZahidNoor7/mergelane/releases/latest/download/Mergelane-arm64.dmg)
- [**Download for Windows** (Intel or AMD)](https://github.com/ZahidNoor7/mergelane/releases/latest/download/Mergelane-x64-setup.exe)
- [**Download for Windows** (Arm)](https://github.com/ZahidNoor7/mergelane/releases/latest/download/Mergelane-arm64-setup.exe)

The first time you open it, your computer asks you to confirm, because Mergelane isn't signed yet: see
[Installing](#installing). The Windows version is a preview. Older notes and checksums are on the
[Releases page](https://github.com/ZahidNoor7/mergelane/releases).

## Screenshots

The pictures show Mergelane 0.10.0 with sample networks and downloads.

### macOS

![Mergelane on macOS: the Dashboard, with the merged speed of Wi-Fi, an iPhone over USB and Ethernet](screenshots/macos-dashboard.png)

![Mergelane on macOS: the Downloads list, each progress bar split by network](screenshots/macos-downloads.png)

### Windows

![Mergelane on Windows: the Dashboard, with the merged speed of Wi-Fi, an iPhone over USB and Ethernet](screenshots/windows-dashboard.png)

![Mergelane on Windows: the Downloads list, each progress bar split by network](screenshots/windows-downloads.png)

## Requirements

- macOS 13 Ventura or later (from Mergelane 0.5.1; 0.5.0 and earlier need macOS 27)
- A Mac with Apple silicon (M1 or later). Intel Macs are not supported.
- Or, for the Windows preview: Windows 10 or 11 on an Intel, AMD or Arm PC.

Mergelane is built and tested on macOS 27. It hasn't been tried on a real Mac with macOS 13 to 26 yet, so please
report anything that doesn't work there.

## Installing

### macOS

Mergelane is not yet signed with an Apple Developer ID, so macOS asks you to confirm it once:

1. Download the Mac disk image with the link above.
2. Open the DMG and drag **Mergelane** to **Applications**.
3. Open Mergelane. macOS warns that it cannot verify the app and does not open it. Close the warning.
4. Open **System Settings › Privacy & Security**, scroll to the message about Mergelane, and click **Open Anyway**.
   Confirm with your password or Touch ID.

Alternatively, after step 2, run this in Terminal and then open the app normally:

```sh
xattr -dr com.apple.quarantine /Applications/Mergelane.app
```

Later versions install from inside the app: **Settings › Updates** downloads the new version, checks it, and opens
it for you to drag into Applications. Each release's `SHA256SUMS` lists the checksums of its files.

System-wide merging needs a small helper (`mergelane-daemon`) that runs as a system service. Mergelane asks for
your administrator password once to install it. Once it is installed, system merge is on: Mergelane turns it on
each time it starts, unless you switched it off yourself. When an app update brings a newer helper, the sidebar says so and
**Update…** installs it, with your password again. To remove the helper, with its routes, run
`sudo /Library/PrivilegedHelperTools/io.github.zahidnoor7.mergelane.daemon uninstall` in Terminal.

### Windows

The Windows version, for Windows 10 and 11 on Intel, AMD and Arm PCs, is still a preview: it has had far less use on
real PCs than the Mac version, so please report what doesn't work. There is an installer for each kind of chip. Settings › System › About shows which one a PC needs, under
"System type".

1. Open the installer. Mergelane isn't signed yet, so Windows may say it protected your PC: click **More info**,
   then **Run anyway**. It installs for you only, with no administrator password, and opens Mergelane.
2. If Smart App Control is On (Windows Security › App & browser control), Windows blocks unsigned apps such as this
   one, and there is no way round it.

Windows has Mergelane's own downloads over every network, torrents, Usenet, video, the speed test, the browser
extension for Chrome, Edge and Firefox, and updates from Settings › Updates. Closing the window leaves Mergelane in
the notification area (Settings › General changes that). Three things differ from the Mac: the Dashboard shows
Mergelane's download speed, not every app's; there is no Liquid Glass theme; and ping through System merge isn't
real yet. Mergelane appears in **Open with** for
`.torrent` and `.nzb` files without becoming their default app; magnet links reach it by pasting, the clipboard offer
or the extension. To remove Mergelane, search the Start menu for **Add or remove programs**.

System merge works on Windows too, with the same limits as on the Mac. It needs a small helper that runs as a
Windows service: when you install it, Windows asks for an administrator's permission once, and Mergelane copies the
helper into `Program Files\Mergelane`. **Remove helper…** in the app takes it away again, or, in PowerShell as
administrator, `& "$env:ProgramFiles\Mergelane\mergelane-daemon.exe" uninstall`. Its routes never outlive a restart.

## What to expect (honest limits)

- **One connection always uses one link.** Merging adds speed only when something opens several connections
  at once. Mergelane's own downloads do this. In system-wide mode, other apps gain speed only if they open
  several connections themselves; a single video call or a single-connection download will not get faster.
- **In system-wide mode, each website stays on one network** (on by default; Networks › Other apps › Keep each
  website on one network). Every network has its own public address, and a site that sees you arrive from several at once
  may sign you out, ask "are you a robot?", or break a call. So one site gets one network's speed, while different
  sites spread over all of them. Mergelane's own downloads still use every network. Turn it off to spread a site's
  connections too.
- **The Dashboard's total speed on a Mac counts everything each network receives**, from every app, copies from
  other computers in your home network included: it reads each network adapter's own counters. On Windows, the
  Dashboard still shows Mergelane's download speed.
- **Connections on a link that drops must reconnect.** New connections move to the remaining links, but a
  connection that was already open on the lost link breaks, as it would without Mergelane.
- **Links must be genuinely separate internet connections.** Two Wi-Fi networks from the same router, or a
  phone tethered to the same Wi-Fi, will not add speed.
- **VPNs come first.** If another VPN is active, system-wide merging stays off (or turns itself off) and tells
  you why. Mergelane never installs its routes over a VPN's. Downloads inside Mergelane keep working where they can.
- **Video:** only what your own browser could play. Protected (DRM) videos, live streams, playlists and channels
  are refused, and Mergelane never uses your cookies or signs in anywhere.
- **The speed test measures your networks for real** (Networks › Test speed). "Each network" tests them one at a time;
  "All together" uses them at once, as Mergelane's downloads do, and measures what arrives, so two networks behind
  one slow line show the line's speed, not the two added up. "Other apps" goes through system merge, which keeps
  each website on one network, so it usually shows one network's speed. Mergelane's own downloads pause while a
  test runs. A test uses up to 200 MB on each network, which counts against a phone's data plan and against the
  network's data limit in Mergelane.
- **No account, no servers, no telemetry.** Everything runs on your computer, and nothing about you is sent anywhere. Two
  things reach out on their own:
  - Once installed, the system-wide helper checks every 1 to 2 seconds that each network still reaches the
    internet. It opens a connection to Cloudflare's and Google's public addresses (1.1.1.1 and 8.8.8.8, or their
    IPv6 equivalents) and closes it without sending any data.
  - Once a day, the app asks GitHub's public Releases API whether a newer Mergelane is out. GitHub sees your IP
    address and the app's version, nothing else. You can turn this off in Settings › Updates. A new version is
    downloaded from GitHub only when you ask, or by itself if you turn on "Download updates in the background".

  One more reaches out only when you ask: the speed test downloads from and uploads to Cloudflare's public speed
  test (speed.cloudflare.com) when you press **Start test**, never on its own. Cloudflare sees your IP address, as any
  website does; Mergelane sends it nothing else. You can point the test at your own server instead.

The app says the same under **Networks**, in **About combined speed**.

## Browser extension (Chrome, Edge, Chromium, Firefox)

The extension hands downloads you click in your browser to Mergelane. It talks to Mergelane only through the
browser's native messaging, so there is no open network port, and Mergelane registers itself with each browser
when it starts.

The extension comes inside Mergelane. Until it is in the browsers' stores, you load it by hand once:
**Settings › Browser extensions** finds your browsers. **Install…** saves the extension in a folder you can find:
your Downloads folder, or another you choose with **Change…**. It then walks you through loading it, with buttons
to show the folder in the Finder, open the browser, and copy what to paste. Keep that folder: the browser loads the
extension from it, and Mergelane keeps it up to date. No browser lets another app pick the folder for you, so
choosing it in the browser stays one step of your own.

- **Chrome, Edge and Chromium:** turn on Developer mode on the browser's extensions page, click **Load unpacked**,
  and choose the folder. After a Mergelane update, restart the browser to use the new version.
- **Firefox:** load it as a temporary add-on from `about:debugging`. Firefox keeps an extension Mozilla hasn't
  signed only until it quits, so load it again after a restart.
- **Brave and Vivaldi** don't document where they look for Mergelane's helper, so they aren't supported yet.
  **Safari** needs its own kind of extension, which comes later.

**Ad blocking:** the extension also blocks ads and trackers, with uBO Lite (uBlock Origin Lite) built in, so you
need only one extension. It is on for every site. Click the toolbar button and switch **Block ads on this site** off
where a site needs its ads, or breaks without them; the page reloads. The extension's Options open the ad-blocking
settings: filter lists, how thoroughly it blocks, and your own filters. The filter lists are the ones in the version
of uBO Lite that came with your Mergelane, and they update when Mergelane does: the extension never downloads lists
itself. It needs Chrome 123 or Firefox 128, or later.

**What it sends** is set once for every browser, in the same screen: sending on or off, a minimum size (1 MB by
default), the file types (every type by default; turn off **Every file type** to pick them), and whether to list the
videos on a page. Mergelane checks each download against these rules itself.

You can also paste any direct download link into **New download** without the extension.

## Licence

Mergelane is free. Its licence is in [LICENSE](LICENSE), and the notices of the open-source projects it builds on
are in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). The app bundles yt-dlp (GPL 3 as built), Deno (MIT) and an
LGPL build of FFmpeg as separate programs. The browser extension includes uBO Lite, so the extension as a whole is
distributed under GPL 3 or later. Every release attaches the source of the GPL and LGPL programs, of uBO Lite and of
the browser extension.
