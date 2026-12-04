# Progress

Updated at the end of every working session.

## Phase 1: proof of concept and foundation

Last updated: 2026-11-11

### Done

- **Step 0:** plan (`docs/PHASE-1.md`) and pinned upstream commits (`docs/UPSTREAM.md`). Repository public
  (ADR-0011).
- **Tooling, owner-approved:** Go 1.27.3, staticcheck 2026.2.2, and the REA plugin (`rea@rea`, local scope).
- **Spike S1:** two CI runs on `xcode-27`, macOS 27.0.1. Findings in ADR-0013, ADR-0015 and ADR-0017.
- **M1.1 foundation:** PR #1. CI green.
- **M1.2 app:** PR #2. CI green (run 42841370218):
  - lint, typecheck and format;
  - Playwright smoke on macOS;
  - ad-hoc-signed DMG install test;
  - REA fuse audit.
- **M1.3 daemon + M1.5 netsim:** PR #3. CI green (run 42847228218):
  - `daemon`: vet, staticcheck, `go test -race`;
  - `netsim`: harness self-test, plus proof that a leaked route fails the run;
  - `daemon-acceptance`, all 32 checks passed, as root on simulated 20 and 50 Mbit/s links:
    - **criterion 3:** 16 unpinned downloads split 8 + 8 over the links; capture routes marked `RTF_PROTO2`;
      off restores the routing table;
    - **criterion 4:** `kill -9` leaves no capture routes; cleanup removes the marked rest; routing table back
      to the start; internet works;
    - **criterion 5:** enable refused with `VPN_ACTIVE` naming the fake VPN, whose routes stay untouched; a VPN
      taking over while on turns merging off, and its routes survive;
    - **criterion 6, system part:** the dead link is marked down after 4 s, and 8/8 new flows finish within
      5 s over the live link;
    - **ADR-0005:** user `nobody` gets `NOT_AUTHORIZED`;
    - **ADR-0017:** launchd install, restart after `kill -9` (pid 5846 → 5892), uninstall, routing unchanged.
- **M1.4 pinning + System merge:** PR #4. Local results, macOS 27.0.1:
  - pinning: 11 tests, `deviceBinding.ts` 98.5% line coverage;
  - daemon client and contract: `client.ts` 99%, `installCommand.ts` 100%;
  - System merge UI e2e: 3 tests;
  - full smoke suite: 171 passed.

### Promotional video (2026-11-14, branch `promo-video`, worktree `../mergelane-promo`)

- **Done (ADR-0085):** a 98-second promotional film in `promo/`, made with Remotion 4.0.543. It is built from the
  real app's screens, captured from the development build with the e2e switches, demo networks and demo
  downloads. The cuts are text-led with an original score generated in code. Plan, storyboard and narration are
  in `promo/docs/PLAN.md`; editing and re-rendering are in `promo/README.md`.
- **Output** (`promo/out/`, ignored by git), all checked with ffprobe and EBU R128:
  - 4K master: 3840 × 2160, 30 fps, H.264 with AAC 48 kHz, 37 MB, −13.9 LUFS;
  - 1080p copy;
  - 9:16 and 1:1 social cuts of 30 s each, at −14.0 LUFS;
  - a 15 s teaser.
- **Subtitles** (`promo/subtitles/`): the on-screen words for each cut, and the narration for a later voice-over.
- **Tests:** Vitest, 34 passed, covering the timeline, the Confluence geometry, the camera, motion, the
  synthesiser, the score and the subtitles. Line coverage is 98.9% overall and at least 93.6% per file. The
  Remotion components are checked by rendered stills and a frame-by-frame review of the draft.
- **Not changed:** nothing in `app/`, `daemon/`, `shared/` or `extension/`.
- **Next:**
  - the owner watches the cuts;
  - optionally, a recorded voice-over on the narration track;
  - decide whether `promo/public/captures` (26 MB of PNG) is committed or re-captured on demand.

### Release 0.8.0 (2026-12-04, branch `release-0.8.0`)

- Version 0.8.0 (the extension stays 1.2.0, unchanged since 0.7.0): the new features of Phases 1 to 3 (crash-safe
  resume, expired links, sleep or shut down after the queue, torrent file choice, history, duplicates, usage and
  Reports, hot-swap handover), System merge on by default, and the simpler Dashboard. Changelog section written for
  users.
- Next: `scripts/release/local-release.mjs --version 0.8.0` on `main`, then `--upload` for the draft, then publish
  (docs/RELEASING.md). Windows stays a preview.

### System merge on by default; a simpler Dashboard (2026-12-04, branch `merge-default-on`)

- **Done (ADR-0086):** with the helper installed, the app turns System merge on at launch and after an install unless
  the user switched it off (saved as `systemMergeOff`); a VPN refusal or an out-of-date helper is left alone. The
  Dashboard drops "Other apps" and "About combined speed"; the four honest limits are on the Networks screen.
- Tests: new cases in `daemonApi.spec.ts`, `systemMerge.spec.ts` (3 new tests), `dashboard.spec.ts`,
  `NetworksScreen.test.tsx`; tests that start from merging off now save the user's choice first.

### New features, Phase 3: handover follow-ups (2026-12-04, branch `handover-followups`, on `reports`)

- **Done (ADR-0083 follow-up):** while System merge is on and something downloads, a link the helper reports `down`
  is handed over at once, as a quiet network is. A fast-check property (1000 runs) drops and brings back networks in
  random orders and checks the handover rules.
- Tests: new cases in `handover.test.ts`, `daemonApi.spec.ts`, `scheduler.spec.ts`; one new e2e test in
  `handover.spec.ts`.
- Owner's manual check (unplug the iPhone, leave Wi-Fi range) still to do.

### New features, Phase 3: Reports (2026-12-03, branch `reports`, on `handover`)

- **Done (ADR-0084, plan feature 8):** the Dashboard's Reports (7 days, 30 days, 12 weeks; time saved, downloaded,
  busiest day, fastest merged speed, each network's share; stacked bars that read out by pointer or arrow keys), Export
  CSV through a save dialog, the Monday summary notification (off until turned on), and "Saved by merging" in a
  finished download's details past 30 s. Networks no longer connected keep a colour of their own in Reports.
- Tests: new `reports.test.ts`, `ReportsSection.test.tsx`; new cases in `inspector.test.tsx` and
  `useTrayStatus.test.tsx`; `reports.spec.ts` (2 e2e tests).
- **Phase 3 is complete** with this PR and #118. Owner's checks still to do: a week of real data in Reports, and the
  Monday notification on a built app.

### New features, Phase 3: hot-swap handover (2026-12-03, branch `handover`, on `main`)

- **Done (ADR-0083, plan feature 1):** when a network drops (its interface goes, or it goes quiet for 1.5 s while
  another delivers), the blocks it was fetching go first to the networks left, their idle streams are woken, and on
  Auto they take its streams over at once. Each handover (chunks, networks, time) is put on the download and kept with
  the drop in the dropouts log; the merge diagram shows the chunks moving across with a note, and the dropouts lines
  and the download's network row say so.
- Tests: new `handover.test.ts` (unit), `handover.spec.ts` (3 e2e tests); new cases in `scheduler.spec.ts`,
  `concurrency.spec.ts`, `networkActivity.test.ts`, `Confluence.test.tsx`, `inspector.test.tsx`,
  `NetworksScreen.test.tsx`, `downloadGlyphs.test.tsx`.
- Follow-ups (the helper's `down` link state as a drop; a fast-check property over drop and return sequences) are
  done on `handover-followups`. Owner's manual check (unplug the iPhone, leave Wi-Fi range) still to do.

### New features, Phase 2: daily usage recording (2026-11-26, branch `usage-recording`, on `duplicates`)

- **Done (ADR-0082, plan feature 8's recording):** each day's bytes per network from what downloads receive
  (`Limits.take`), the seconds with traffic, time saved by merging (the minute rule, D11) and the fastest merged speed,
  in `mergelane.db` schema 3, written once a minute and at quit; each finished download's own active time and time
  saved; `usage:report` for Reports to read.
- Tests: new `usage.test.ts` (19 tests); `usage.spec.ts` (3 tests, passed 5 times over with two networks).
- **Phase 2 is complete** with this PR (#115, #116 and this one). Next: Phase 3, handover and the Reports screen.

### New features, Phase 2: duplicate detection (2026-11-26, branch `duplicates`, on `history-store`)

- **Done (ADR-0081, plan feature 4):** New download warns about the same link (finished or still downloading), the
  same file from another site whose published SHA-256 (`Repr-Digest`, `Digest` or a `.sha256` file beside it) matches
  the one worked out when it finished, and the same torrent by its info hash; the button reads Download again; the
  setting Off / Same link / Link or file. History schema 2 keeps each finished file's SHA-256 and each torrent's info
  hash.
- Tests: new `digests`, `duplicates`, `DuplicateNotice`, `useDuplicate` unit tests, and new cases in
  `NewDownloadDialog` and `HistorySettings`; `duplicates.spec.ts` (7 tests).
- Next in Phase 2: daily usage recording.

### New features, Phase 2: download history (2026-11-26, branch `history-store`)

- Phase 1 merged into `main` (#111 to #114). Phase 2 started.
- **Done (ADR-0080):** `userData/mergelane.db` on Node's `node:sqlite`; every download recorded from its start;
  removing from the list keeps it in History; the History place (search, filters, groups, Download again, Show in
  Finder, Copy link); Settings › Downloads › "Duplicates and history" (keep for 30 days, a year or forever; Clear
  history); history.json brought in once; links' queries sealed.
- Tests: new `history`, `HistoryScreen`, `HistorySettings` unit tests; `history.spec.ts` (6 tests); `removal.spec.ts`
  and the Telegram test adapted to the new store.
- Next in Phase 2: duplicate detection (SHA-256 on finish), then daily usage recording.

### New features, Phase 1: choosing a torrent's files (2026-11-26, branch `torrent-files`, on `sleep-queue-end`)

- **Done (plan feature 9):** the design's TorrentFiles in New download and a download's details: "All files" with how
  many are chosen and their size, Videos only, each folder inside the torrent with its own tick
  (`shared/torrentTree.ts`), progress bars as it runs, "Choose at least one file.", and the note on shared pieces. The
  engine was already there (`torrent/files.ts`, `chooseTorrentFiles`).
- Tests: 748 unit tests pass (new `torrentTree`, `TorrentFiles` tests); a new `torrent.spec.ts` test opens a .torrent,
  uses Videos only and downloads just the videos.
- **Phase 1 is complete** (#111, #112, #113 and this PR). Next: Phase 2, the history store and duplicates.

### New features, Phase 1: sleep and the end of the queue (2026-11-26, branch `sleep-queue-end`, on `expired-links`)

- **Done (ADR-0079):** "Keep the Mac awake while downloading" and "When the queue finishes" (Do nothing, Sleep, Shut
  down) in Settings › General; a 60-second countdown after the last download ends by itself, with the notice and a
  notification; macOS `pmset sleepnow` and the kAEShutDown Apple event, Windows SetSuspendState and `shutdown /s /t 0`.
- Tests: 731 unit tests pass (new `queueEnd`, `powerCommand`, `QueueEnd` tests); `queueEnd.spec.ts` (5 tests).
- **For the owner:** check sleep and shut down once on a built app, on the Mac (macOS may ask to let Mergelane
  control loginwindow) and on Windows, with an unsaved document open for the shutdown.
- Next in Phase 1: the rest of torrent file choice.

### New features, Phase 1: expired-link recovery (2026-11-26, branch `expired-links`, on `crash-safe-resume`)

- **Done (ADR-0078):** a link refused (401/403/410) in a row stops the download at once at its progress (2 refusals for
  a signed link, 3 on every network otherwise); the fresh-link panel in its details; a fresh link checked as before,
  refused with the design's message when it is another file, its ETag kept; "Same file … Continuing from N%"; from
  the browser, the download carries on by itself, behind "Pick up fresh links from the browser".
- `formatPercent` moved to `shared/speedText.ts`, so the main process and the window round alike.
- Tests: 712 unit tests pass (new `linkExpiry`, `FreshLink`, `format` tests); `expiredLink.spec.ts` (5 tests).
- Next in Phase 1: sleep and the end of the queue, and the rest of torrent file choice.

### New features, Phase 1: crash-safe resume (2026-11-26, branch `crash-safe-resume`)

- The plan for nine features from the redesign prototype is merged (`docs/plans/2026-11-new-features-plan.md`, #110).
  The owner parked the wireless iPhone lane (D3: no Apple Developer account). Phase 1 started.
- **Done in this branch (ADR-0077):** progress saved every 2 s (adaptive on slow drives), data then map, each
  flushed, and the folder too; a save cut off at its rename is read from its temporary file; `session.json` tells a
  crash from a quit; after a crash, running and queued downloads carry on in their order; the recovery note on
  Downloads, "progress saved N s ago" in the details, and Settings › Downloads › "If something goes wrong".
- Correction to the plan: no koffi call is needed for `F_FULLFSYNC`; Node's `FileHandle.sync()` already uses it on
  macOS (libuv v1.52.1).
- Tests: 679 unit tests pass (new `recovery.test.ts`, `journal.test.ts`, `RecoveredBanner.test.tsx`,
  `SafetySettings.test.tsx`; every new file 100%). Full e2e: 838 passed, 5 skipped, 0 failed. The chaos suite found
  that a resumed download wasn't saved at once; fixed. `nzb.spec.ts`'s wrong-password test failed on `main` too
  (two "Download again" buttons); its locator now names the exact one.
- Next in Phase 1: expired-link recovery, then sleep and the end of the queue with the rest of torrent file choice.
- Owner, 2026-11-26: "go ahead with your recommendations": every plan decision is taken (D1, D2, D4 to D13). Built
  here: D6 (downloads running at a quit carry on too, a paused one stays paused) and D1 (the new prototype saved as
  `design-system/mergelane/redesign/prototype-features.html`). D5 was already so.

### Release 0.7.0 (2026-11-24, branch `release-0.7.0`)

- Version 0.7.0 (the extension 1.2.0), with the dependency upgrades (#97 to #103), the smaller app.asar, Node.js 24
  builds (#107) and the extension's settings (#108). Changelog section written for users.
- Next: merge, then `scripts/release/local-release.mjs --version 0.7.0` on `main`, and `--upload` for a draft the
  owner publishes (docs/RELEASING.md). Windows stays a preview: the laptop checks in ADR-0075 are still to do.

### The extension's settings pages read as one (2026-11-24, branch `extension-options-ui`)

- Mergelane's options page and uBO Lite's settings page share one header, with Downloads and Ad blocking as
  sections that link to each other, and uBO Lite's page is drawn in Mergelane's look (ADR-0076).
- Mergelane's page: the connection beside the name, the small-file size under its switch, a notice when Mergelane's
  own setting stops sending downloads, an inline error for a mistyped site.
- Tests: `options.test.ts` (19, `options.ts` 100%), `ubol.test.mjs` (28), `extensionAdblock.spec.ts` (10) and
  `extension.spec.ts` (4) pass.

### Builds use Node.js 24 (2026-11-24, branch `ci-node-24`)

- `windows` (with #105, the Windows test fixes) merged into `main` through #106; both branches are level at
  `8742ceb`.
- `ci.yml`, `release.yml` and `youtube-live.yml` move from Node 22 to Node 24, as `windows-test.yml` already was.
  npm 11 (Node 24) blocks dependency install scripts except those listed in `allowScripts` in `app/package.json`;
  npm 10 (Node 22) ignores that list, so a release built on Node 22 would have run every package's install scripts.
- `scripts/ci/local-root.sh` now refuses Node older than 24, with two new tests in `local-root.test.sh` (36 pass);
  README, `app/README.md` and `docs/MEDIA-TOOLS.md` say Node.js 24.


- The owner has no Windows PC for now, so the Windows test kit ran for the first time on GitHub's free Windows
  machines, x64 (Windows Server 2025) and arm64 (Windows 11), through a hand-started workflow,
  `windows-test.yml` (ADR-0075; on `main` through #104). CI otherwise stays paused.
- **Proven on real Windows, both chips:** Mergelane installs, opens, its browser bridge answers, both helpers say the
  version, Open with lists it for .torrent and .nzb, and it uninstalls cleanly; the System merge test passes every
  step, crash recovery and clean removal included; the daemon's Go tests pass (the kit's 13 packages, natively and
  as kit programs); the Downloads folder is never touched.
- **Fixed on the way:** three kit bugs (a process path read twice, a report too big for Windows PowerShell 5.1's
  ConvertTo-Json, fixtures not shipped); Go tests that assumed macOS; one SOCKS5 race (unused by the shipped
  helper). Details in ADR-0075.
- **Still the laptop's:** the tests that show a normal user refused (the runners are administrators), the
  hardware run (several networks, unplug, sleep, VPN), the look by eye, and saving the news server password.

### Packaging: app.asar holds only what the app loads (2026-11-23, branch `packaging-asar-files`)

- From the architecture audit. 0.6.0's `app.asar` held 135 MB the app never reads: the extension's uBO Lite build
  cache and a second copy of its builds (the app loads them from `Contents/Resources/browser-extension`), `e2e/`,
  `test-results/`, `scripts/`, `patches/`, tsbuildinfo files, configs and `app/LICENSE` (also shipped outside).
- `electron-builder.yml`'s `files` now lists what goes in (`out/**`, `resources/**` less the media tools); the
  koffi and WebRTC exclusions stay. `electron-builder.win.yml` drops its now needless self-exclusion.
- `scripts/check-package.mjs` replaces `check-torrent-package.mjs` as the `afterPack` hook: the build fails if the
  archive holds anything but `package.json`, `node_modules`, `out` and `resources`, or the media tools or WebRTC
  packages inside them (ADR-0074). A CI step runs its tests.
- **Tests:** `scripts/check-package.test.mjs`, 8 tests, 100% lines, branches and functions; it rejects 0.6.0's
  archive. Mac DMG built into scratch: `app.asar` 30.9 MB (0.6.0: 214.8 MB), app 571 MB (782 MB), DMG 246 MB
  (291 MB). `scripts/ci/package-test.sh --local` passes: the app reaches ready, the owner's Mergelane untouched,
  `~/Downloads` unchanged.
- **Not run:** the Windows build (deferred until the macOS work is done); the same rules and check apply to it.

### Dependency upgrades: the daemon's Go modules (2026-11-23, branch `deps-go-modules`)

- golang.org/x/net v0.56.0 → v0.63.0, golang.org/x/sys v0.46.0 → v0.50.0, gVisor `go` branch 2026-07-01
  (`69c2d17aea96`, tun2socks v2.7.0's pin) → 2026-11-23 head (`83df8eae069e`). tun2socks stays at v2.7.0, its
  newest; it builds against the new gVisor unchanged.
- gVisor's head declares `go 1.27.3`, so the `go` line is now 1.27.3; `toolchain go1.27.4` added for GO-2026-6859
  (ADR-0073). `go mod tidy` also marks go-winio and wireguard as direct, which the Windows code imports.
- x/net's `route` and `publicsuffix` packages, the two the daemon uses, are byte-identical between v0.56.0 and
  v0.63.0, so `rib`'s `rtm_use` workaround still holds (comment updated). gVisor's TCP stack had five months of
  fixes (SACK, RACK, delayed ACKs, keepalive locks); the engine's gVisor tests pass on it.
- **Tests:** `go build`, `go vet`, staticcheck v0.8.2 for macOS arm64 and Windows x64/arm64; `go test -race ./...`
  14 packages pass (83.7% statements, unchanged code). govulncheck v1.10.0: none, macOS and Windows. Daemon binary:
  go1.27.4, `minos 13.0`.
- **Not run:** the simulated-network and local-root suites (CI paused; no root tests on the owner's Mac), and the
  Windows kit on the laptop. Those are where a gVisor behaviour change would show.

### Dependency upgrades, phase 4: Electron 45 (2026-11-23, branch `deps-4-electron45`)

- **First, on Electron 44 (own commit):** safeStorage's synchronous calls, deprecated in 45 and removed in 46, are
  gone. The browser sign-in kept with a download (`downloadManager.ts`) and the news server's password
  (`nzb/usenetServer.ts`) now go through `shared/sealing.ts` and `main/secrets.ts`, using
  `isAsyncEncryptionAvailable`, `encryptStringAsync` and `decryptStringAsync`. Electron documents that
  `decryptStringAsync` opens what `encryptString` sealed. A download's sign-in is re-sealed from memory on every
  save; a password sealed under a replaced key (`shouldReEncrypt`) is written back re-sealed. `viewOf` is now async.
  The audit had counted only the download manager's calls; the Usenet password had four more.
- **Then:** Electron 44.11.5 → 45.4.1 (Chromium 156, Node 24.22.3); `allowScripts` follows. None of 45's other
  breaking changes reach the app: the preload only requires `electron`, `window.open` is always denied, nothing
  uses screen capture, content tracing or raw file descriptors inside the asar. electron-vite 6 has no Electron 45
  entry yet and builds for its newest, 44 (Node 24.18, Chrome 152), which 45 runs.
- **Not documented by Electron:** whether the synchronous `decryptString` of an older Mergelane opens what
  `encryptStringAsync` seals. Going back to 0.6 after this version may cost the saved sign-ins and the news server's
  password (entered again); nothing else.
- **Tests:**
  - New Vitest: `sealing.test.ts`, 8 tests; `sealing.ts` 100% statements, branches and functions, on the per-file
    list. All: 65 files, 628 passed.
  - New e2e, each passing on the old synchronous code and the new: `recovery.spec.ts` "a browser sign-in is kept
    sealed on disk, and sent again after a relaunch"; `nzb.spec.ts` "a password sealed by an earlier Mergelane still
    opens after updating" (seals the old way, relaunches, downloads with it).
  - Playwright, full suite on Electron 45 (6.0 min): 833 passed, 5 skipped, 1 failed: `nzb.spec.ts:234`, the
    failure already on `main`. `~/Downloads` untouched.
  - Unpacked Mac build: `codesign --verify --deep --strict` passes, Electron 45.4.1, koffi `darwin_arm64`, all 14
    Electron binaries `minos 13.0`. `npm audit`: 11, unchanged.

### Dependency upgrades, phase 3b: Vite 8 (2026-11-23, branch `deps-3b-vite8`)

- **Done:** Vite 7.3.8 → 8.3.8 (Rolldown and Oxc instead of esbuild and Rollup), electron-vite 5.0.0 → 6.0.0,
  `@vitejs/plugin-react` 5.2.0 → 6.3.0, upgraded together (plugin-react 6 requires Vite 8). No config change:
  neither `electron.vite.config.ts`, `vitest.config.ts` nor `extension/build.mjs` uses `rollupOptions`, `esbuild`
  options or object `manualChunks`, and the extension source has no `import.meta`. esbuild is no longer installed,
  so its two `allowScripts` entries are gone.
- **Build output:** main bundle 710 KB → 785 KB and renderer JS 2.05 MB → 2.09 MB, both unminified as before; the
  growth is Rolldown's output style. The same packages stay external (koffi, WebTorrent, parse-torrent,
  fs-chunk-store, bittorrent-peerid, still loaded with `import()`). The extension builds the same files; its JS is
  about 15% larger.
- **Found on the way:** the local `extension/dist/chrome` holds `_metadata/generated_indexed_rulesets/`, which Chrome
  writes when the e2e tests load the unpacked extension. It is packed into the app with the rest of `extension/`
  (the `files`-rule leak noted in phase 2).
- **Tests:**
  - typecheck, lint and `format:check`: clean. Vitest (now on Vite 8): 64 files, 620 passed; 98.76%.
  - Playwright, full suite (5.4 min, quiet machine): 830 passed, 5 skipped, 2 failed. `nzb.spec.ts:234` is the
    failure already on `main`. `clipboardOffer.spec.ts:146` failed in its clean-up check: the real clipboard held
    HTML without the raw Apple HTML type, and Electron adds `<meta charset='utf-8'>` when that HTML is written back
    (the test's own comment notes this). It depends on what the clipboard holds; run again, it passes 6 of 6.

### Dependency upgrades, phase 3a: TypeScript 6 (2026-11-23, branch `deps-3a-typescript6`)

- **Done:** TypeScript 5.9.3 → 6.0.3 (typescript-eslint 8.73 accepts `<6.1.0`). The only errors were TS5101 on
  `baseUrl`, deprecated in 6.0 and gone in 7.0. Removed `baseUrl` from `tsconfig.json`, `tsconfig.node.json`,
  `tsconfig.web.json` and `tsconfig.e2e.json`; `paths` now start with `./`, which resolves against each
  tsconfig's own folder (TypeScript 4.1+), the same folder `baseUrl: "."` named. No `ignoreDeprecations`. The other
  6.0 default changes (`strict` on, `types` = `[]`, `rootDir` = `.`) produced no errors: every config already sets
  `strict`, and the node and e2e configs inherit `types: ["node"]`.
- **Tests:**
  - typecheck (node, web, e2e, extension), lint and `format:check`: clean. Vitest: 64 files, 620 passed; 98.76%.
  - Playwright, full suite: 829 passed, 5 skipped, 3 failed. `nzb.spec.ts:234` is the failure already on `main`.
    `torrent.spec.ts:50` and `:243` hit their time limit while the Mac's load average was over 60; alone they pass
    6 of 6.

### Dependency upgrades, phase 2: small changes (2026-11-23, branch `deps-2-minor`)

- **Done:**
  - Playwright 1.63.0 → 1.65.1 (Chromium 159). `extensionMedia.spec.ts` now serves the YouTube stand-in over HTTPS
    with a throwaway self-signed certificate made by `openssl` in the test's temp folder; the test browser ignores
    certificate errors. Chromium 159 switches `http://www.youtube.com` to HTTPS before the request leaves, so the
    plain-HTTP stand-in could no longer be reached. Only `www.youtube.com` moved; every assertion is unchanged.
  - `cn` 0.3.3 → 0.5.2. Its merge changes (bg gradients, `px`/`ps`/`pe`, custom `animate-*`) touch no class
    combination in the renderer: `animate-in` and `animate-out` sit under different variants.
  - `eslint-plugin-react-refresh` 0.5.8 (no lint changes), `@types/node` 24.19.2 (Electron 44 bundles Node 24).
  - `@base-ui/react`, `lucide-react`, `date-fns`, `react-day-picker`, `class-variance-authority`, `cn` and `zustand`
    moved to `devDependencies`: only the Vite-bundled renderer uses them, so electron-builder no longer copies them
    into `app.asar`. Measured on an unpacked Mac build: `node_modules` in the asar 111 MB → 35 MB, the asar
    205 MB → 171 MB.
- **Held back:** Prettier stays at 3.9.6. 3.10.1 moves the doc comments of the `DashErrorCode` union
  (`media/dash/errors.ts`) onto the wrong members; recheck at the next Prettier release.
- **Not in this phase:** the rest of the asar is the `files`-rule leak from the architecture audit (`extension/`
  twice, 149 MB; `e2e/`; tsbuildinfo files). It needs an `electron-builder.yml` change, not a dependency change.
- **Tests:**
  - typecheck, lint and `format:check`: clean. Vitest: 64 files, 620 passed; 98.76% statements.
  - `extensionMedia.spec.ts` alone on Playwright 1.65.1: 13 passed.
  - Playwright, full suite: 827 passed, 5 skipped, 5 failed. `nzb.spec.ts:234` is the failure already on `main`.
    The other four (`scheduleQueue.spec.ts:145`, `:330`, `:359`, `routing.spec.ts:49`) hit their 1-minute timeout
    while the Mac's load average was 27 to 44 on 10 cores; alone they pass 12 of 12. These schedule and routing
    tests are load-sensitive: they also timed out in phase 1's slow run.
  - `npm audit`: 11 (6 moderate, 5 high), unchanged from phase 1. `~/Downloads` untouched (191 entries before and after).

### Dependency upgrades, phase 1: security and safe updates (2026-11-23, branch `deps-1-safe`)

- **Plan:** the owner approved a five-phase dependency upgrade plan on 2026-11-23 (audit doc shared in chat). This is
  phase 1: patch and minor updates only, no source changes.
- **Done:** Electron 44.4.4 → 44.11.5 (fixes GHSA-x562-297c-g43g and GHSA-jr5w-w6x2-84p9), electron-builder 26.18.0,
  Vite 7.3.8 (five dev-server advisories), Vitest and coverage 5.1.1, React 19.3.1, Tailwind 4.3.5, Base UI 1.9.0,
  lucide-react 1.78.0, zustand 5.1.0, cn 0.3.3, koffi 2.16.4, fast-check, jsdom, user-event, `@types/chrome`, the
  Prettier ESLint config; transitive refresh of typescript-eslint 8.73.0, zod 4.6.7, fast-uri 3.1.9,
  source-map-js 1.2.4 and ip-address 10.7.6. The `allowScripts` entries follow the new Electron and koffi versions
  (koffi 2.16.4's install script was blocked until then).
- **`npm audit`:** 24 → 11 (high 10 → 5). Left: `ip` inside WebTorrent's tracker client (no fixed release) and
  electron-builder's own transitive `undici`, `minimatch` and friends (build machine only).
- **Held back from this phase:** Playwright stays at 1.63.0. 1.65.1 ships Chromium 159, which upgrades
  `http://www.youtube.com` to HTTPS, so `extensionMedia.spec.ts` "a YouTube video goes by its page" fails with
  `ERR_SSL_PROTOCOL_ERROR` (proved by swapping only Playwright). Moved to phase 2 with a test that serves HTTPS.
- **Tests:**
  - typecheck, lint and `format:check`: clean.
  - Vitest: 64 files, 620 passed (same as before the upgrade); 98.76% statements.
  - Playwright, full suite: 829 passed, 5 skipped, 3 failed. Two schedule tests (`scheduleQueue.spec.ts:309`,
    `:359`) timed out while the Mac was under heavy load (the run took 14.8 min instead of 6.6); alone they pass
    6 of 6. `nzb.spec.ts:234` fails the same way on the original `main` dependencies (its "Download again" locator
    matches two buttons), so it was already broken before this phase; not fixed here.
  - macOS package: built, `codesign --verify --deep --strict` passes, Electron 44.11.5, koffi `darwin_arm64`
    present, minimum macOS 13.0. Not run: the packaging test (quarantine; never on the owner's Mac) and the Windows
    build and test kit (needs the owner's laptop).

### The menu bar: the whole Mac's speeds, download and upload, and a menu (2026-11-17, branch `menu-bar-system-speed`)

- **Done (ADR-0066):** the owner asked why the menu bar showed no speed: it only showed Mergelane's own downloads.
  While System merge is on, the menu bar now shows the whole Mac's traffic: each network's own counters
  (`linkRxBps`, `linkTxBps` from the helper's existing `stats`), added up. When merging is off, there is no helper,
  or the helper can't answer within 0.9 s, it shows Mergelane's downloads and torrent uploads. A test run asks only a
  fake helper. No helper (Go) change and no protocol change.
- **Done (ADR-0067), after the design's "The menu bar menu"** (the owner's published prototype):
  - the title shows "↓27.9 ↑2.8 MB/s", download and upload in one unit;
  - a click on the icon opens a 360px menu: "Merged across X of Y networks", the merged download and upload, a bar of
    each network's share, every network with its speeds, its share and what it brought in today ("Off" or "Out" and
    "Not connected" instead), "… downloaded today", then Open Mergelane ⌘O, Pause all downloads, New download… ⌘N,
    Settings… ⌘, and Quit Mergelane ⌘Q;
  - the commands are a real menu (pointer or arrow keys, Return or Space, ⌘ keys, Esc);
  - it is its own window (`main/menuBarPanel.ts`, page `#menubar`). Download, history and network updates now go to
    it as well as to the window (`main/otherPages.ts`), so it works with the window closed;
  - the Settings hint says which numbers the menu bar shows. Windows is unchanged.
- **Tests:**
  - Vitest: all 61 files, 595 passed, and the per-file 90% gate passed. New or changed: `menuBarPanel.test.ts` (13),
    `speedText.test.ts` (`formatSpeedPair`), `MenuBarPanel.test.tsx` (11), `useTrayStatus.test.tsx`,
    `OnThisMacSettings.test.tsx`. `menuBarPanel.ts`, `MenuBarPanel.tsx`, `useMenuBarData.ts`, `useTrayStatus.ts`
    and `OnThisMacSettings.tsx`: 100% lines.
  - Playwright: `onThisMac.spec.ts` (the title; the menu against the real window and page: its numbers, the fake
    helper on, Pause all, ⌘N, the arrow keys and Return to Settings, opening and closing), `daemonApi.spec.ts`
    (`readSystemTraffic`: on, off, refusals, unreadable or silent helper, no helper), `systemMerge.spec.ts` (one
    wait now waits for `events`, since the menu bar asks for `status` every second), `notificationArea.spec.ts`:
    65 passed.
  - The main-process files are covered by those Playwright tests. Vitest's coverage doesn't include them.
  - Full smoke suite (`--grep @smoke`, 3 workers): 775 passed, 1 skipped, none failed.
  - Typecheck, ESLint and Prettier clean on the changed files.
  - Screenshots of the menu in light and dark mode, with three networks shaped like the design's, match it.
- **Fixed (ADR-0068): the menu over full-screen apps.** The owner found no menu over VS Code or Chrome in full
  screen (on 0.5.1's native menu). The new menu is now a `panel` window on every Space, the full-screen ones
  included, at the pop-up menu level, shown without activating Mergelane, and placed under the icon. Tests:
  `menuBarPanel.test.ts` 14 passed (100% lines and branches), `onThisMac.spec.ts` and `notificationArea.spec.ts`
  12 passed.
- **Checked by hand (owner):** the menu opens over VS Code in full screen.
- **Done (ADR-0069): the speed beside the icon, and plainer wording.** Automatic by default (shows only while 2 or
  more networks are connected, Don't use left out), Always or Never in Settings › General ("Show Mergelane in the
  menu bar", then "Speed beside the icon"), and a switch row in the menu. Fixed on the way: a title that became
  empty after a settings change wasn't cleared. Networks' System merge and routing options reworded; networks named
  as in the window; "65 connections" instead of "· 65". Tests: Vitest all passing (see below); Playwright
  `onThisMac.spec.ts` 7 passed, `systemMerge.spec.ts`, `dashboard.spec.ts`, `notificationArea.spec.ts`,
  `routing.spec.ts`, `speedTestUi.spec.ts` passed.
- **Done (ADR-0070), after the owner's updated design:** the Dashboard shows "Total speed, all apps", every byte on
  each network from every app, read from macOS's own adapter counters (sysctl NET_RT_IFLIST2 through koffi, as the
  helper reads them; no helper needed), even with no downloads ("Includes X of downloads" / "No downloads running.
  This is other apps."). The Downloads view says "Download speed". The Confluence has the design's glass lens,
  "N× your fastest network", a swatch and share per network, and picks a lane out when pointed at. Windows keeps
  the merged download speed on the Dashboard for now.
- **Done (ADR-0071):**
  - three speed units, KB/s, MB/s and Mbps, all counting in 1,000s, used everywhere;
  - the Dashboard's card frosted instead of refracting: no flicker, readable on Liquid Glass, and the markings stop
    at its edge;
  - "Last minute, all apps" charts the same total as the card.

  Measured with `top`: the Dashboard takes about 2% of one core, with or without a download.
- **Done (ADR-0072):** the chosen unit is the only one shown (MB/s no longer drops to KB/s). A new end-to-end test
  reads every place in each unit, and fails when the old rule is put back.
- **Merged:** PR #94 into `main` (2026-11-17); released in 0.6.0.
- **Re-verified, 2026-11-17:**
  - all 73 IPC channels have a handler, a preload method and a channel name;
  - typecheck, ESLint and Prettier (whole app) clean;
  - Vitest 620 passed, with the coverage gate;
  - `npm run build` passed;
  - Playwright smoke 781 passed, 1 skipped;
  - no helper (Go) change.

  Packaging (DMG) was not run again.
- **Not yet checked by hand:** the menu on the second display, with the real helper merging, and the Dashboard's total
  on the owner's own networks. The owner's merging was off: the Mac restarted at 18:32, and
  auto-resume found no network with internet yet, so it stayed off.
- **Next:** the owner reviews; commit and pull request when they say so.

### macOS 13 Ventura as the minimum (2026-11-17, branch `macos-13-minimum`)

- **Done (ADR-0065):** the owner asked for macOS 11 Big Sur. The audit found that macOS 11 needs Electron 37 and
  Go 1.24, which no longer get security fixes, and that every Apple-silicon Mac can run macOS 27 anyway, so the owner
  chose macOS 13 Ventura, the oldest Electron 44 and Go 1.27 support. `minimumSystemVersion: '13.0'`; FFmpeg built
  for 13.0 (it was 27.0, the only program in the app that needed more than 13); `fetch.mjs` refuses any fetched or
  built program that needs a newer macOS (`MACOS_MINIMUM`, read with `vtool`); `package-test.sh` checks every Mach-O
  file in the app the same way; `local-root.sh` runs on 13 or later. README, release notes, the three READMEs, CLAUDE.md
  and ADR-0003/0053 updated.
- **Tests:** `fetch.test.mjs` 75 passed (4 new: the version reader, the comparison, a program for macOS 14 refused
  and one for exactly 13 taken, and the four places that state the minimum kept equal), `fetch.mjs` 99.0% lines;
  `notes.test.mjs` 49 passed (`notes.mjs` 99.6%); `local-root.test.sh` 34 passed (2 new: macOS 12.7.6 refused, 27.2.1
  accepted; the fake Mac now runs 13.0); `check-repo` 18 passed; `scripts/ci/*.test.mjs` 95 passed,
  `local-release.test.mjs` 24 passed, the Windows script tests 95 passed, `sources.test.mjs` 18 passed; app typecheck
  clean and Vitest 568 passed (no app code changed). The daemon's code is unchanged, so its Go tests were not re-run.
- **Packaging test (local mode), on a DMG built from this branch:** passed. `LSMinimumSystemVersion` 13.0; 139 Mach-O
  files, every one with macOS arm64 code runs on 13.0 (Electron and the native modules 13.0, Deno 12.0, yt-dlp 11.0,
  FFmpeg now 13.0); 8 Intel-only or iOS prebuilds inside npm packages hold no macOS arm64 code and are passed. The app
  reached ready, and the owner's Mergelane and `~/Downloads` were unchanged. The same check run on the 0.5.0 app flags
  its FFmpeg (27.0) and nothing else.
- **Not yet tried on macOS 13 itself:** no Mac or VM with macOS 13 here, GitHub has no runner older than macOS 15,
  and CI is paused. ADR-0065 lists what to check there by hand.
- **Merged:** PR #92 into `main` (2026-11-17); released in 0.5.1.
- **Next:** the owner tries 0.5.1 on a Mac with macOS 13 (or 14) if one is at hand.

### Connection speed test (2026-11-14, branch `speed-test`)

- **Done (ADR-0064):** Networks › Test speed. Each network on its own, all together (the real total of every
  network at once, as downloads use them), and other apps through system merge (the helper's counters say which
  network carried it). Latency (median of 20), jitter, download (6 connections) and upload (4, from the server's
  answers, each request spread over its time), live on a Gauge UI dial; results with Fastest, Slowest and Steadiest
  and the change since the last test; history in `speed-tests.json` (200 runs, 90 days). Cloudflare's public speed
  test by default (owner, answer A), only on Start; another server in Change server…. Downloads are held during a
  test as outside the schedule's hours (running ones wait at the front of the queue; waiting ones keep their turn
  and time); a test's bytes count against data limits, and a network that reaches its limit mid-test stops. Gauge
  UI's eight files pinned at `bdd0c85` (docs/UPSTREAM.md, THIRD-PARTY-NOTICES.md).
- **Review (second pass, 2026-11-14):** an independent review and a re-read found and fixed: queued downloads lost
  their turn and start time and were started by the test (now held instead of paused); the live share bar never
  filled during "All together"; a test could be refused just after the last ended, or a new one unlocked by the old
  one's cleanup; upload overstated on slow uplinks and a slow uplink declared stalled while its body waited in the
  send buffer; data limits checked only before a test; destroyed upload writes counted; an orphan timer per
  request; the server note stale after reopening; results flicking back to the previous test. Each has a test.
- **Tests:** Vitest 568 passed (59 files; `shared/speedTest.ts` and `utils/speedTest.ts` 100% lines, the view's
  components 98.9 to 100%, `useSpeedTest.ts` 100%); `e2e/speedTest.spec.ts` 26 and `speedTestUi.spec.ts` 5 passed
  (93 of 93 over three repeats), `daemonApi.spec.ts` 33 passed; main-process line coverage with c8: `measure.ts`,
  `runner.ts`, `history.ts`, `snapshot.ts` 100%, every changed line of `routes.ts` covered. The download manager's
  hold runs in Electron, where c8 doesn't reach; `speedTestUi.spec.ts` drives it (held, released, quit mid-test).
  Full e2e smoke: 769 passed, 1 skipped (as before).
- **Found, not changed:** on a checkout whose `extension/.cache` is empty, the parallel `browserExtensions` specs race
  to download uBO Lite (`EEXIST … chrome.zip.part`) and fail; they pass once one build has filled the cache.
- **Not yet tried:** a real test against Cloudflare (the suite never contacts it), the netsim shaped links (root),
  and Windows by hand (docs/WINDOWS-TESTING.md › The speed test).
- **Merged:** PR #90 into `main` (2026-11-14); released in 0.5.0.
- **Next:** the owner tries it on the Mac and on the Windows laptop.

### Ad blocking in the browser extension (2026-11-13, branch `extension-adblock`)

- **Done:** uBO Lite 2026.1110.1816 merged into the one extension (ADR-0063): pinned builds fetched and checked by
  `scripts/adblock/ubol.mjs`, one service worker for both backgrounds, the popup's **Block ads on this site**, Options ›
  Ad-blocking settings, the extension's GPL-3.0-or-later licence, uBO Lite's source attached to releases, and the
  extension copy swapped in whole.
- **Tests:** `ubol.test.mjs` 28 passed (100% lines of `ubol.mjs`); Vitest `adblock.test.ts` and `settings.test.ts`
  20 passed (100% of both); release scripts 73 passed (`notes.mjs` 99.6%, `local-release.mjs` 99.7%); e2e:
  `extensionAdblock.spec.ts` 10 passed (30 of 30 over three repeats), and `extension`, `extensionMedia` and `browserExtensions` specs 20 passed with
  uBO Lite inside.
- **Not yet tried:** Firefox by hand (the e2e suite drives Chromium only), Edge, and the Windows build of the extension.
- **Next:** the owner tries it in Chrome and Firefox; a PR into `main` when the owner asks; pin newer uBO Lite releases
  as they come.

### Phase 3 (proposed 2026-11-11)

- Plan: `docs/PHASE-3.md` (PR #16). The owner answered its four questions on 2026-11-11; it waits for approval.
- ADR-0034: the owner's redesign is M3.1, released as 0.2.0. All seven themes ship; the app opens on Downloads;
  Auto appearance comes back.
- The final design is copied into `design-system/mergelane/redesign/`.
- **Plan approved 2026-11-11 (PR #16).**
- **M3.1, pull request 0** (branch `m3.1-vitest`): Vitest for renderer unit tests.
  - Vitest 5.1, React Testing Library, jsdom and V8 coverage.
  - Every file listed in `vitest.config.ts`'s `COVERED` must keep 90% of its lines covered, or the run fails.
  - Runs in `app-checks`.
- **M3.1, pull request 1** (branch `m3.1-themes`): colours, themes and fonts.
  - The seven themes' seeds are in `shared/themes.ts`, copied from the final design (a test checks that they match
    it). `theme/appearance.ts` writes them as CSS, and `main.css` derives every other colour from them.
  - Auto, Light and Dark: `nativeTheme.themeSource` `system` is the default on a new install.
  - The window background follows the theme.
  - Archivo and Fragment Mono are bundled with their OFL texts. They replace Manrope and Roboto Mono, which had no
    notices.
  - Contrast tests cover all 14 colour sets, and every one passes.
  - The owner darkened Dusk's light sidebar card (`#3A3456` to `#353050`): its faintest text was 4.26:1 and is now
    4.56:1. This is recorded in `design-system/mergelane/redesign/README.md`.
  - `design-system/mergelane/MASTER.md` and `pages/dashboard.md` are rewritten for the new design, with the owner's OK.
- **M3.1, pull request 2** (branch `m3.1-icon`): the new app icon.
  - `build/icon.icns` is made with `iconutil` from the design's icon in all ten sizes; `build/icon.png` and
    `resources/icon-dark.png` are 512 px versions.
  - The menu-bar template icons (`resources/trayTemplate.png` and `@2x`, 144 dpi as Electron's Tray docs ask) wait
    for M3.3.
  - The extension's icons are unchanged until M3.4.
- **M3.1, pull request 3** (branch `m3.1-controls`): the basic controls in the design's look.
  - Button, Switch, Toggle (segmented and chips), ToggleGroup, Badge (tag), Input, Textarea, Checkbox, InputGroup and
    Alert; the popover, menus and dialogs (sheet shadow, design hover, scrim).
  - Every variant and size name the screens use is kept.
  - The switch knob no longer slides under Reduce Motion.
  - Menu items now visibly highlight: `focus:bg-accent` had no colour in the theme.
- **M3.1, pull request 4a** (branch `m3.1-visuals`): the chunk map, split bar, speed chart and sparklines in the
  design's look.
  - The chunk map (`BlockGrid`) keeps its real per-chunk attribution, virtualisation and "go to active". It draws
    capsule dashes, reads out below the map (polite live region), and can be read with the arrow keys, Home, End and
    Escape.
  - The speed chart has solid fills with 2px separators, the total line in ink, and keyboard reading. Its sentences
    are new: "Now", "60 s ago", "Merged".
  - Fix: an extra network's colour now skips swatches within 0.1 (Oklab) of the theme's network colours. Porcelain's
    Ethernet and the Teal swatch looked alike. The swatches now live in `shared/themes.ts`, and the colour maths in
    `shared/colour.ts`.
- **M3.1, pull request 4b** (branch `m3.1-confluence`): the Confluence.
  - `components/Confluence.tsx` is ported from the design. Lanes are as thick as their speed on the design's 36 MB/s
    scale, stretched above it. Thickness eases (τ 0.16 s), and the markings drift only while carrying.
  - It replaces `CombineDiagram`, which is deleted, and `BigStat`/`InlineStat` on the download screen and the
    Dashboard, and draws the empty list's illustration.
  - The download screen's average, peak, cap, error and "× faster" chip move into its caption, in sentence case.
  - `dashboard.spec` follows the new words: "Merged speed", "Nothing downloading", "1 downloading, …".
- **M3.1, pull request 5a** (branch `m3.1-sidebar`): the window's frame.
  - `components/WindowChrome.tsx`: the design's sidebar from 760px of window width, and its compact bar below.
    It replaces `TitleBar`, `StatusBar` and `ScreenFooter`, which are deleted.
  - The macOS window buttons sit in the sidebar's top strip (`trafficLightPosition` 22, 22). The window is
    dragged by that strip and by each screen's header (`.window-drag`; controls inside stay clickable).
  - The window opens at 1040 × 720; its minimum width is 720.
  - The sidebar's places replace the list's Dashboard button and the Dashboard's back button. The content is a
    `main` landmark.
  - `main` is a container (`@container`): the Downloads header, the networks menu button and the Dashboard
    lay out by the content's width, not the window's (Tailwind container queries, `@min-[…]:`). Without this,
    the sidebar's 236px made the search field and the networks button overlap at the default size.
  - The units and theme toggles, and the update button, stay in the sidebar's footer until Settings (5e) and the
    design's update notice take their place.
  - Screenshots checked in light and dark, at 1040 × 720 and 720 × 620. Playwright pins Electron pages to the
    light scheme, so dark screenshots need `page.emulateMedia({ colorScheme: 'dark' })`.
  - New parts: `NetworkTile`, `SpeedText`, `SpeedUnitToggle` (moved out of the status bar) and the
    `useElementWidth` hook, which the Confluence now shares. All are in `COVERED`, at 100% of lines.
  - `dashboard.spec` and `ui.spec` follow the new navigation.
  - Local results: unit 95 passed; smoke 448 passed, 1 skipped; extension 16 passed. One smoke run of three had
    one failure, `browserBridge.spec`'s "a download is offered, confirmed, and opens New download filled in"; it
    passed 4 repeats alone and the next full run. Its output wasn't kept, so the cause is unknown. Seen once.
  - **Local runs need `env -u ELECTRON_RUN_AS_NODE`** when started from a VS Code terminal, which sets that
    variable and makes Electron start as plain Node ("bad option: --remote-debugging-port=0").
- **M3.1, pull request 5b is split in two**, as 4 was. 5b-1 is the list; 5b-2 is the details pane, in which
  the Inspector replaces the three download screens.
- **M3.1, pull request 5b-1** (branch `m3.1-downloads`): the download list in the design's layout.
  - **Toolbar:** the title "Downloads" with what's running ("2 downloading, 1 waiting"), the search field, the
    schedule button, the networks menu and New download. The schedule button and the networks menu move out in
    5e and 5d.
  - **Above the list:** the Confluence of every network, from a new `useMergeLanes` hook that the Dashboard
    also uses now.
  - **Status tabs** with counts replace the status menu (`DownloadFilterMenu`, deleted).
  - **Filters by date added and file type:** the logic is in `shared/downloadFilters.ts`, and the panel and the
    chips in `components/DownloadFilters.tsx`. Date ranges are whole days on the Mac's calendar, counted by when
    each download was added (`startedAt`). The filters last while the window is open; they are not saved.
  - **Rows:** a file-type icon, the kind tags (`KindTags`, which replaces `TorrentBadge`, `UsenetBadge` and
    `StreamBadge`), the split bar, the progress in words, the speed, and the next-step button. The whole row
    opens the download; its button is named by the file name (it was "Open <name>").
  - **Kept, restyled:** the checkboxes and the selection toolbar, the keys (⌘A, ⌘F, Escape, Delete), the
    right-click menu, the network dots, and "Clear finished list".
  - **Unit tests:** `DownloadsScreen`, `DownloadFilters`, `DownloadGlyphs`, `fileTypeIcons`, `useMergeLanes`
    and `shared/downloadFilters` are in `COVERED`, at 97–100% of lines.
- **M3.1, pull request 5b-2** (branch `m3.1-inspector`): a download's details pane.
  - **Store:** `view` becomes `screen` ('downloads' | 'dashboard') plus `selectedId` and `detailOpen`, with
    `setScreen`, `openDownload` and `closeDownload`. Forgetting a download closes its details.
  - **Layout** (`screens/DownloadsPlace.tsx`): from 860px of content width (`screens/layout.ts`), the list with a
    400px details pane beside it; narrower, the details in the list's place, focused, with a way back to the row.
  - **Inspector** (`components/inspector/`): one pane for running, waiting, paused, finished, failed and
    cancelled downloads. It replaces `DownloadingScreen`, `CompleteScreen`, `ErrorScreen` and `DetailHeader`
    (deleted), keeping all they showed. Its buttons sit under the file's name, not at the bottom as in the
    design, so Open and Show in Finder are in reach without scrolling.
  - **Network list** (`components/DownloadNetworks.tsx`): the design's "By network" rows replace the 6-column
    `NetworkRow` table (deleted), which needed about 590px. Kept: each network's switch, its pencil, proxy, limit,
    status, upload, and streams or peers one by one.
  - A labelled progress bar (the split bar) says the download's progress to a screen reader.
  - **Window:** opens at the design's 1280 × 800, fitted to the screen's work area (`shared/windowSize.ts`;
    `screen.getPrimaryDisplay().workAreaSize`, checked in Electron's docs). The owner chose this on 2026-11-11.
  - Removed as unused: `HeroStats`, `ColorBadge`, `NETWORK_ROW_GRID_COLUMNS`.
  - **Unit tests:** the Inspector, its parts, the network list, `DownloadsPlace` and `windowSize` are in `COVERED`,
    at 98–100% of lines.
  - **The disk filled up during one smoke run** (215 MB free; swap at 25.6 GB). Four tests failed with ENOSPC
    or timing, and all passed once space was back. The leaked e2e temp folders (`mergelane-seed-*` and others,
    121 of them, 140 MB) were not deleted: the permission check refused a sweep of the temp folder. The owner
    can delete them, or allow it.
    *Resolved:* the owner deleted them (558 by then), and the torrent tests no longer leave them (branch
    `test-cleanup`).
- **M3.1, pull request 5c** (branch `m3.1-sheet`): New download as the design's sheet.
  - `ui/dialog.tsx` gains a `sheet` variant: hung 60px from the top, 600px wide, sliding down 16px as it fades
    in (320ms, the design's curve) and back up as it goes, using Base UI's `data-starting-style` and
    `data-ending-style`. Under Reduce Motion it appears at once.
  - `NewDownloadDialog` takes the design's layout: a Close button, labelled rows, a preview card with tags, a
    quality list with sizes, network chips with tiles and checkboxes, and the footer. All its logic is kept:
    the queue of links from the browser, resuming, a torrent's files, the Usenet server, the file name, Open
    file, free space, data limits, subnets and single-connection files.
  - **Not built:** the design's "When: Now / Add to queue / At a time". Mergelane has no start time for a
    single download; the queue and the schedule decide. That would be new engine work, for the owner to decide.
  - **Unit tests:** `NewDownloadDialog` is in `COVERED`, at 99.1% of lines.
- **M3.1, pull request 5d** (branch `m3.1-networks`): the Networks screen.
  - `screens/NetworksScreen.tsx`: the design's network list (tile, name, interface, connection type only,
    state, limit tags, last-minute sparkline, speed and upload, the pencil, a limits button, and a switch for
    new downloads, which is the saved `off` preference), system merge, recent dropouts, and the note on combined
    speed. The sidebar and compact bar gain a Networks place (`screen: 'networks'`).
  - `NetworksMenu` (the downloads toolbar's popover) is deleted: everything in it is on the screen.
  - The colour picker gains "Theme colour", which clears a picked colour; a picked one overrides the theme's.
  - **Kept for 5e:** the Speed & data limits dialog, opened from the screen. Its general page (total speed,
    slow mode, downloads at once, schedule) and Usenet page move to Settings in 5e, and its network pages
    can then move onto this screen.
  - **Not built:** the design's "Which network carries what" (routing downloads and uploads to one network).
    Mergelane has no such routing; it would be new engine work, for the owner to decide.
  - **e2e:** a `place()` fixture goes to a place by the sidebar; `newDownload()` goes to Downloads first.
    `systemMerge`, `nzb`, `scheduleQueue` and `ui` use it instead of the menu.
  - **Unit tests:** `NetworksScreen` (100%) and `NetworkEditPopover` (98.4%) are in `COVERED`.
  - One smoke run had one failure, `streamDownload.spec`'s "an HLS stream becomes one file" (an extra file in
    the folder). It passed twice alone and in the next full run. Seen once.
- **M3.1, pull request 5e** (branch `m3.1-settings`): the Settings screen.
  - `screens/SettingsScreen.tsx`: General, Appearance and Downloads, with the design's section list (a segmented
    control under 620px). The store gains `screen: 'settings'`, `settingsSection` and `openSettings()`; ⌘,
    opens it (`hooks/useSettingsShortcut.ts`).
  - **General:** speed units, the merged speed now, slow mode, and the total speed (opens Speed & data limits).
  - **Appearance:** Auto, Light or Dark; the seven themes with mini-window previews of the mode shown; the
    network colours in the theme.
  - **Downloads:** save folder, downloads at once, the schedule (opens Speed & data limits at it), the news
    server (opens its dialog), and per-network limits (opens Networks).
  - The sidebar ends with Settings (and the update button until M3.2); the compact bar has a Settings button.
    The units and theme toggles leave the frame; `ThemeToggle` is deleted.
  - **Still a dialog:** Speed & data limits holds the total speed, slow mode's speed, the schedule and each
    network's limits; Settings and Networks open it. Moving those fields onto the screens is left for later.
  - **Not built here:** Updates and Browser extensions (M3.2, M3.4); Liquid Glass's settings (pull request 7);
    the design's "On this Mac" (open at login, menu-bar speed, notifications), which have no setting today.
  - **e2e:** an `openSettings()` fixture; `ui.spec` sets Dark and the Sage theme in Settings.
  - **Unit tests:** `SettingsScreen` and `useSettingsShortcut` are in `COVERED` at 100%.
- **M3.1, pull request 6 is split in two:** 6a the Dashboard's layout (no helper change); 6b "Mergelane on this
  Mac" (CPU and memory), which changes the helper's protocol and needs the owner's admin test run.
- **M3.1, pull request 6a** (branch `m3.1-dashboard`): the Dashboard in the design's layout.
  - The hero band is gone (`HeroBand` and the `--hero-*` and `--footer-border` tokens deleted): the Confluence
    and the last minute sit at the top of the page.
  - **Today** (`components/DashboardToday.tsx`, `todayTotals` in `utils/dashboard.ts`): what downloads brought
    in today on the Mac's calendar, by network, with the fastest download (the best per-download peak; Mergelane
    doesn't record a merged peak across downloads) and the dropouts since the app opened.
  - Section headings take the design's sentence case on a rule.
  - **Kept, though the design moved them to Networks:** the network status list, failover, system merge with its
    merged-traffic chart, and "About combined speed" (the honest limits CLAUDE.md asks for in the UI).
    Trimming them is the owner's call.
  - **Unit tests:** `DashboardToday` in `COVERED` at 100%.
- **M3.1, pull request 6b** (branch `m3.1-usage`): "Mergelane on this Mac" (ADR-0035).
  - `shared/appUsage.ts` (pure: `ps` parsing, the helper and tools by process tree, the app's CPU from
    cumulative CPU seconds) and `main/appUsage.ts` (gathers it), behind a new `appUsage` IPC call.
  - `components/UsagePanel.tsx` on the Dashboard: CPU and memory totals, the last minute of CPU, and a table by
    part (Mergelane, Helper, Video tools).
  - **Changed plan:** the helper doesn't report its own usage; the app reads it with `ps` (ADR-0035). The helper
    and its protocol don't change, so this step needs no admin test run.
  - A real-app e2e check (`dashboard.spec`) caught the `ps` reading counting itself as a video tool; it and the
    crash reporter are left out by name.
  - **Unit tests:** `UsagePanel` and `shared/appUsage` are in `COVERED`.
- **M3.1, pull request 7** (branch `m3.1-glass`): Liquid Glass. **The last M3.1 pull request; 0.2.0 is next.**
  - **Window:** the theme puts the window in macOS's material: vibrancy `under-window` with a clear background,
    faded in and out over 200 ms (`main/windowBackground.ts`; `BrowserWindow.setVibrancy(type | null,
    { animationDuration })` in Electron 44.4.4's own type definitions). Off for other themes, Reduce
    transparency in Settings, and the Mac's Reduce Transparency (`nativeTheme.prefersReducedTransparency`).
  - **Page:** `main.css` scopes the design's layers to `[data-palette="liquid"]`: a clear page, the window, the
    sidebar and the content pane (rounded, inset 8px), and the cards, each a translucent fill with rim light.
    There is no CSS backdrop filter, because the system already blurs the desktop. Tinted thickens every layer;
    `data-solid`, `prefers-reduced-transparency` and `prefers-contrast: more` make them solid.
  - **Settings › Appearance › Liquid Glass:** Look (Clear, Tinted) and Reduce transparency (on and fixed when
    the Mac has it on). Saved as `glassLook` and `solidGlass`.
  - **Cost, with the CPU panel:** in the e2e app, Mergelane's own CPU settled under 1% with and without glass,
    idle and downloading; first samples after a switch spike in both. The blur itself is drawn by macOS's
    WindowServer, which the panel doesn't count. The owner should glance at WindowServer in Activity Monitor
    with the theme on.
  - **Not verified by tests:** how the material looks, because page screenshots don't include it. Whether
    `nativeTheme`'s `updated` event fires when Reduce Transparency changes isn't documented, so a change made
    while the app runs may need the theme reselected.
  - **e2e:** `glass.spec` reads the real window's background (cleared for the material, the theme's when
    solid), the saved settings, and a restart.
- **The two flaky Link-field tests: explained and fixed (branch `fix-link-field`).**
  - `browserBridge.spec` ("a download is offered…") twice had `erge` appended to the link (`…/test.binerge`);
    `extensionMedia.spec` ("Send this video to Mergelane") twice lost the link's last character.
  - **Cause:** a link arriving calls `bringForward` (`app/src/main/openLinks.ts`), which showed the window and took
    the Mac's keyboard focus (`app.focus({ steal: true })`) even in a test run, whose windows are meant to stay
    hidden. Keys typed at the Mac during the run landed in the test's Link field: "merge" typed in this chat, and
    probably a Delete in the other case.
  - **Fix:** `bringForward` does nothing while `testKnobs.hideWindow` is set. Real use is unchanged. No test relied
    on the window coming forward.
  - **Test:** `browserBridge.spec` now checks that the window stays hidden and unfocused after a link arrives.
- **Flaky test seen once:** `writeWait.spec` ("a disk-held range is not fetched again…") failed once during a full
  smoke and extension run (`expect(ranges).toHaveLength(4)`), then passed 4 times alone. It relies on timing (a
  2-second hedge), so heavy load can upset it. Watch for it again.
- **0.2.0 release, pull request** (branch `release-0.2.0`): version 0.2.0 and its `CHANGELOG.md` section, rewritten
  for users from the M3.1 entries. `notes.mjs --check` passes.
  - **Next, after the merge** (`docs/RELEASING.md`, "Releasing from this Mac"):
    1. `node scripts/release/local-release.mjs --version 0.2.0` on `main`;
    2. the same with `--upload`, which makes the **draft**;
    3. the owner installs the DMG, then publishes the draft.
  - Merged (#33). The first build without upload stopped at the packaging test's last check:
    - the launched test copy had created `~/Library/Preferences/io.github.zahidnoor7.mergelane.plist`;
    - it held only three keys that Electron writes on every launch, which macOS saves under the real home whatever
      `CFFIXED_USER_HOME` says. With 0.1.0 the file already held them, so nothing changed then.
    - The file is still there; deleting it was blocked by the permission check. It is harmless.
- **Packaging test fixes** (branch `fix-package-prefs`), in `scripts/ci/package-test.sh`:
  - the app's preferences are compared by content (`defaults export`), without Electron's three launch keys;
  - the ad-hoc signature check reads `codesign`'s whole report before matching. Piped into `grep -q` under
    `pipefail`, it failed a good signature (twice in a row while fixing the first issue).
  - The local packaging test then passed on the built 0.2.0 DMG, and the release scripts' tests passed (88).
- **0.2.0 draft release created** (after #34, from `main` at `706a6e3`):
  - the build without upload passed everything: fuse audit, packaging test (102 entries unchanged), zip check and
    sources;
  - two `--upload` runs then stopped before uploading anything, both at FFmpeg's source download from ffmpeg.org
    (a 60-second stall, then `ECONNRESET`). The third run created the draft.
  - The draft has six files. GitHub's digests match `app/dist/SHA256SUMS`: DMG `44ba38b3…`, zip `8e55b0d8…`.
  - **Next:** the owner installs the DMG from the draft, then publishes it (`docs/RELEASING.md`, steps 5 and 6).
  - **Follow-up, done (branch `sources-retry`):** downloads now try again on failure.
    - Each pinned download (the tools, FFmpeg's source for the build, and the sources for the release) is tried
      again after 5 seconds, then 10, when a connection is reset, refused or stalls, or the server answers 5xx
      or 429: three tries in all.
    - A 404, a refused URL or a checksum mismatch is not tried again.
    - `downloadWithRetries` and `isTransient` are in `fetch.mjs`. Tests use a local server that cuts the first
      connection or answers 503 first. Line coverage: `fetch.mjs` 99.3%, `sources.mjs` 97.6%.
- **M3.2 Updates.** The owner chose "download, verify, open the DMG" (ADR-0036, which replaces ADR-0010). Split in two:
  - **M3.2a** (branch `m3.2-updates-check`): the check, Settings › Updates and the sidebar notice.
    - `shared/releases.ts`: semantic-version order, the release for each channel (Stable leaves prereleases out;
      drafts never show), and "What's new" read from the release notes.
    - `main/updater.ts` asks `GET /repos/ZahidNoor7/mergelane/releases` with `net.fetch`. It checks on request,
      from the app menu's "Check for Updates…", and once a day. A 403 or 429 means "try again in an hour".
    - Saved: `updateAutoCheck`, `updateChannel`, `updateSkipped`, `updateLastChecked`.
    - `electron-updater` is removed. The `publish` block stays for the release script.
    - **UI:** Settings › Updates (version card, status, What's new, "Get it from GitHub", "Skip this version",
      automatic checks, channel) and the sidebar notice with a dot on Settings, as the design draws them.
      "Get it from GitHub" stands in for "Download and install" until M3.2b.
    - **Tests:**
      - Vitest: 205 passed, 100% of lines in every new or changed file.
      - `e2e/updates.spec.ts` (3 tests) runs against a local server answering as GitHub does. It checks the request
        headers, the channels, skip, the saved choices, the errors and the automatic first check. A test run never
        asks GitHub.
      - Smoke and extension: 469 passed, 1 skipped.
    - The README's privacy note now says that the app checks GitHub once a day, and that this can be turned off.
  - Merged (#37).
  - **M3.2b** (branch `m3.2-updates-download`): download, check, open.
    - `main/updateDownload.ts` reads the release's `SHA256SUMS` and streams the DMG with `net.fetch` into
      `<userData>/updates/<name>.part`, hashing as it goes. It checks the size and the SHA-256, then renames the
      file. A failure or a cancel removes the part.
    - `main/updater.ts` adds 'downloading', 'verifying' and 'ready', Cancel, "Quit and install"
      (`shell.openPath`, then `app.quit()`) and the background download.
      - A check never runs over a download.
      - A new channel or a skip stops the download.
      - Old images are cleared at launch.
      - Saved: `updateBackgroundDownload`.
    - `shared/releases.ts` gains `parseChecksums`, and `downloadableUrl`: https, or plain http on loopback, for
      tests.
    - **UI:** the design's downloading (bar, Cancel), checking and ready states, "Try again" after a failed
      download, the background switch, and "is ready to install. Install…" in the sidebar. A release without a
      DMG or `SHA256SUMS` still offers "Get it from GitHub".
    - **Tests:**
      - Vitest: 213 passed, 100% of lines in each changed renderer or shared file.
      - `e2e/updateDownload.spec.ts` (4 tests): download, check and install; a checksum mismatch, then Try again;
        Cancel mid-download; the background download, and clearing an old image at launch.
      - Smoke and extension: 473 passed, 1 skipped.
      - A test run writes the path it would open instead of opening a disk image or quitting.
- **M3.3 Menu bar, Open at login, notifications** (branch `m3.3-menubar`, ADR-0037). The owner chose to try Open
  at login and show macOS's real status.
  - **Menu bar** (`main/menuBar.ts`):
    - a `Tray` with `resources/trayTemplate.png` and `@2x` as a template image;
    - its title is the merged speed (`DownloadManager.totalSpeed()`, `setTitle` with `monospacedDigit`) while bytes
      move, in the window's units;
    - its menu has Open Mergelane and Quit;
    - saved as `menuBarSpeed: false` when off.
    - `formatBytes` and `formatSpeed` moved to `shared/speedText.ts`, so the window and the menu bar say the
      same; the renderer re-exports them.
  - **Open at login** (`main/loginItem.ts`):
    - `app.setLoginItemSettings({ openAtLogin })`, with the default `mainAppService`;
    - Settings shows `getLoginItemSettings().status`: enabled, requires approval, or not registered (with where to
      add it by hand);
    - only a packaged app registers; development and test builds show it unavailable;
    - opened at login (`wasOpenedAtLogin`), the window waits for the Dock or the menu bar.
    - The design's default (on) isn't followed: Apple asks for the user's consent first.
  - **Notifications:** Plexo's existing "Download complete" (click to show the file) is now gated by
    `notifyWhenDone`. A `failed` event is logged. Failure notices are unchanged.
  - **Tests:**
    - In a test run, all three record to `globalThis.__mergelaneTest` (`testKnobs.testRecord`) instead of reaching
      macOS, so the tests never touch the Mac's menu bar, Notification Centre or Login Items.
    - `e2e/onThisMac.spec.ts` (4 tests): the speed title in bytes and bits, off and kept over a restart; the
      notification, then none once turned off; Open at login unavailable; and "needs approval".
    - Vitest: 223 passed, 100% of lines in `OnThisMacSettings`, `speedText`, `SettingsScreen`.
    - Smoke and extension: 477 passed, 1 skipped.
  - **Not provable in tests:** whether ad-hoc signing is enough for `SMAppService` and macOS notifications. The
    first real install answers that, and the Settings row reports it.
    - Merged (#39).
- **M3.4a Browser extensions** (branch `m3.4-extensions`, ADR-0038). The owner chose a guided manual install (no
  Chrome Web Store account) and Safari later.
  - **Sources:**
    - native messaging folders from Google's, Microsoft's (Microsoft Learn, through the `microsoft-docs` server)
      and Mozilla's docs;
    - Brave and Vivaldi have no official docs, so they're listed as not supported yet;
    - Arc stops working on 22 December 2026 (arc.net), so it's left out.
  - The extension is built before packaging (`local-release.mjs`, `ci.yml`, `release.yml`) and ships in
    `Contents/Resources/browser-extension/`. `package-test.sh` checks it is there and watches Edge's
    `NativeMessagingHosts` too.
  - `main/browsers.ts`:
    - finds browsers in `/Applications` and `~/Applications`;
    - copies the extension to `<userData>/Browser Extension/<kind>` when the app's version changes;
    - shows it in the Finder.
  - `nativeHost.ts` registers Edge too.
  - **UI:** Settings › Browser extensions, as the design draws it:
    - browsers on this Mac, and the others, with Scan again;
    - an Install… guide dialog: Show in Finder, the extensions page with Copy, Developer mode, Load unpacked;
    - whether the extension has reached Mergelane.
    - The narrow segmented control uses the design's short labels.
  - **Tests:**
    - Vitest: `browsers.ts`, `ExtensionSettings`, `settingsParts`.
    - `e2e/browserExtensions.spec.ts` (2 tests): it builds its own extension copy and uses a test Applications
      folder. The Finder is never opened; the app notes what it would show.
    - `nativeHost.spec` now expects Edge.
  - Merged (#40).
- **M3.4b Capture rules and connected browsers** (branch `m3.4-rules`, ADR-0039; bridge protocol v3). The owner
  chose the design's defaults plus unknown types.
  - **Helper (Go):** `ParentApp` reads the parent process's executable with `/bin/ps` and sends it as `browser` on
    each request line. `ProtocolVersion` is 3.
    - `go test -race`: `internal/nmhost` 98.8%, `cmd/mergelane-nmhost` 91.7%; `go vet` and `staticcheck` clean.
  - **App:**
    - `shared/captureRules.ts`: the rules, defaults, sanitising and `keptBy`;
    - the bridge applies the rules in `add`, answers `ping` and `wake` with `rules`, and records `browserContacts`
      (saved at most hourly per browser);
    - `scanBrowsers` reports each browser's contact and the extension version Mergelane ships.
  - **Extension:** it sends its version, stores `appRules` from the reply, greys its icon when sending is off in
    Mergelane, and skips the video list when that's off.
  - **UI:** each browser row says "Reached Mergelane … , extension x", or "Restart … to use y" when out of date.
    "What the extension does" has sending, minimum size, file types and the video list.
  - **Docs:** BROWSER-BRIDGE.md documents v3. `package-test.sh`'s health check sends v3.
  - **Tests:**
    - Vitest: `captureRules`, `browserOfExecutable`, and the new rows and rules group.
    - `browserBridge.spec`: the rules on `add` (size, type, off, magnet), the rules in `ping`, and contacts.
      Its offered file is now 2 MB, over the new default minimum.
    - `extension.spec`: in real Chromium, the extension stores the app's rules and greys its icon when sending is
      off.
  - Merged (#41).
- **M3.5a Routing downloads** (branch `m3.5-routing`, ADR-0040). M3.5 is split: uploads and upload limits are
  M3.5b (torrent uploads follow peers' networks, and nothing limits uploads yet).
  - **Engine:** `routing: { down, fallback }`; `reconcile` gives the networks the route leaves out a new status,
    `routed`; each download's `enabled` is kept. A pinned network that's gone means fallback (each download's own
    networks) or waiting.
  - **UI:** `RoutingPanel` on the Networks screen, as the design draws it: "Downloads use" (All networks, or each
    network with its tile), the note when the chosen one is gone, and "Use the other networks if the chosen one
    drops".
  - **Tests:**
    - Vitest: `RoutingPanel`, `networkStatus`, `NetworksScreen` at 100% of lines.
    - `e2e/routing.spec.ts` (2 tests, two real test networks): pinning moves a running download and unpinning
      spreads it again; with the pinned network dropped, fallback stands in, and without it the download waits
      and resumes on its return.
  - **Noticed:** the screenshot run read the owner's installed helper (0.1.0) and showed it as out of date
    against this 0.2.0 build. It was read only; nothing was clicked.
- **M3.5b Routing uploads and upload limits** (branch `m3.5b-uploads`, ADR-0041).
  - **Engine:** `routing.up` (`shared/routing.ts`: `routeFor`, `sanitizeRouting`, shared by both directions).
    Pinned, a torrent uploads only to peers on that network; the others stay choked and are still downloaded from.
    A pinned network downloads don't use carries uploads only (its peers and twins dialled, never asked for
    pieces). webtorrent is told per peer in `torrent/wireGate.ts` (instance wraps of internals, no new patch).
    `Limits.takeUpload`: total and per-network upload buckets, each block held until they allow it.
  - **UI:** `RoutingPanel` gains "Uploads use" with its note when the chosen network is gone, and the design's
    wording for both directions. Speed & data limits gains "Total upload speed" and each network's "Upload speed".
    A routed network now says "Not used for downloads".
  - **Fixed on the way:** Reset data usage's confirm closed as it was clicked (Base UI's Close ignores
    `preventDefault`), so a failed reset never said why. It now uses `preventBaseUIHandler` and stays open.
  - **Tests:**
    - Vitest: `shared/routing` (5), `RoutingPanel` (6, 3 new), `LimitsDialog` (13, new; it had none). Lines:
      `LimitsDialog` 97.4%, `RoutingPanel`, `routing.ts`, `networkStatus` 100%. Full run 261 passed.
    - `e2e/torrent.spec.ts` "routing uploads" (2): downloads over a and uploads over b (b only uploads, a never
      does); pinning uploads to a while running stops them on b and downloading over b goes on. Stable over 3
      repeats.
    - `e2e/limits.spec.ts` (3): a total and a per-network upload limit hold uploads to 32 KB/s; a no-limit control
      shows the check has teeth (it ran at about five times the bound).
  - **Limits, documented in ADR-0041:** a peer that dials in over another network isn't uploaded to while uploads
    are pinned (webtorrent sends no listen port to twin it on); tracker announces aren't routed; data limits still
    count received bytes only; slow mode stays download-only.
  - **Pre-existing failure, not from this branch:** `scheduleQueue.spec` "schedule dialog saves, cancels edits…"
    fails at its toolbar indicator on unchanged `main` too (run on 2026-11-11 around 23:00 local).
    **Explained and fixed** (branch `fix-schedule-test`): not the time of day. Since M3.1 the spec opens the dialog
    from the Networks place, and the indicator is only in the Downloads header, so it was never there. The spec now
    goes to Downloads for it and also checks the sidebar's schedule line; it passes at 23:46 local and just past
    midnight (other time zones). The spec's 11 tests are now `@smoke` (about 3 s each).
- **M3.7 Diagnostics and history** (branch `m3.7-diagnostics`, ADR-0042).
  - **History:** network events and the day's fastest merged speed are logged by the main process and kept in
    `userData/network-activity.json` (a week, at most 50 events). A drop still open at quit and connected at
    launch reads "came back while Mergelane was closed". Today shows "Fastest merged speed" and the last 24 hours'
    dropouts, as the design does.
  - **Diagnostics:** Settings › General › Troubleshooting and the app menu's "Save Diagnostics…" save a zip
    (`ditto`) of `README.txt`, `diagnostics.json` and the helper log's last 200 lines. Fields come from an
    allowlist, then every string is redacted (see ADR-0042).
  - **Tests:**
    - Vitest: `shared/networkActivity.ts`, `shared/diagnostics.ts` (a planted-secrets test),
      `DiagnosticsSettings`, `useNetworks` at 100% of lines; `DashboardToday` and `NetworksScreen` updated.
    - `e2e/diagnostics.spec.ts` (2 tests): a bundle saved from Settings and from the app menu through a stubbed
      save dialog, unzipped and searched for every planted secret, the home folder and the user name; cancel
      and an unwritable folder. Dropouts and the fastest speed survive a relaunch.
  - **Open for the owner:** whether the bundle may hold more (site hosts are in it; file names, folders and
    custom network names are not).
- **Flaky under load:** with the Mac at a load average of about 36 (another project's Node processes) and 17 GB
    of swap, Vitest's 5-second limit failed one slow test per run: `NewDownloadDialog` once, `NetworksScreen`
    once. Each passed alone, and the full run passed with `--maxWorkers=3`.
- **M3.6 Clipboard monitor** (branch `m3.6-clipboard`, ADR-0043). "Offer links I copy", off by default (owner's
  decision, 2026-11-11, because of macOS's pasteboard alert).
  - **Main:** `clipboardOffers.ts` reads the clipboard only on `'browser-window-focus'` and only with the setting
    on. It sends the window a link (`shared/links.ts copiedLink`), never other text. It keeps only the last
    offered link's SHA-256, in memory.
  - **UI:** `CopiedLinkOffer` at the sidebar's foot (under the compact bar when narrow): "Download…" opens New
    download with the link, and "Dismiss" puts it away. The switch is in Settings › Downloads › Adding downloads.
    `acceptedLink` moved to `shared/links.ts`, and `utils/format.ts` re-exports it.
  - **Tests:**
    - Vitest: `links`, `CopiedLinkOffer`, `useCopiedLinks` at 100% of lines, plus the new Settings row. The store
      lines added are covered too.
    - `e2e/clipboardOffer.spec.ts` (3 tests):
      - off: `clipboard.readText` is never called on focus;
      - on: a link is offered once, then again only after another copy, and Download… opens New download
        prefilled with nothing started;
      - through the real clipboard, which is saved in every format and put back.
  - **Not checked:** the macOS pasteboard alert itself, which needs a manual check on the owner's Mac.
- **M3.5c Uploads in data limits and slow mode** (branch `m3.5c-upload-limits`, ADR-0041's 2026-11-11 update; owner's
  decisions).
  - **Engine:** `Limits.countUpload` counts each torrent block once sent (the wire's `upload` event) toward its
    network's data limit; `take` and it share one counter. Slow mode now also stands in for the total upload limit,
    with the same speed in a separate bucket. `TorrentTransfer.uploadOnly()` leaves out a network at its data
    limit, so an upload-only (routed) network stops too: before, it went on uploading past its limit.
  - **UI text:** the data limit hint ("Stops downloads and uploads… Counts what Mergelane downloads and uploads on
    it"), the reset-usage confirmation, slow mode's hints in Speed & data limits and Settings › General, and the
    sidebar switch's tooltip. With slow mode on, the dialog's list no longer shows the total upload limit it
    replaces.
  - **Tests:**
    - Vitest: `LimitsDialog` (14, 1 new), `SettingsScreen` and `WindowChrome` (new assertions). Lines:
      `LimitsDialog` 97.4%, `SettingsScreen` and `WindowChrome` 100%. Full run 311 passed.
    - `e2e/limits.spec.ts` (3 new): b's data limit reached by uploads alone (downloads over a, uploads over b), and
      nothing more goes out over b; slow mode holds uploads to 32 KB/s, with a control (the total speed limit at
      the same speed) that runs past it. Each new test failed on unchanged `main` code, and the data limit test
      failed without the `uploadOnly` check. Stable over 3 repeats. `limits` and `torrent` specs: 33 passed.

- **0.3.0 release, pull request** (branch `release-0.3.0`): version 0.3.0, and its CHANGELOG section rewritten for
  users from the M3.2–M3.7 entries (one contradiction removed: an Added line still said uploads don't count toward
  data limits). `notes.mjs --check` passes.
  - **Next, after the merge:** `local-release.mjs --version 0.3.0` on `main`, then the same with `--upload`, which
    makes the draft.
  - **To test the in-app update:** 0.2.0 must be installed, and 0.3.0 must be published. A draft is invisible to
    the update check, which uses GitHub's API without a token. 0.2.0 itself is still a draft.

- **M3.9 New download's When** (branch `m3.9-when`, ADR-0044, decided unattended for the owner's review). Built the
  design's "When: Now / Add to queue / At a time", which M3.1 pull request 5c left out.
  - **Engine** (`downloadManager.ts`): `StartDownloadRequest.when` (`{ kind: 'queue' }` or `{ kind: 'at', at }`),
    checked by `shared/startAt.ts parseWhen`. Add to queue makes the download `queued` with `held`: `pump` passes
    over it until a run ends (`launch`'s `pump(true)`) or Start now. At a time saves `startAt`; a timer looks at the
    clock at least once a second while one waits and moves a due one to the front of the queue. Both are saved in
    the manifest and come back waiting after a relaunch; a time missed while Mergelane was closed starts at launch
    with `missedStartAt`. `resumeDownload` on a planned download is Start now; pausing one clears its plan.
  - **UI:** the sheet's When row (segmented control, time field, the hint under Add to queue, a warning when the
    schedule holds the time), the button ("Add to queue", "Start at 1:00 AM"). Rows: "Starts at …",
    "Started late". Details: when a queued one's turn comes, or why it started late. A new `start` action ("Start
    now") on rows, menus, the toolbar and the details header.
  - **Tests:**
    - Vitest: `shared/startAt` (14, fake clock) and `utils/downloadActions` (8) are new and in `COVERED`; new tests
      in `NewDownloadDialog` (4), `DownloadsScreen` (1) and the Inspector (3). Lines: `startAt` and
      `downloadActions` 100%, `NewDownloadDialog` 99.1%, `DownloadsScreen` 98.9%, `InspectorProgress` 98.4%. Full
      run 341 passed.
    - `e2e/downloadWhen.spec.ts` (3, `@smoke`): Add to queue doesn't start with room to spare until Start now, and
      gets its turn when a running download ends; At a time from the sheet sets the next 2-hours-ahead time, and
      one 4 s ahead waits, then starts on its own; a far time can't be used. After a relaunch the queued and
      later ones still wait, and one whose time passed while closed starts with "Started late" and the details
      note. With `scheduleQueue`, `ui` and `concurrency`: 48 passed.
  - **Not built:** the Dashboard's waiting list still says "Waiting for a turn" for a download with a start time; a
    date field (the engine already takes up to 7 days ahead).
- **Test clean-up** (branch `test-cleanup`): three test fixes, no change users see apart from one 4 px jump.
  - **Torrent tests no longer leave folders in the temp folder.** `torrentSwarm.ts` made a folder for every seeder
    (`mergelane-seed-*`), every leecher (`mergelane-leech-*`) and every `.torrent` file (`mergelane-torrent-*`), and
    never removed them; 558 had piled up. A swarm now removes its folders at `stop()`, which every spec calls in a
    `finally` or `afterEach`, so a failing test cleans up too. A test that times out before `stop()` is cleaned up
    when its worker exits. `torrentProbe.spec.ts` seeded into webtorrent's shared `/tmp/webtorrent` (6 files a run)
    and left one `.torrent` folder; it now uses folders of its own and removes them after each test. The app itself
    leaves nothing: its magnet lookup deletes its store (`destroyStore: true`).
    - Proof: `torrentProbe`, `torrent`, `limits`, `openLinks`, `removal`, `selection`, `scheduleQueue` and `ui` run
      one at a time: 0 such folders before and after each, and no `/tmp/webtorrent`. A throwaway spec that failed on
      purpose, and one that timed out without calling `stop()`, left nothing either. Before the fix, one
      `torrentProbe` run left 1 folder and 6 files.
  - **23 more spec files run in CI's smoke job** (`@smoke`). Of the 25 files without a tag, each was run three
    times in a row, alone; 23 passed every time in under 60 s and are now tagged.
    - Two of them failed every time, and are fixed:
      - `selection.spec.ts`: selecting a download moved the list up 4 px. The selection toolbar (56 px) is shorter
        than the header it replaces (60 px: title, summary, padding and rule). An app bug since the M3.1 list
        redesign; nothing ran the test. Both are now 60 px (`min-h-15`), and the test passes.
      - `clipboardOffer.spec.ts`: the test that uses the real clipboard put its HTML back as `text/html`, which
        adds a `<meta charset='utf-8'>` each time. So it failed whenever the clipboard held HTML, and grew the
        owner's clipboard by 22 bytes per run. It now writes the raw pasteboard HTML back (checked: the clipboard
        is byte-for-byte the same after three runs). The owner's clipboard was put back as it was.
    - Left untagged: `chaos.spec.ts` (already tagged `@chaos`; random sequences, so a red run may not be the PR's
      fault; no CI job runs `@chaos` yet, so a nightly job is worth adding) and `sparseFile.spec.ts` (Windows only:
      it always skips on macOS; an upstream leftover).
    - The smoke suite grows from 480 to 686 tests (`--list`). The slowest added files: `torrent` 41–45 s,
      `hedge` 43 s, `limits` 38 s, `streams` 14–16 s, `torrentProbe` 9 s (4 workers, on the owner's Mac).
  - **Helper acceptance coverage:** `scripts/acceptance/daemon.sh` passed `GOCOVERDIR` only to `run`. It is now
    exported for the commands run as the user, and passed through `sudo` (which clears the environment) to
    `install`, `uninstall`, `cleanup` and the other user's `status`. Checked with `bash -n`, ShellCheck 0.11 and
    `local-root.test.sh` (32 passed); **not run end to end** (it needs root). A coverage-built daemon run locally
    showed that an unwritable `GOCOVERDIR` only prints an error and keeps the exit code, so coverage can't fail a
    check. The launchd-run copy that `install` starts still writes none (launchd starts it, and it is killed with
    `kill -9`).

- **Remove helper** (branch `remove-helper`, ADR-0046; resolves the Phase 2 follow-up "no Remove helper button").
  - **UI:** Networks › Other apps › System merge ends with "Remove helper…" while the helper is installed, and a
    confirmation that says merging turns off, the Mac asks for the password, and downloads keep working. The
    result (removed, password prompt canceled, or failed with the reason) stays in the section.
  - **Main:** `main/daemon/removal.ts` turns merging off first (`disable`), then runs the bundled helper's
    `uninstall` through `osascript -e 'do shell script "…" with administrator privileges'` (one prompt). A
    dismissed prompt turns merging back on if it was on. No daemon (Go) change: `uninstall` already boots the
    LaunchDaemon out, cleans up routes and deletes both files.
  - **Test seam:** `MERGELANE_E2E_ADMIN_PROMPT=allow|cancel|fail:<reason>` records the osascript argv and runs
    nothing (ignored by packaged builds). `MERGELANE_E2E_DAEMON_INSTALLED` is now read live.
  - **Tests:**
    - Vitest: `SystemMergeSection.test.tsx` (17), with `SystemMergeSection.tsx` and `useSystemMerge.ts` added to
      `COVERED` at 100% of lines. Full run (with `main` merged): 358 passed.
    - `e2e/daemonApi.spec.ts` (7 new, Node side): the uninstall command's exact text and quoting (decoded back by
      AppleScript and split by /bin/sh, nothing run), osascript failure parsing, and the removal order against
      the fake daemon (off before the prompt; back on after a cancel; failure; a stuck or silent helper).
    - `e2e/systemMerge.spec.ts` (5 new, @smoke): the exact recorded argv, merge off first, Install offered after;
      Cancel in the dialog; a dismissed prompt; a failure with its reason; a development build without the seam;
      no Remove button without the helper. With `daemonApi`: 42 passed. `dashboard` and `diagnostics`: 10 passed.
  - **Not checked:** the real password prompt, bootout and file removal. They need a manual check on the owner's
    Mac with a packaged build; no test ran them.

- **M3.10 link priorities** (branch `m3.10-priorities`, ADR-0045; the roles are the owner's choice of 2026-11-11,
  the details decided unattended for the owner's review). Each network's role for downloads: Use, Standby, Don't
  use.
  - **Engine:** `NetworkPreference.role` (`'standby'`, `'never'`; left out is Use). `shared/networkRoles.ts`:
    `roleOf`, `sanitizeRole` (main's settings sanitizer), `byRole` (a file that can't be split gets a Use network
    first) and `networkStatuses`, which `DownloadManager.reconcile` now uses for every network status. New statuses
    `standby` (held back while one of the download's Use networks is on or still trying) and `unused` (Don't use).
    Routing wins over roles; torrent uploads routed to a Standby or Don't use network still go out over it
    (`uploadOnly`). `off` keeps its old meaning (left out of new downloads); picking a role on Networks clears it.
  - **UI:** the Networks line's switch is now a pop-up button with the three roles, each with what it does; line
    status texts for Standby and Don't use; the header counts standby networks. New download: Don't use unticked
    and unpickable, Standby tagged; a note when every network is Don't use. Details texts for the new statuses.
  - **Tests:**
    - Vitest: `shared/networkRoles` (21, new) and `NetworkRoleMenu` are in `COVERED`; `NetworksScreen` (the
      switch test rewritten for the pop-up, 2 new) and `NewDownloadDialog` (3 new). Lines: `networkRoles`,
      `NetworkRoleMenu`, `networkStatus` and `NetworksScreen` 100%, `NewDownloadDialog` 99.2%. Full run 367 passed.
    - `e2e/networkRoles.spec.ts` (2, `@smoke`): a Standby b carries nothing while a is connected, takes over when a
      drops, and stops once a is back; Don't use never carries, Standby carries when no network is Use, and both
      roles, picked through the Networks pop-up, survive a relaunch. `e2e/torrent.spec.ts` (1 new, `@smoke`): a
      Standby b downloads nothing while a is connected, yet carries the uploads routed to it. With `routing`,
      `liveNetworks`, `torrent` and `ui`: all passed.
  - **Not proven:** real hardware (an iPhone's tethering dropping); system merge has no roles.
- **Follow-ups: the mux test flake and the Dashboard's start times** (branch `followups-mux-dashboard`).
  - **`e2e/mux.spec.ts` "joins H.264 and AAC…" flake:** not timing and not the app. Playwright splits a fully
    parallel file that has afterAll hooks into one group per worker (40 tests, 4 workers: groups of 10) and runs
    afterAll at the end of each group. The file's afterAll deleted its scratch folder but kept the promise of the
    test media made inside it, so a worker that went on to a second group of the file handed the first real-FFmpeg
    test of that group (always this one, the 31st) paths that no longer existed: "the video track is missing".
    The failed test restarts the worker, so the rest of the group passed. It shows under load because a busy run
    is when one worker picks up two groups. The afterAll now forgets the media with the folder.
    - Before: `--repeat-each=10 --workers=4`, no extra load: 3 of 10 copies failed, all with that message.
    - After: five runs of `--repeat-each=10 --workers=4` (2,000 test runs, this test 50 times), 0 failed: two
      with no extra load, three with 12 `yes` processes running (load average 68–90).
  - **Dashboard:** a download with a start time said "Waiting for a turn" in the Dashboard's Downloading list. It
    now says "Starts at 1:00 AM" (or "tomorrow at …"), and a download that started late says "Started late", in the
    download list's words: `activeDetail` in `utils/dashboard.ts` uses `describeStartAt` and the new `STARTED_LATE`
    from `shared/startAt.ts` (the list uses it too). The section's clock ticks every 30 s, as the list's does.
  - **Tests:** Vitest `utils/dashboard.test.ts` (5; `activeDetail` fully covered; the rest of `dashboard.ts` stays
    covered by `e2e/dashboardModel.spec.ts`, so it isn't in `COVERED`). Full Vitest run: 363 passed.
    `e2e/downloadWhen.spec.ts` now checks the Dashboard row too (it fails on the old Dashboard). `downloadWhen`,
    `dashboard`, `dashboardModel` and `mux`: 64 passed.
- **0.2.0 and 0.3.0 published** (2026-11-12, owner's go-ahead). 0.3.0 is GitHub's Latest.
- **Windows version started** (branch `windows`, owner's go-ahead 2026-11-12, ADR-0053). Windows 10 and 11, x64 and
  arm64, free tools only, CI paused for both platforms, Safari postponed. W0 done on the branch: CLAUDE.md's
  platform, signing, architecture, testing and laptop-safety rules; ADR-0053; `docs/WINDOWS-PLAN.md` (W1 app and
  in-app merging, W2 extension bridge, W3 media tools, W4 installer and updates, W5 system-wide helper, W6 hardware).
  The daemon cross-compiles for Windows except for the removed Windows files; `mergelane-nmhost` already builds.
- **W1, pull request a: the Windows test kit** (branch `w1-test-kit`, 2026-11-12; W1's seven pull requests are listed
  in `docs/WINDOWS-PLAN.md`).
  - **macOS baseline on `windows`** (this Mac, the `mergelane-windows` worktree after its own `npm ci`): lint,
    typecheck and format clean; Vitest 407 passed (lines 99.21%); daemon `go vet`, staticcheck and `go test -race`
    all ok; e2e smoke 710 passed, 1 skipped (a Windows-only test), 0 failed. A shell started from VS Code carries
    `ELECTRON_RUN_AS_NODE=1`, which makes every e2e launch fail; run Playwright without it (`scripts/ci/local.mjs`
    already removes it).
  - **The kit** (ADR-0054, `docs/WINDOWS-TESTING.md`): `node scripts/windows/kit.mjs` cross-builds the Go test
    programs (`go test -c -cover -trimpath`, x64 and arm64) and writes `dist/windows-kit/` and its zip, with
    `test-kit.ps1` (Windows PowerShell 5.1, ASCII only), `Run test kit.cmd` (`-ExecutionPolicy Bypass` for that
    run only) and `kit.json` (SHA-256s). On the laptop the script reads Windows, the chip and Smart App Control,
    guards Downloads, runs the programs and writes a report; `node scripts/windows/report.mjs` reads it here. Its
    first kit holds the browser-bridge helper's two packages (they already build for Windows), marked "not yet"
    until W2.
  - **Tests:** `scripts/windows/kit.test.mjs` and `report.test.mjs`, 45 passed; lines `kit.mjs` 99.2%,
    `report.mjs` 98.9%. They include static safety checks of `test-kit.ps1`.
  - **Not proven:** the PowerShell script has not run anywhere yet; its first run is on the owner's laptop.
  - **Next:** the owner runs the kit and pastes the report (it answers the chip and Smart App Control questions);
    then W1b, the daemon building for Windows.
- **W1, pull request b: the daemon builds for Windows** (branch `w1-daemon-builds`, 2026-11-12).
  - **Builds and checks:** `go build`, `go vet` and staticcheck pass for `windows/amd64`, `windows/arm64` and macOS.
  - **From Net Merge `2b333a3`:** `nics/{counters,egress,info}_windows.go` (adapters from `GetAdaptersAddresses`,
    byte counters, `IP_UNICAST_IF` egress), `state/replace_windows.go`, and `platform_windows.go` without its
    tray-only helpers. Recorded in `docs/UPSTREAM.md`.
  - **Not yet on Windows (W5):** the Wintun engine. `tun_windows.go` refuses before any adapter or route exists;
    the routing-table and VPN reads fail, so the guard refuses; `run`, `install` and `uninstall` say "System merge is
    not available on Windows yet". `cleanup` stays.
  - **Mac-only tests behind build tags, none removed:** `routemark` and `vpnguard` tests (`darwin`), and two `api`
    tests that need umask and socketpair (`!windows`, in `server_unix_test.go`). `cmd/fakevpn` is `darwin`-only.
  - **Tests:** on the Mac, the platform gate in `tun` and the command gate in `dispatch`; `go test -race ./...` all ok,
    total 82.5%. Windows-only tests for every new Windows file, run by the kit, which now holds 12 packages per chip
    (24 programs). Their coverage comes back in the kit's report.
  - **Next:** the owner runs the kit; failures in packages without "not yet" get fixed in this pull request.
- **W1, pull request g: the Windows app builds on the Mac** (branch `w1-unpacked-build`, 2026-11-12).
  - `npm run build:win` / `build:win:dir` (in `app/`) package Mergelane for Windows x64 and arm64 on this Mac, with
    no extra tools. `electron-builder.win.yml` extends `electron-builder.yml` with the Windows-only file rules:
    electron-builder replaces the shared `files` list with a platform's own one, but `extends` adds to it.
  - **Native modules:** koffi keeps only `win32_<arch>`; bufferutil, utf-8-validate, utp-native and
    fs-native-extensions use their Windows prebuilds, not this Mac's `build/Release`. Arm64 has no prebuild for
    the first three; their callers fall back to JavaScript (checked: ws, webtorrent's `lib/utp.cjs`).
  - **The Mac app is unchanged:** a `--mac --dir` build has the same native files as before (koffi `darwin_arm64`
    only). The shared koffi rule uses `${os}32_${arch}`, which matches nothing on macOS.
  - `scripts/windows/build-helpers.mjs` builds `mergelane-daemon.exe` and `mergelane-nmhost.exe` per chip into
    `daemon/bin/win-<arch>/`, which `win.extraResources` ships.
  - **Kit:** it now carries the unpacked app per chip and opens it once with a throwaway profile
    (`--user-data-dir` in its `results` folder), waits for the window and closes it. A run with its own
    `--user-data-dir` no longer registers `mergelane://`.
  - **Tests:** `build-helpers.test.mjs` (new), kit and report tests: 59 passed; lines `build-helpers.mjs` 97.6%,
    `kit.mjs` 99.3%, `report.mjs` 99.0%.
- **W1, pull requests c to f: the app on Windows** (branch `w1-app-on-windows`, 2026-11-12). One pull request for
  the four, since each is small and they touch the same files.
  - **Networks (c):** `shared/windowsAdapters.ts` hides virtual adapters (Get-NetAdapter's `Virtual`,
    `HardwareInterface`, and VPN or hypervisor drivers by description) and reads each adapter's kind from its
    physical medium; tethered iPhones (Apple Mobile Device Ethernet) and Android phones (RNDIS, NCM) are `usb`.
  - **Pinning (d), ADR-0055:** on Windows a download socket is pinned by its source address, which Windows'
    default strong host model honours (Microsoft Learn, `MIB_IPINTERFACE_ROW`); `deviceBindingSupported()` is true
    there with nothing loaded. CLAUDE.md's Windows rule now says so.
  - **Paths (e):** `sanitizeFileName` takes the platform, and Windows' reserved characters, device names and
    trailing dots are tested on the Mac (`e2e/windowsFileNames.spec.ts`). Plexo's sparse-file module was already
    there.
  - **Windows habits (f):**
    - the notification-area icon with the merged speed in its tooltip; a click opens the window, and closing the
      window with downloads running doesn't add a second icon;
    - Open at login in the user's Run key, with `--opened-at-login` telling a login launch apart
      (`shared/loginItem.ts`);
    - the window buttons in the theme's colours, and each content header kept clear of them with the Window
      Controls Overlay variables;
    - Liquid Glass as acrylic from Windows 11 22H2 (build 22621), solid before (`shared/windowMaterial.ts`), and
      Settings says which;
    - "this PC", File Explorer, the notification area, Ctrl+, and Windows' Settings paths in the interface
      (`platformWords.ts`).
  - **Diagnostics:** zipped with Windows' own `tar.exe`, the helper log from ProgramData, and Windows paths
    hidden like macOS ones (`C:\Users\name\…`, other disks).
- **W2: the browser bridge on Windows** (branch `w2-browser-bridge`, 2026-11-12, ADR-0056).
  - **Pipe:** the app serves the bridge on `\\.\pipe\mergelane-browser-<hash of its folder>`; the host dials it as an
    overlapped file (deadlines work). The app, the host and the kit compute the same name, tested against
    `shared/fixtures/browser-pipe.json`.
  - **Registration:** manifests in `%APPDATA%\Mergelane\NativeMessagingHosts` and an `HKCU` key per installed Chrome,
    Edge or Firefox (`reg add`, as their docs give it); none for a test run. Chromium, Brave and Vivaldi document no
    Windows key: "not supported yet" there.
  - **Host on Windows:** the browser's path from `QueryFullProcessImageName`; wake starts `Mergelane.exe` with
    `CREATE_BREAKAWAY_FROM_JOB` (MDN), falling back to a start inside the job.
  - **Settings › Browser extensions:** finds the browsers in the program folders, opens them, and speaks of this PC
    and File Explorer.
  - **Kit:** the browser-bridge packages now must pass (no "not yet"); after the window opens, the kit asks the
    bridge's pipe for its health, as the Mac's package test does.
  - **Tests:** Go `nmhost` 98.8% (macOS), with Windows tests for the pipe, the browser's path and the launch; Vitest
    `browserPipe.ts` and `browsers.ts` 100%; Playwright `nativeHost.spec.ts` (Windows registration, 7 passed).
- **W3: video and media tools on Windows** (branch `w3-media-tools`, 2026-11-12, ADR-0057).
  - `tools-windows-x64.json` / `tools-windows-arm64.json`: yt-dlp's unpacked Windows builds, Deno's Windows zips,
    and FFmpeg built here with llvm-mingw 20261020 and zlib 1.3.2, all pinned by SHA-256, the same versions as on
    macOS. `npm run fetch:media-tools:win` fetches and builds both chips into `app/resources/bin-win/`.
  - `fetch.mjs`: a manifest's target (`platform`, `arch`); `.exe` names and the PE header's chip on Windows; a
    build's pinned `buildInputs` and `buildArgs`, part of its stamp.
  - FFmpeg for Windows: the macOS build's component lists word for word, the LGPL guard from `config.h`, only
    Windows' own DLLs imported (checked); x64 without hand-written assembly (no nasm). About 1.5 minutes per chip.
  - The Windows app ships them (`win:` extraResources); `tools.ts` `WINDOWS_TOOL_PROGRAM` finds them.
  - Licences: yt-dlp's Windows third-party list and zlib's licence added; THIRD-PARTY-NOTICES.md has an "On
    Windows" section.
  - **Tests:** `fetch.test.mjs` 71 passed, `fetch.mjs` 99.4% lines; `e2e/mux.spec.ts` checks the Windows manifests
    against `WINDOWS_TOOL_PROGRAM` and the `win:` section.
- **W4: the Windows installer, updates and releases** (branch `w4-installer`, 2026-11-12, ADR-0058).
  - **Installer:** one per-user NSIS installer per chip, `Mergelane-<version>-<x64|arm64>-setup.exe`, no
    administrator password, opens Mergelane afterwards. A chip list under `win.target` packed both chips into one
    installer, so the chip now comes only from `--x64` / `--arm64` (`npm run build:win` builds both, one at a time).
  - **Open with:** `build/installer.nsh` adds Mergelane to Open with for `.torrent` and `.nzb` (per-user ProgIDs and
    `OpenWithProgids`, never the default). No `magnet:` handler: Microsoft documents the non-default registration
    only machine-wide (ADR-0058).
  - **Uninstall:** removes the Open with entries, the browsers' host keys and manifests, `mergelane://` and the Open
    at login entry; skipped during an update.
  - **Updates:** Settings › Updates picks the installer for the PC's chip, checks its SHA-256, starts it and quits.
  - **Releases:** `local-release.mjs` and `release.yml` build the Windows helpers, media tools and installers after
    the Mac app, check them with the new `scripts/windows/check-build.mjs` (each program's chip, the version, the
    fuses), and attach the installers and the Windows sources; the notes gain "Install on Windows".
    `--mac-only` is for dry runs only.
  - **Kit:** installs each installer silently into its own folder, checks the window, the bridge, both helpers'
    versions (the Mac can't read them: no `-ldflags` in `-trimpath` build info) and Open with, uninstalls, and
    checks nothing is left.
  - **Tests:** repo-checks 406 passed (`check-build.mjs` 98.8%, `local-release.mjs` 99.7%, `notes.mjs` 99.5%,
    `sources.mjs` 97.9%, `kit.mjs` 99.4%, `report.mjs` 99.1%); Vitest 444 passed (`releases.ts` 100% lines);
    lint, typecheck and format clean; both installers built here and passed `check-build.mjs`.
  - **Proven only on the laptop:** the install, SmartScreen's prompt, Open with, the uninstall, and an update
    (which needs two Windows releases).
- **W5: System merge on Windows** (branch `w5-system-helper`, 2026-11-12, ADR-0059).
  - **Engine:** Net Merge's Wintun engine re-imported (`internal/tun/tun_windows.go`): the `mergelane` adapter with
    its own GUID, `/1` capture routes that never outlive a restart, the strong-host fix kept in the state folder.
    `wintun.dll` 0.14.1 per chip, pinned by wintun.net's SHA-256 (`build-helpers.mjs`), shipped with its licence.
  - **Service:** `install` copies the helper and `wintun.dll` to `Program Files\Mergelane` and registers the
    LocalSystem service `mergelane-daemon` with restarts after a crash (`internal/winsvc`); `uninstall` removes it
    all. State and log in `ProgramData\Mergelane\daemon`, locked to SYSTEM and Administrators.
  - **API:** the same protocol over `\\.\pipe\mergelane-daemon` (go-winio), open only to SYSTEM, Administrators and
    the installing user. The API server now serves any connection type; its tests run over the pipe on Windows.
  - **VPN guard:** the routing table from `GetIpForwardTable2`; tunnels told by adapter type or a `/1` split;
    Windows' own VPN connections count as on.
  - **App:** install and removal through Windows' administrator prompt (PowerShell `Start-Process -Verb RunAs`),
    with the user's SID and a `--report` file for the result; Windows wording for the prompt.
  - **Kit:** every daemon package counts on Windows now; an opt-in System merge test (administrator, after YES)
    installs the helper, merges, kills it to check the restart and cleanup, and always removes it again.
  - **Tests:** Go `-race` all packages pass; staticcheck clean for macOS and both Windows chips; 26 Windows test
    programs compile; `rib/windows.go`, `tun/weakhost.go`, `api/pipesddl.go` 100%, `winsvc` 96%; Vitest 450 passed
    (`windowsHelper.ts` 100%); e2e smoke 724 passed (`windowsAdmin.spec.ts` 6); repo-checks 415, daemon job 638.
  - **Proven only on the laptop:** the service, the pipe, the adapter, the routes, the crash restart and the
    administrator prompt (the kit's System merge test).
- **W6 prepared: the hardware run and the accessibility checklist** (branch `w6-hardware-prep`, 2026-11-12).
  - `scripts/windows/hardware-test.ps1` (in the kit, with `Run hardware test.cmd`): the Mac suite's checks on
    Windows, over the helper's pipe, as the owner: spread and sticky shares, unplug and reconnect, sleep, a VPN, a
    crash (one administrator command it shows), and everything put back.
  - `docs/WINDOWS-ACCESSIBILITY.md`: Narrator, keyboard only, contrast themes, transparency and animation off, text
    size and display scale.
  - **Tests:** `kit.test.mjs` checks the script ships, needs no administrator rights, writes only its report, asks
    before each optional step and puts the helper's settings back in its `finally` block.
- **W7a: the Windows 11 look** (branch `w7-windows-window`, 2026-11-13, ADR-0060; the owner asked for the
  redesign's Windows study to be fully in the code).
  - Mica behind every theme from Windows 11 22H2 (`backgroundMaterial: 'mica'`), the study's ground without it;
    Liquid Glass only on the Mac (a saved choice opens as Porcelain on Windows and stays saved).
  - The 32px Windows title bar (icon, "Mergelane" in Segoe UI Variable, dimmed while inactive; Windows draws the
    caption buttons), the navigation pane with a 4px backplate and a sliding 3×16px accent pill, the content on its
    own layer.
  - Windows geometry (8px overlays, 4px in the page and tooltips, 6px segmented tracks), Fluent switches, buttons
    that dim when pressed, an accent underline on a focused field (the Downloads search box is a field now).
  - Words: "Start with Windows", Task Manager's CPU note, Windows' administrator approval for an update.
  - Test knob `MERGELANE_E2E_RENDERER_PLATFORM=win32` renders the Windows look on the Mac.
  - **Tests:** Vitest 461 passed, every file in `COVERED` at 90% or more (WindowChrome, themes, windowMaterial,
    SettingsScreen, OnThisMacSettings at 100%; UsagePanel 96%; colour 97%). New `e2e/windowsLook.spec.ts`
    (5 tests: the real stylesheet in Chromium). Smoke: 729 passed, 1 skipped; ~/Downloads untouched.
  - **Proven only on the laptop:** Mica, the caption buttons and snap layouts (`docs/WINDOWS-TESTING.md`, "The
    Windows look").
- **W7b: Mergelane in Windows' notification area** (branch `w7-windows-tray`, 2026-11-13, ADR-0061; the rest of the
  redesign's Windows study).
  - The icon is the blue mark alone (`resources/tray.ico`, 16–64px, from `brand/tray/render.mjs`), loaded from its
    unpacked copy; `check-build.mjs` checks it ships.
  - Tooltip "Mergelane: … merged"; a click opens the flyout (merged speed, each network as the sidebar shows it, Open
    Mergelane, Pause all) beside the icon; a right-click opens the menu (Open, Pause all downloads while something
    runs, Merge for every app with the helper, Settings, Exit); a double-click opens the window.
  - New: `DownloadManager.pauseAll`; Settings' Windows switch "Keep running in the notification area when I close
    the window" (closing the window keeps Mergelane there; off, it quits unless something runs, as before).
  - Fixed before merge: the flyout's hidden window could have kept Mergelane running after the switch was turned off.
  - **Tests:** Vitest 482 passed; `trayFlyout.ts`, `TrayFlyout.tsx` and `useTrayStatus.ts` join `COVERED`
    (100%, 100% and 100% of lines). New `e2e/notificationArea.spec.ts` (6 tests: tooltip, flyout, Pause all, menu,
    Merge for every app against the fake helper, closing the window); with `windowsLook` and `onThisMac`, 30 of 30
    over two repeats. Smoke: 735 passed, 1 skipped; nothing new in ~/Downloads. Windows scripts: 95 passed,
    `check-build.mjs` 98.9%.
  - **Proven only on the laptop:** the icon at each display scale, the real menu, the flyout's place and corners
    (`docs/WINDOWS-TESTING.md`, "The Windows look").
- **README and the repository's social preview** (branch `readme-refresh`, owner's request, 2026-11-12). The README
  described Phase 1 with no release; it now lists what 0.3.x does, how to install and update, and how to build. The
  social preview is `design-system/mergelane/redesign/brand/social/social-preview.png` (1280 × 640, from the app icon
  and Archivo; `render.mjs` there redraws it). GitHub has no API for it: the owner uploads it in Settings.
- **0.4.0** (2026-11-13, owner's go-ahead to merge everything and publish once all is green): the first release with
  Windows, as a preview not yet tried on a Windows PC. `windows` (W1–W7, PRs #74–#84) merged into `main`.
- **System merge audit and real ping** (branch `fix-system-merge-ping`, owner's request, 2026-11-13, ADR-0062).
  - **Audit, owner's Mac, helper 0.3.5, merging on:** every socket classified by its source address (`netstat -anv`)
    and by interface over 90 s (`nettop`). Every app's internet traffic went through the TUN (`utun0`): browsers,
    VS Code, `nsurlsessiond`, `apsd`, DNS (encrypted, to 8.8.4.4:443). On `en0` there was only the daemon's own
    egress plus Bonjour, AirDrop and Continuity, all local network. Payload in step: the daemon took 72.6 MB from the
    internet while apps got 73.2 MB through the TUN in the same 30 s.
  - **Only one network that day:** Wi-Fi. The iPhone wasn't plugged in and no Ethernet was connected, so merged and
    single-link speed were the same (18.5 against 18.3 Mbit/s).
  - **Found and fixed:** ping never left the Mac. tun2socks answered every echo request itself (0.2 ms to 1.1.1.1,
    and a reply from 203.0.113.9, where nobody is). `internal/tun/icmp.go` now relays each ping over a link with
    `engine.Balancer.Echo` and passes back only the real reply. Live, on the real Wi-Fi: 28.6 ms to 1.1.1.1,
    41.8 ms to 8.8.8.8, nothing from 203.0.113.9. Windows keeps the old handler until it can be tried on the laptop.
  - **Tests:** 23 new (`engine/echo_test.go`, `echo_darwin_test.go`, `tun/icmp_test.go`). Full daemon suite
    `go test -race ./...`: 364 passed, 0 failed, 7 skipped (the upstream SOCKS tests that need the `127.0.0.2`
    loopback alias, as before). Statement coverage: `tun/icmp.go` 100%, `engine/echo.go` 98.1%,
    `engine/echo_darwin.go` 92.6% (left: the kernel refusing `IP_STRIPHDR` and `connect`). Windows: builds, vets,
    passes staticcheck and compiles its test programs for both chips.
  - **Not proven yet:** the new helper on the owner's Mac. It needs installing, which asks for the admin password.
  - **Seen, not Mergelane's:** programs started from VS Code can't reach the local network ("No route to host" to
    the router), because VS Code has no Local Network permission (Apple TN3179). The capture routes leave the local
    network on `en0`. `utun0`'s byte counter showed about twice what the links carry (388 MB against 200 MB in
    88 s) while apps got exactly the payload. Not re-sending: the kernel's TCP counters (`sudo netstat -s -p tcp`,
    run by the owner) show 73 MB of duplicate segments since boot against 2.9 GB received in order, about 2.5%. And
    `utun0`'s packet count fits the payload: in 30 s, 26,446 packets carrying 73.2 MB plus 52-byte headers is
    74.6 MB, half of the 149.8 MB its byte counter showed. So macOS counts `utun0`'s received bytes twice. Mergelane
    never reads `utun0`'s counters (`nics.Octets` reads only the links'), so its speeds are unaffected.
- **0.3.5** (2026-11-12, owner's go-ahead): PRs #70 and #71.
- **0.3.4** (2026-11-12, owner's go-ahead): PR #66, the helper update offered at launch.
- **0.3.3** (2026-11-12, owner's go-ahead): PR #63, the sticky first-burst fix, for the second M3.8 run.
- **0.3.2** (2026-11-12, owner's go-ahead, before the M3.8 hardware run): PRs #58 and #59.
- **0.3.1** (2026-11-12, owner's go-ahead to prepare and publish): PRs #49–#56 since 0.3.0. Built and uploaded with
  `scripts/release/local-release.mjs`.
- **New download: the quality list and the wait for a link** (branch `fix-quality-list`, owner's screenshot).
  - **Quality list side by side:** `ui/toggle-group.tsx` never passed `orientation` to Base UI and styled
    `data-vertical`, which Base UI doesn't set (it sets `data-orientation`, per its 1.8.0 types). Vertical groups
    rendered as a row and pushed the dialog body sideways. The wrapper now passes `orientation` (arrow keys follow
    it) and styles `data-[orientation=…]`. The quality list uses a 2px gap instead of `spacing={0}`, whose joined
    segment styles the design doesn't have.
  - **Checking a link:** the preview's place shows a placeholder card (a `role="status"` region that is
    `aria-busy`): its tile's icon spins and its name line glows (`mergelane-glow`), both `motion-safe`, above the
    message.
  - **Tests:** `e2e/streamDownload.spec.ts` checks that the qualities stack, that nothing in the dialog scrolls
    sideways, and that the down arrow moves between them (it fails without the fix). Vitest
    `NewDownloadDialog.test.tsx` checks the placeholder. Vitest: 389 passed. `NewDownloadDialog.tsx` has 99.15% of
    its lines covered and `toggle-group.tsx` 100%. Smoke and extension: 720 passed, 1 skipped. In an earlier run,
    `ui.spec.ts` "New download says why it has no network" failed once under load; it passed 3 of 3 runs alone.
- **Liquid Glass Clear made clearer** (branch `glass-clearer`, owner's request with a screenshot). In `main.css`, the
  light layers go from 0.12/0.28/0.42/0.5 to 0.06/0.18/0.3/0.42 (window, sidebar, pane, cards), and the dark ones
  from 0.34/0.42/0.5 to 0.24/0.3/0.38. Tinted, solid and the macOS material (`under-window`) are unchanged. Tests:
  `glass.spec` passed, and theme and surface Vitest 52 passed. A screenshot can't show the desktop behind the
  window, so the owner judges the look in the app.
- **Details pane can be closed** (same branch, owner's screenshot). The design's wide layout shows the details
  whenever a download is selected and gave no way to close them. The pane now has a × (`Inspector`'s `onClose`,
  "Close details") and Esc, when no rows are ticked, closes it (`closeDetails` clears the selection), with focus
  back on the row. Tests: Vitest `inspector.test` (the × and Esc) and `DownloadsScreen.test` (Esc order).
  `Inspector.tsx` and `DownloadsPlace.tsx` are at 100%, `DownloadsScreen.tsx` at 98.9%. Full Vitest: 407 passed.
  Smoke: 727 passed, 1 skipped.
- **Networks join running downloads; tunnels hidden** (branch `networks-join-midway`, owner's go-ahead, ADR-0052).
  The owner's iPhone, connected mid-download, wasn't used. A network that connects now joins running downloads
  unless `chosenOff` for that download. One-connection downloads keep to one network. macOS tunnels (`utun` …) are
  no longer listed.
  - Tests:
    - e2e `liveNetworks.spec`: the old "listed off" test now asserts joining, and that a network switched off
      stays off through a drop and return; new tests cover one left out in New download, and a no-range download
      keeping to one network. 10 passed.
    - Vitest `shared/tunnels.test.ts` (100%). Full Vitest: 406 passed. Smoke and extension: 727 passed,
      1 skipped.
- **M3.8 on Wi-Fi + iPhone USB: every check passes** (2026-11-12, 0.3.3 app and helper). The third run
  (`--skip sites,vpn,app,sleep`, about 96 MB) passed:
  - System merge turning on;
  - unplugging and reconnecting the iPhone and Wi-Fi, each with merging staying on;
  - the crash: `sudo kill -9` from a second window; launchd started a new helper, which came up off with no routes
    left, and the internet worked;
  - the put-back.

  With the second run's passes (sites spreading, sticky 98%/100%, Mergelane's own downloads, sleep and wake), every
  check has passed on this hardware. The reports are in `local-ci-logs/` (not in git).
  - **Seen:** after a network goes, a new connection fails for about 2 s and then works (macOS and the helper
    moving over). Connections already on the lost network break, as CLAUDE.md's honest limits say.
  - **Not yet tested, for want of hardware:** Ethernet, Android USB, and a VPN turning on and off. M3.8's exit
    criterion also names Ethernet and a VPN, so it stays open until they can be run:
    `node scripts/hardware/hardware.mjs --skip sites,app` covers them in one run.
- **M3.8, second run** (2026-11-12, 0.3.3 app and helper, Wi-Fi + iPhone USB, `--skip vpn`). Passed:
  - merge on;
  - spread with sticky off (50/50);
  - **sticky on (98% on one network)** and two hosts of one site (100%): the 0.3.3 fix holds on real hardware;
  - different sites spreading;
  - Mergelane's own download on both networks (seen by the owner);
  - both reconnects;
  - sleep and wake;
  - put back.

  Failed, both from the script (branch `hardware-script-fixes`):
  - **"Internet broke" after each unplug:** the internet check asked Cloudflare for 8 MB (its size is in the
    address, so the 1 MB meant was ignored), with 20 s, over the one network left, which was capped at 4 Mbit/s
    and busy. It now fetches 100 kB, retries for up to 30 s, and notes how long it took or the last error.
  - **The crash check ran `sudo` inside the script.** The script's own prompt read the keyboard at the same time,
    so what the owner typed for the password was echoed on screen, and `sudo` got nothing ("kill didn't run").
    The owner was told and advised to change the password if it was the real one. The script no longer runs
    sudo: it shows the command for a second Terminal window and waits.
  - Added `--skip sites`, so a repeat run uses data only for unplug and crash. `hardware.test.mjs`: 27 tests,
    99.8% of lines.
- **Helper update offered at launch** (branch `helper-update-notice`, owner's go-ahead, ADR-0051).
  `HelperUpdateNotice` sits in the sidebar's foot when the installed helper is out of date, with Update… (the same
  admin-prompt install) and Later. It is checked at launch and on focus, and hidden on Networks.
  - Tests: Vitest `HelperUpdateNotice.test.tsx` (6, 100% lines, in `COVERED`), and two e2e tests in
    `systemMerge.spec` against the fake helper. Full Vitest: 404 passed. Smoke and extension: 725 passed,
    1 skipped.
- **M3.8, first run on the owner's Mac** (Wi-Fi + iPhone USB; no Ethernet, Android or VPN at hand). Passed:
  the preflight, merge on, spread with sticky off, different sites spreading, and the put-back after Ctrl-C.
  Failed, and fixed on branch `sticky-first-burst`:
  - **Sticky lost a site's first burst:** 8 connections to a new site at once each got balanced before the first had
    claimed a link (51/49). `Sticky.acquire` now picks and claims the link in one step. Test: 32 concurrent
    first connections land on one link.
  - **The script named networks "en0" only** (the helper sends no kind), so the owner couldn't tell what to unplug.
    It now reads `networksetup -listallhardwareports` and words each step for the kind ("Turn Wi-Fi off", "Unplug the
    iPhone USB cable"). `hardware.test.mjs`: 25 tests.
- **M3.8 real-hardware suite** (branch `m3.8-hardware`, owner's go-ahead, ADR-0050). `scripts/hardware/hardware.mjs`
  is a guided script the owner runs in Terminal.
  - It checks: the preflight, merge on, spread with sticky off, sticky (one site, two hosts of one site, different
    sites), Mergelane's own download (confirmed by the owner), unplugging and reconnecting each network, sleep and
    wake, a VPN on and off, and an optional helper crash.
  - It always puts everything back, and it caps networks at 16 Mbit/s with `setLimit` so the data stays predictable.
  - Tests: `hardware.test.mjs` (23) against a stand-in Mac: 99.7% lines, 95% branches. Run on the owner's Mac: not
    yet; it waits for 0.3.2.
- **Sticky-per-site for system merge** (branch `sticky-sites`, owner's go-ahead, ADR-0048). The helper reads an
  HTTPS flow's server name from its ClientHello and keeps each registrable domain on one link. Flows without a name
  follow their address. Failover moves the site, and 10 minutes idle frees it. The setting is `setStickySites` /
  `stickySites` (protocol 1, additive), on by default, saved in `prefs.json`, with the CLI `sticky-sites on|off`.
  The app shows a switch in Networks › System merge.
  - **Tests:**
    - Go: the parser against real `crypto/tls` ClientHellos (every prefix, edge cases), and a fuzz test: 1.5M runs
      after the fix, plus the corpus input that found the double-dot bug;
    - Go: the site table (eTLD+1, learning addresses, expiry, the cap), `AcquireSticky`, the per-site dial with
      failover on lo0, the TUN proxy's per-site dialing, the controller, the prefs default, the CLI, and the API
      fixtures on both sides. Coverage of the new functions is 88–100%. `forward.go` needs a real utun (root), and
      was already at 0%.
    - TypeScript: Vitest `SystemMergeSection` (100% lines) and `diagnostics`; e2e `daemonApi` and `systemMerge`
      against the fake helper (44 passed).
  - **Needs the hardware suite** (M3.8): a real browser on real links, checking that one site stays on one
    network.
- **The extension saved where the user can find it** (branch `extension-folder`, owner's request, ADR-0047).
  - Install… saves it in Downloads, or the folder chosen with Change… (`extensionLocation`). Every saved copy
    (`extensionCopies`) and the old `<userData>/Browser Extension` folders are refreshed at launch and on each scan.
    A folder of the same name that Mergelane didn't make is left alone. The guide has Show in Finder, Copy, Open
    <browser>, and Copy path on the Load unpacked step, with a ⌘⇧G tip.
  - One-click install isn't possible in branded Chrome: `--load-extension` is gone since Chrome 137, outside
    installs on macOS must come from the Chrome Web Store, and `chrome://` isn't linkable (sources in ADR-0047).
  - **Tests:** e2e `browserExtensions.spec.ts` (3) checks:
    - nothing is saved on opening Settings;
    - Install saves into the test's own Downloads, stamped with the app's version;
    - Show in Finder and Open Chrome are recorded;
    - Change… then saves Firefox's copy there;
    - both copies are remembered;
    - an older copy, and the old Library folder, are refreshed at launch;
    - a stranger's folder is left alone.
  - Vitest: `ExtensionSettings.test.tsx` and `shared/browsers.test.ts`. 397 passed. `ExtensionSettings.tsx` has
    97.6% of its lines covered and `shared/browsers.ts` 100%. `main/browsers.ts` is main-process code, outside
    Vitest here, and covered by those e2e tests.
  - Smoke and extension: 721 passed, 1 skipped. `~/Downloads` unchanged.
  - **Owner to check by hand:** that ⌘⇧G and pasting the path works in Chrome's Load unpacked window, and that Open
    Chrome opens Chrome.
- **The extension's icon** (branch `extension-icon`, owner's request). The extension still had Plexo's icon. Its
  16, 32, 48 and 128 px icons and the grey "off" 16 and 32 px icons now come from the design's `icon-default`
  (details in `design-system/mergelane/redesign/README.md`).
  - Every other place was already on the new icon: the packaged app's `icon.icns` (its sizes compared pixel for pixel
    with the design's exports), `build/icon.png`, the window's `resources/icon-dark.png`, Settings › Updates and the
    menu bar's template icon.
  - **Tests:** Vitest `shared/brandIcons.test.ts` (5) checks these against the design's files, plus every icon the
    extension's manifest and `background.ts` name: it exists, at its size, with transparency, and the off icons are
    grey. It fails on the old icons. Full Vitest: 394 passed. Smoke and extension: 720 passed, 1 skipped. The built
    Chrome and Firefox extensions carry the new files, and screenshots of the popup and options page show them.
- **The extension restyled to match the app** (branch `extension-restyle`, owner-approved, ADR-0049). The popup and
  options page use Porcelain's colours (light and dark from the browser), the app's switch, capsule buttons, field
  and tag, and Settings' groups: sentence-case titles over rounded cards of hairline rows. Focus rings on every
  control, stronger lines with Increase Contrast, no motion with Reduce Motion. Only `popup.html`, `options.html`
  and `ui.css` changed; every id, text, role and label is kept.
  - **Tests:** no extension code changed, so there is nothing new for Vitest to cover. Extension e2e
    (`--grep @extension`): 17 passed. Lint, format and typecheck clean. Screenshots of both pages, light and dark,
    compared with Settings in the app. `~/Downloads` unchanged.
  - **Not checked:** Firefox. The CSS used is supported from Firefox 121, the extension's minimum, per MDN.

### Phase 2 (started 2026-11-10, owner-approved)

**M2.1 browser capture: done, PR #5** (branch `m2.1-browser-capture`). Native messaging, ADR-0021.
- **Host:** `mergelane-nmhost`, 98.7% coverage.
- **App:** the 0600 Unix socket bridge, with host manifests for Chrome, Chromium and Firefox.
- **Extension:** talks through `sendNativeMessage`, with a fixed ID.
- **Proven locally, end to end in Chromium** (`e2e/extension.spec.ts`):
  - the fixed extension ID;
  - extension → host → app;
  - a clicked download handed over and the browser's copy cancelled.
- **Smoke suite:** 180 passed.
- **Not done:**
  - Firefox is registered but not tested end to end.
  - Moving the extension to a top-level `extension/` was deferred again: no benefit yet, and it would duplicate
    the toolchain (ADR-0014).
  - Publishing the extension needs a Chrome Web Store developer account, which has a one-time fee: owner decision.

**M2.2 video: in progress** (branch `m2.2-media`).
- **Done:**
  - YouTube options review (`docs/YOUTUBE-REVIEW.md`), waiting for the owner's choice;
  - HLS module: 56 tests, 98–100% coverage;
  - DASH module: 49 tests, 100% coverage;
  - yt-dlp and FFmpeg fetch with pinned checksums (ADR-0022, `docs/MEDIA-TOOLS.md`): 29 tests, 98.6% coverage.
- **Also done:**
  - HLS and DASH links download for real: a quality picker, segments over the selected networks, pause and resume
    (also across a relaunch), then muxed by FFmpeg;
  - the extension lists the videos a page loads (ADR-0023; YouTube hosts excluded for now);
  - a manual release workflow (`docs/RELEASING.md`).
- **Local test result:** full smoke suite, 360 passed.
- **Incident, resolved:** an early version of a stream UI test saved 12 test videos into the owner's
  `~/Downloads`. They were deleted by name, the test now uses its own folder, and the folder was checked
  afterwards.
- **Also done:**
  - FFmpeg muxing: 35 tests, 100% line coverage;
  - the daemon's `run` made testable (M2.0): 92.5% coverage.
- **Owner questions:**
  - which YouTube approach (it also decides whether to ship Deno);
  - whether the FFmpeg build source is acceptable;
  - whether to attach GPL sources to releases.

**M2.3 dashboard: done, PR #7** (branch `m2.3-dashboard`).

**M2.4 system merge for daily use: done, pending CI** (branch `m2.4-merge-daily`).
- **Helper:**
  - an optional "Turn back on after a crash" setting, off by default (ADR-0024);
  - links that come back are re-probed from scratch, and their scoped routes re-synced (ADR-0025);
  - a log of the last 50 link changes (`events`);
  - CLI commands `events` and `auto-resume on|off`.
  - Go: vet, staticcheck and `go test -race` pass. New and changed code is 100% covered.
- **App:**
  - an out-of-date helper is detected (version, protocol, or a missing method) and an **Update** button
    reinstalls it;
  - merging that was on before an update is turned back on afterwards;
  - the auto-resume switch;
  - a "Recent network dropouts" list from the helper's event log.
  - Coverage: `snapshot.ts` 100%, `client.ts` 99%. Full smoke suite: 379 passed, 1 skipped (existing).
- **Not proven yet** (needs root in CI, which is paused, or the owner's Mac):
  - a real `kill -9`, launchd restart and auto-resume;
  - how macOS treats the re-synced routes on real interfaces;
  - unplugging, sleep and wake;
  - IPv6 capture in the simulator (still open from the M2.4 plan).

**M2.2 YouTube: done, pending CI** (branch `m2.2-youtube`).
- **YouTube, option A** (ADR-0026, ADR-0030):
  - yt-dlp only, with no cookies or tokens; DRM formats dropped;
  - each network asks for its own addresses through a pinned loopback proxy, then downloads its share;
  - the extension's "Send this video to Mergelane".
- **Deno 2.9.8** ships as yt-dlp's JavaScript runtime (ADR-0029).
- **Our own FFmpeg** (ADR-0028): built from FFmpeg's signed 9.0.2 source, LGPL, stream copy only, 4.1 MB.
- **yt-dlp's unpacked build** (ADR-0031): it starts in 0.25 s instead of about 24 s, after a one-time first start.
- **Sources:** every release attaches the yt-dlp and FFmpeg source, plus our FFmpeg build script (ADR-0027).
- **Tests:**
  - full smoke suite: 428 passed, 1 skipped (existing);
  - script tests: 128 passed;
  - the live YouTube test passed locally (one public test video, temp folder);
  - coverage: YouTube modules 99.4–100%, `fetch.mjs` 99.3%, `sources.mjs` 97.6%, `notes.mjs` 99.5%.
- **Not proven yet** (needs CI or real hardware):
  - two networks with different public IPs;
  - the real `electron-builder` signing of the yt-dlp folder;
  - the FFmpeg build on the CI runner.
- **Open before the first public release:** the notices of the third-party code built into Deno (ADR-0029).

**Finishing Phase 2 on the owner's Mac** (PR #11, merged; ADR-0032, ADR-0033):
- `scripts/ci/local.sh`: all 6 non-root jobs pass.
  - repo-checks: 226 tests;
  - app checks;
  - smoke: 428 passed, 1 skipped;
  - package: build, fuse audit, local package test;
  - daemon: 567 passed, 7 skipped that need root;
  - extension: 16 passed.
- `scripts/ci/local-root.sh`: run by the owner in Terminal. It adds the IPv6 and link-recovery acceptance cases.
  - **First run, 2026-11-11 11:26: no network suite ran.** `go` passed and the netsim unit tests passed (11 + 93).
    The netsim self-test, daemon and app suites all stopped at "the test server did not start".
  - **Cause:** the checkout's path has a space ("Personal Projects"). `scripts/netsim/server.mjs` and
    `scripts/ci/local-root-lib.mjs` compared `import.meta.url` (percent-encoded) with the raw path, so neither ran:
    - the test server exited at once, silently;
    - every check the library makes printed nothing and passed: VPN, address clashes, leftovers, routes, the
      helper's restore, and the summary.
    - CI paths have no space, so CI never showed it.
  - **The Mac was fine afterwards** (checked read-only):
    - the helper's plist and binary have the same SHA-256 as before, and merging is on again;
    - no feth links, netsim addresses or routes, state folders or test processes are left.
    - Not checkable without root: the pf anchor's rules and the dummynet pipes. The next run checks them.
  - **Fixed:**
    - both scripts use the repo's `pathToFileURL(realpathSync(argv[1]))` guard, with regression tests that run them
      from a folder with a space and through a symlink;
    - `with-netsim.sh` compares netsim's pf anchor by its rules, not its name: macOS 27.0.1 kept listing it after
      `netsim.sh down`;
    - the local leak step fails when the leftover route was never added. CI's step already did.
- **The Deno notices** (ADR-0029) are generated and shipped.
- **`local-release.mjs`:** a full dry run built the DMG, zip and sources; nothing was uploaded.
- **Done 2026-11-11:**
  - Root suite, second run: all 11 PASS (PR #11).
  - Merged into `main`, as merge commits:
    - #1–#6 and #8–#11, the tested chain: `main` then equalled the tested commit 91e3815;
    - #12, which keeps the extension test's browser out of `~/Downloads`;
    - #7, the dashboard, after merging `main` into it: one import conflict, and `local.sh` all 6 jobs PASS (smoke 448);
    - #13, the 0.1.0 changelog, rewritten for users;
    - #14, which corrects two README claims also copied into the release notes. "The only network request is the
      update check" was wrong: there is no update check, and the helper probes 1.1.1.1 and 8.8.8.8 on every link.
      "Remove it from Mergelane's settings" was wrong: it is `sudo … uninstall`.
  - **Draft release `v0.1.0`** from 3cd5b3e, built by `local-release.mjs --upload`:
    - fuse audit, packaging test (local mode) and the zip's version check all PASS;
    - six files: DMG, zip, `SHA256SUMS`, and FFmpeg's and yt-dlp's sources with FFmpeg's build script;
    - GitHub's digests match the local build.
- **Next:**
  1. The owner installs `app/dist/Mergelane-0.1.0-arm64.dmg` by hand and tries it.
  2. The owner publishes the draft on GitHub (docs/RELEASING.md, steps 5 and 6).
- **Follow-ups:**
  - `extensionMedia.spec.ts`'s "Send this video to Mergelane" failed once in a full `local.sh` run: the app's link field
    lost its last character. Explained later: test windows took the Mac's focus (see "The two flaky Link-field tests").
  - ~~The app has no "Remove helper" button: Phase 3 candidate.~~ Resolved: Remove helper (ADR-0046, branch
    `remove-helper`).
  - `scripts/acceptance/daemon.sh` sets `GOCOVERDIR` only for `run`, so `install`/`uninstall` show 0% coverage.
    *Fixed in branch `test-cleanup`* (every daemon run now writes coverage); unproven until CI or `local-root.sh` runs it.

**Test isolation fix** (branch `fix-e2e-browser-downloads`): the extension e2e test that clicks a download in
Chromium put the browser's temporary file in the owner's real `~/Downloads` on every run (it came and went, so
nothing was left). Chromium now gets its own home and an existing download folder; three runs and a full
`@extension` run (16 passed) left `~/Downloads` untouched.

**Owner choices for Phase 2:**
- CI stays paused, with no manual runs for now (ADR-0020, reconfirmed 2026-11-11). Everything runs on the
  owner's Mac instead (ADR-0032).
- YouTube: option A with hard limits (ADR-0026); Deno shipped.
- FFmpeg: our own LGPL build (ADR-0028); sources attached to every release (ADR-0027).
- Probes and the quarantine test accepted (ADR-0008, ADR-0013); Telegram removed (ADR-0012, branch
  `m2.6-remove-telegram`: 3,570 lines and four packages gone; smoke 428 passed, 1 skipped).
- Chrome Web Store: later, once Phase 2's installer works.
- Keep the `m1.4-pinning` branch.

### Phase 1 closed, pending the owner's approval

The report is `docs/PHASE-1-REPORT.md` and the proposed next phase is `docs/PHASE-2.md`. On 2026-11-10 the owner
chose to record criteria 1 (for PR #4's build), 2 and the app part of 6 as unproven for now, instead of
starting one manual CI run. The latest build is installed on the owner's Mac (`/Applications/Mergelane.app`); the
helper is not installed yet.

### Not yet proven in CI

CI is **paused** at the owner's request (ADR-0020); runs start only by hand.

- **Criterion 1 (DMG installs and launches):** proven for the app without the bundled helper (PR #2). PR #4's
  version, which bundles the helper, has not been re-run since the pull-request signing fix was merged into
  its branch.
- **Criterion 2 (one file over both links beats the faster link) and the app half of criterion 6:**
  - The first CI run failed at the app's URL probe, which uses the default route, and the simulated server
    wasn't reachable that way.
  - Fixed with `netsim.sh via 1` (`d922698`). Not re-run yet.
  - Run with `gh workflow run ci.yml --ref m1.4-system-merge`.

### Next

- Owner: review `docs/PHASE-1-REPORT.md` and `docs/PHASE-2.md`, merge PRs #1–#4 in order, and answer the
  Phase 2 questions.
- When CI is back on: prove criteria 1, 2 and the app part of 6 with
  `gh workflow run ci.yml --ref m1.4-system-merge`.
- **Daemon `run` coverage:** done in Phase 2, M2.0. `run` was split into testable parts; package coverage went
  from 63.6% to 92.5%, and `run` itself is at 100%.

### Blockers and open questions

- **Owner questions Q2–Q4** in `docs/PHASE-1.md` §4: answered on 2026-11-11 (ADR-0008, ADR-0012, ADR-0013).
- **Link recovery** after `ifconfig down` and `up` doesn't work in the harness yet (ADR-0015). It is not a
  Phase 1 criterion.
- **The helper runs only after the app is approved** (ADR-0019). The admin-prompt install still needs
  real-hardware confirmation.
- **Stale branch:** `m1.4-pinning` on GitHub was replaced by `m1.4-system-merge`. Deleting it needs the
  owner's OK.
