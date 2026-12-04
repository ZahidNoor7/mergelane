# Architecture decisions

Short ADRs. Each records the context, the decision and its consequences. A decision marked **Owner** was made
or confirmed by the project owner; **Proposed** means it follows CLAUDE.md and the Phase 1 plan and stands
until the owner overrides it.

---

## ADR-0001: Import upstreams as verbatim commits

- Status: Proposed (2026-11-10)
- Context: Upstream fixes should stay easy to take later. CLAUDE.md asks for exact SHAs in `docs/UPSTREAM.md`.
- Decision:
  - Each upstream is imported in one commit containing its files unchanged at the pinned SHA, placed at the
    target path.
  - All Mergelane changes come in later commits.
  - Upstream fixes are replayed with `git diff old..new | git apply --3way --directory=<dir>`.
- Consequences: the first PR for each component has a large import commit, which reviewers can skip. Later
  diffs show only our changes.

## ADR-0002: No JS build orchestrator

- Status: Proposed (2026-11-10)
- Context: There are two JS packages (the app and the extension) and one Go module.
- Decision:
  - `app/` keeps Plexo's npm project as it is.
  - `extension/` lives at the top level with its own build script.
  - `shared/` holds the daemon API types and JSON contract fixtures.
  - No Turborepo and no npm workspaces for now.
- Consequences: CI runs each package's own scripts. This can be revisited if the number of packages grows.

## ADR-0003: Ad-hoc signing now, Developer ID later by config

- Status: Proposed (2026-11-10)
- Context: There is no Apple Developer account. electron-builder's `MacConfiguration` documents
  `identity: "-"` as ad-hoc signing, and `notarize` defaults on when credentials exist.
- Decision:
  - `mac.identity: "-"`, `mac.notarize: false`, `minimumSystemVersion: "27.0"`, arm64 only. (The minimum is
    `"13.0"` since ADR-0065.)
  - Developer ID signing will later be switched on by setting `CSC_*` / `APPLE_*` secrets and flipping those
    two fields.
- Consequences: Gatekeeper asks users to confirm once ("Open Anyway"). Auto-update is affected, see ADR-0010.

## ADR-0004: CI runs on the `xcode-27` runner label

- Status: Proposed (2026-11-10)
- Context: The app requires macOS 27. GitHub has no `macos-27` label; the Xcode 27 image runs macOS 27 and is
  arm64 only (GitHub changelog, 2026-10-15). Standard runners are free for public repos.
- Decision: Every macOS job uses `runs-on: xcode-27`. Actions are pinned by commit SHA.
- Consequences: If GitHub adds a `macos-27` label, switching is a one-line change.

## ADR-0005: Daemon control socket and authorisation

- Status: Proposed (2026-11-10)
- Decision:
  - Socket `/var/run/mergelane/daemon.sock`, directory `0755`, socket `0666`.
  - Every request is authorised by the peer uid from `LOCAL_PEERCRED` (`SOL_LOCAL`, `<sys/un.h>`). Allowed are
    uid 0 and the console user's uid recorded at install time.
  - Every message carries a protocol version.
- Consequences: Other local users can connect but are refused, with a stable `NOT_AUTHORIZED` error.

## ADR-0006: Mark the daemon's routes

- Status: Proposed (2026-11-10)
- Context: Upstream cleanup deletes any scoped default route whose gateway matches the primary, which may
  remove routes macOS itself created.
- Decision:
  - Every route the daemon adds carries `-proto2` (`RTF_PROTO2`) and is also recorded in a state file.
  - `cleanup` removes only routes with that marker, plus those in the state file.
- Consequences: Cleanup never touches routes it did not create.

## ADR-0007: Start disabled after a crash

- Status: Proposed (2026-11-10)
- Decision:
  - launchd restarts the daemon (`KeepAlive`).
  - On every start the daemon runs cleanup and stays disabled until asked to enable.
  - The app explains that system merge was turned off after an unexpected stop.
- Consequences: A crash costs the user a click. Auto re-enable may come back behind a setting in Phase 2.
- Update (2026-11-11): the optional setting now exists, off by default (ADR-0024). With it off, this ADR still applies.

## ADR-0008: Faster link health checks

- Status: Accepted by the owner (2026-11-11). Implemented in M1.3 (`daemon/internal/engine/probe.go`).
- Context: Upstream marks a silent link down after about 19 s. Phase 1 requires that new flows avoid a dead link
  within 5 s.
- Decision:
  - Up links are probed every 2 s. A probe dials every target in parallel and fails after 1.5 s.
  - One failed probe moves the link to the "down" tier. A down link is probed every 1 s and rejoins on its
    first success.
  - A connect that times out or finds the host unreachable through a link triggers an immediate re-probe of
    that link (`Scheduler.Suspect`). The link is not sidelined, because the destination may be at fault.
  - Probe targets are configurable (`engine.SetProbeTargets`). They default to upstream's (`1.1.1.1:443`,
    `8.8.8.8:443`, TCP connect only, no data sent); tests point them at the simulated network.
  - Worst-case detection: 2 s interval + 1.5 s timeout + 1 s scheduler tick = 4.5 s, asserted by a unit test.
- Consequences:
  - About one TCP handshake per link every 2 s.
  - A single lost probe briefly demotes a link for new flows only; existing flows are unaffected.
- Owner answer (2026-11-11, PHASE-1 §4 Q3): keep probing public targets. A gateway-only probe would miss "Wi-Fi up,
  internet down".

## ADR-0009: Keep Plexo's HTTP browser bridge in Phase 1

- Status: Proposed (2026-11-10)
- Context:
  - CLAUDE.md's architecture names native messaging.
  - Plexo uses local HTTP on `127.0.0.1:19288–19290` with Origin and Host checks and per-offer tokens.
  - Phase 1 has no extension work.
- Decision: Phase 1 rebrands the HTTP bridge only. The move to native messaging is decided at the start of Phase 2.
- Consequences: No bridge rewrite during the proof of concept.

## ADR-0010: Auto-update off in Phase 1

- Status: Superseded by ADR-0036 (2026-11-11). Proposed 2026-11-10.
- Context: Auto-install of updates on macOS validates code signatures, and ad-hoc signatures differ between
  builds. This is not verified yet, so it is not relied upon.
- Decision: Disable electron-updater's download and install in Phase 1. A check-only GitHub Releases API call
  arrives in Phase 3.
- Consequences: Users update by downloading the new DMG.

## ADR-0011: Repository is public

- Status: Owner (2026-11-10)
- Context: macOS minutes on private repos are billed, and that conflicts with "no paid services".
- Decision: The repository is public, so standard GitHub-hosted runners are free.

## ADR-0012: Telegram source kept, unchanged, for now

- Status: Superseded (2026-11-11). The owner chose to remove the Telegram source (PHASE-1 §4 Q4). Removed on branch
  `m2.6-remove-telegram`:
  - the source, its dialog and its build-time credentials are gone, with the `telegram`, `qrcode` and `big-integer`
    packages, which only it used;
  - Telegram entries an older build saved are dropped when loaded, and their partial data is cleared, never the
    user's finished files (`e2e/recovery.spec.ts`).
- Context:
  - Plexo's Telegram source needs a Telegram account plus API credentials. Plexo injects its own at build
    time; Mergelane has none, so users must enter their own.
  - Removing the feature touches about 25 files, including UI, and widens the diff against upstream
    (ADR-0001).
- Decision: Keep it unchanged in Phase 1. It works only with the user's own Telegram API ID; Mergelane itself
  still has no accounts.
- Consequences: The owner decides before Phase 2 whether it stays.

## ADR-0013: Packaging test launches after the documented quarantine removal

- Status: Accepted by the owner (2026-11-11, PHASE-1 §4 Q2). Confirmed by spike S1.
- Decision: The packaging test proves that:
  - the signature verifies;
  - Gatekeeper's verdict on the quarantined app is "not notarised", not "damaged";
  - the app reaches its ready state after `xattr -dr com.apple.quarantine`, the documented install step.
- Evidence (spike S1, `xcode-27` runner, macOS 27.0.1):
  - For a quarantined ad-hoc app, `spctl --assess` says `rejected`.
  - `syspolicy_check distribution` reports "Adhoc Signed App" (warning) and "Notary Ticket Missing" (fatal),
    not damage.
  - `open` on the quarantined app waits on the Gatekeeper dialog until killed.
  - After `xattr -dr com.apple.quarantine`, `open` launches it.
- Consequences: The one manual click ("Open Anyway") is not automated. `scripts/ci/package-test.sh`
  implements this test.

## ADR-0014: The browser extension stays under `app/extension` in Phase 1

- Status: Proposed (2026-11-10)
- Context:
  - The kickoff lists a top-level `extension/`.
  - Plexo's extension imports the app's shared types (`src/shared/browserBridge.ts`, `types.ts`) and fonts,
    and builds and typechecks with the app's Vite, TypeScript and ESLint.
  - Moving it would need its own package and a second install of the same toolchain, or npm workspaces,
    which changes Plexo's lockfile and packaging.
- Decision: Keep it at `app/extension` in Phase 1, following CLAUDE.md's "keep upstream structure where it
  already works".
- Consequences: Revisit in Phase 2 with the native-messaging decision (ADR-0009), which reworks the extension
  anyway.

## ADR-0015: Simulated links use `feth` pairs, pf `rdr` and dummynet (spike S1)

- Status: Proposed (2026-11-10). Evidence: spike S1 runs 1 and 2 on `xcode-27`.
- Decision: Each fake link N has these parts:
  - `fethN0` (client side, `10.77.N.2/24`), peered with `fethN1` (far side, `10.77.10N.1/30`).
  - A static ARP entry for the gateway `10.77.N.1` on `fethN0`, pointing at `fethN1`.
  - A scoped route `198.51.100.0/24 via 10.77.N.1 -ifscope fethN0`.
  - pf `rdr on fethN1` sends the "internet" server `198.51.100.10:80` to a local server on `10.77.99.1:808N`.
    Replies return over `lo0`.
  - Shaping uses dummynet pipes in the anchor `com.apple/<name>`, applied on `fethN0` out and `lo0` out.
  - pf is enabled with a reference token (`pfctl -E` / `-X`).
- Evidence:
  - Sockets pinned with `IP_BOUND_IF` reach the server through each link, and the server sees each link's own
    source address.
  - Two links together carry more than either alone (38.9 Mbit/s against 16.1 and 23.8).
  - Silent loss (`plr 1`) stops one link while the other continues.
  - An unpinned socket cannot reach the server, because the routes are scoped.
- Limits found:
  - Measured rates sit below the configured ones (16/20 and 24/50 Mbit/s with 100-slot queues), so acceptance
    tests compare against a measured single-link baseline, not the configured rate.
  - After `ifconfig down` and `up`, a link did not carry traffic again even with its route and ARP entry
    re-added. Link recovery is not a Phase 1 criterion, so M1.5 investigates it.
    - Update (2026-11-11): XNU's source shows that `ifconfig down` deletes every IPv4 route that uses the link's
      address, static ones included (the ARP entry, the scoped default and a `via` route), and `up` restores only
      the interface route. `netsim.sh restore` now re-adds all of them. A new `gone` mode destroys and recreates
      the link, so it returns with a new index. Proven only once the root suite runs.
  - pf `reply-to` does not work here: `arp -s` refuses a local address.

## ADR-0016: Harden Electron fuses, and audit them with REA in CI

- Status: Proposed (2026-11-10)
- Context: An REA (`rea-agents` 6.8.0, added at the owner's request) audit of the first packaged build found
  every Electron fuse at its default. That includes `RunAsNode` enabled, which lets anyone run the signed app
  as a plain Node.js interpreter.
- Decision:
  - `electronFuses` in `app/electron-builder.yml` turns off `runAsNode`, the `NODE_OPTIONS` variable and the
    `--inspect` arguments.
  - It turns on cookie encryption, embedded ASAR integrity validation and only-load-from-ASAR.
  - `grantFileProtocolExtraPrivileges` stays at its default, because the UI loads from `file://`.
  - The CI `package` job runs `scripts/ci/audit-fuses.mjs`, which reads the fuse bytes with REA and fails on
    any difference.
- Consequences:
  - `process.fork` from the main process would not work; the app uses none.
  - The audit downloads a pinned REA package in CI. It is a test tool only, never shipped.

## ADR-0017: launchd restarts the daemon within about a second (spike S1)

- Status: Proposed (2026-11-10)
- Evidence: A system LaunchDaemon with `KeepAlive` and `ThrottleInterval 1` restarted 1 s after `kill -9` on
  the runner.
- Context: A process-owned `utun` and its `0/1` and `128/1` routes disappear when the owning process is killed
  with `kill -9`, and connectivity stays intact.
- Decision: The daemon's plist uses `KeepAlive` with a short `ThrottleInterval`. Its startup cleanup
  (ADR-0006, ADR-0007) removes any marked routes left behind.
- Related finding: `scutil --nc list` does not show a VPN made from a plain process's `utun`, so the VPN guard
  must read the routing table and cannot rely on `scutil` alone. The runner also has `utun0`–`utun3` without
  routes, so a `utun` with no default, `0/1` or `128/1` route must not count as a VPN.

## ADR-0018: What the VPN guard counts as a conflict, and how our routes are told apart

- Status: Proposed (2026-11-10). Implemented in M1.3 (`daemon/internal/vpnguard`, `routemark`, `rib`).
- What counts as a conflict:
  - An *unscoped* default, `0/1`, `128/1`, `::/1` or `8000::/1` route on a `utun`, `ipsec`, `ppp`, `tun` or `tap`
    interface that is not the daemon's own.
  - A `scutil --nc list` service that is Connected, Connecting or Disconnecting.
- What does not:
  - Scoped defaults on `utun`. macOS keeps `fe80` scoped defaults on several utuns with no VPN at all (seen on
    the owner's Mac and the runner), and scoped routes capture no traffic.
  - A split VPN that installs only a scoped default is therefore not detected by routes, only by `scutil`
    when it is a Network Extension VPN.
- Route marks:
  - `RTF_PROTO2` is also `RTF_ANNOUNCE`, which XNU uses for published proxy-ARP/NDP entries.
  - So "ours" means the flag plus the shape of a route we add: a /0 or /1, not a host or link-layer entry.
- Off:
  - XNU's `RTM_DELETE` matches by destination and mask only.
  - So `Off` deletes only the capture routes the routing table shows on our own utun. Otherwise it could delete
    another VPN's `0/1`.
  - Proven in CI: criterion 5's "VPN appears while merging is on" case keeps the VPN's routes.
- x/net v0.56.0 reads `rtm_use` as the error field on darwin. `rib.Read` ignores it, with a regression test.

## ADR-0019: The bundled helper runs only after the app is approved

- Status: Proposed (2026-11-10)
- Context: On macOS 27.0.1, running `Contents/Resources/mergelane-daemon` from an app bundle that still carries
  the quarantine flag is killed (exit 137) and shows the "Not Opened" dialog.
- Decision:
  - The app offers the one-time install only from the running app, which the user has already approved with
    Open Anyway (the README's install step). The installer copies the helper to
    `/Library/PrivilegedHelperTools`.
  - `package-test.sh` checks the helper after the approval step.
- Consequences: The admin-prompt install is still to be confirmed on real hardware (Phase 3 hardware runner).

## ADR-0020: CI paused, runs by hand only

- Status: Owner (2026-11-10). Reconfirmed 2026-11-11: CI stays paused, and no manual runs either for now.
- Decision: At the owner's request, `.github/workflows/ci.yml` runs only on `workflow_dispatch`. Pushes and pull
  requests trigger nothing until the owner asks to resume (the original triggers are noted in the file).
- Consequences:
  - The kickoff requires the Phase 1 acceptance criteria to be shown passing in CI. While CI is paused, new
    changes are not proven there.
  - Runs that already passed remain the evidence, listed in `docs/PROGRESS.md`.
  - Start a run with `gh workflow run ci.yml --ref <branch>`.

## ADR-0021: Browser capture uses native messaging (supersedes ADR-0009)

- Status: Owner (2026-11-10)
- Context:
  - Plexo's bridge is an HTTP server on `127.0.0.1:19288–19290` that any local program can reach.
  - CLAUDE.md's architecture names native messaging.
- Decision:
  - The extension talks through native messaging to a small Go host, `mergelane-nmhost`, shipped in the app bundle.
  - The host relays each message to the app over a 0600 Unix socket in the app's Application Support folder.
  - The protocol is in `docs/BROWSER-BRIDGE.md`.
  - The HTTP bridge is removed, including the packaging test's `/health`, which moves to the socket.
  - The app writes the per-user host manifests for Chrome, Chromium and Firefox when it starts. No admin rights.
- Consequences:
  - No network port is open; websites can't reach the bridge; other user accounts can't reach the socket.
  - Limit: a program running as the same user could still launch the host or connect to the socket itself.
    No design can stop software that already runs as the user. The app checks the caller's extension ID as
    defence in depth.
  - The extension's Chrome ID is fixed by a `key` in its manifest.

## ADR-0022: Where yt-dlp and FFmpeg come from

- Status: yt-dlp part accepted by the owner (2026-11-11). The FFmpeg part is superseded by ADR-0028: we build our
  own.
- Decision:
  - yt-dlp: the official `yt-dlp_macos` release (universal, includes arm64), pinned to the hash in the release's
    `SHA2-256SUMS`.
  - FFmpeg: the static arm64 build by Martin Riedl, pinned to its published zip hash and to the hash of the program
    inside it. It publishes its configure line, and its build script is public.
- Evidence and alternatives:
  - ffmpeg.org's only macOS link (evermeet.cx) is Intel-only.
  - osxexperts.net publishes no configure flags.
  - The ffmpeg-static npm package re-ships an old osxexperts build.
- Consequences:
  - Both ship as separate GPL-3.0-or-later executables, with their licence texts in the bundle.
  - Trust in the FFmpeg build rests on one maintainer's server; building FFmpeg in CI ourselves is the alternative.
  - Fetched by `scripts/media-tools/fetch.mjs`, which verifies every hash before anything becomes executable.

## ADR-0023: The extension offers streams the page already loads (option D); YouTube pending

- Status: Proposed (2026-11-10). The YouTube approach is now decided by ADR-0026.
- Decision:
  - The extension observes the HLS and DASH manifests a tab loads (headers only) and lists them in its popup.
  - The user hands one to Mergelane, which treats it like any other link. There is no site-specific logic.
  - YouTube hosts (`youtube.com`, `youtube-nocookie.com`, `youtu.be`, `googlevideo.com`) are not listed until the
    owner chooses an approach.
- Limits: manifests fetched by a site's service worker, built in JavaScript, served from `blob:` URLs or answered
  from Chrome's memory cache are not seen.

## ADR-0024: Optional auto-resume after a crash (follows ADR-0007)

- Status: Proposed (2026-11-11). Implemented in M2.4 (`daemon/internal/state/prefs.go`, `control.Resume`,
  `cmd/mergelane-daemon/run.go`).
- Decision:
  - A new `setAutoResume {enabled}` setting, off by default. The daemon saves it in `prefs.json` in its state
    directory, together with:
    - `wantOn`: the user's last explicit choice (on or off);
    - `cleanExit`: written false at start, true on SIGTERM or SIGINT.
  - A start counts as a crash only when the previous run did not exit cleanly and either left marked routes or
    had `wantOn` set. With no `prefs.json`, the routing table decides alone, as before.
  - After a crash with the setting on, the daemon waits up to 10 s for a link to pass its probe, then runs every
    check that `enable` runs (VPN guard, usable links) and turns merging back on. If any check fails, merging
    stays off and the status reason says why.
  - A clean restart always starts off: a reboot, a logout, or a helper update.
- Consequences:
  - With the user's consent, a crash no longer costs a click.
  - Marked routes left after a clean exit are still cleaned up, but are no longer reported as a crash.
  - After a helper update the daemon starts off, so the app turns merging back on itself if it was on before
    the update.
  - Tested in unit tests only. A real `kill -9`, launchd restart and route re-install needs the root acceptance
    run in CI, which is paused (ADR-0020).

## ADR-0025: Links that come back, and the link-event log

- Status: Proposed (2026-11-11). Implemented in M2.4 (`daemon/internal/engine`, `daemon/internal/tun`,
  `daemon/internal/nics`).
- Context: after unplugging, sleep and wake, or a USB tether reconnecting, a link can disappear and return,
  sometimes with a new interface index. Probe results from before the return could mark it down again, and the
  scoped-route sync could forget or duplicate its own routes.
- Decision:
  - A link that vanishes and returns, or returns with a new interface index, starts again from scratch: state
    unknown, cooldown cleared, counters reset, probed at the next tick. Probe results from before the return are
    discarded when they arrive.
  - The interface index is kept with the link's addresses and swapped atomically, so every pinned dial reads the
    current index.
  - The scoped-route sync tells its own routes from macOS's by the route marker (`RTF_PROTO2`, ADR-0018):
    - macOS's own scoped default: left alone;
    - ours with the right gateway: adopted, even if the sync had lost track of it;
    - ours with an old gateway: replaced;
    - a link whose only default route is scoped: left to macOS.
  - The daemon keeps the last 50 link changes in memory and serves them through a new `events` method (protocol
    v1, additive), oldest first. States: `up`, `unknown`, `down`, `gone`. Reasons: `found`, `lost`, `returned`,
    `address`, `probe-ok`, `probe-failed`.
- Consequences:
  - Failover history can be shown in the app, from the daemon's own record.
  - The history is lost when the daemon restarts.
  - How the macOS kernel treats these routes on real interfaces (down and up, a network change, a tether with
    a new index) could not be checked against an official source. It must be confirmed on the hardware runner.

## ADR-0026: YouTube through yt-dlp only, with hard limits (option A)

- Status: Accepted by the owner (2026-11-11). Review: `docs/YOUTUBE-REVIEW.md`. Implementation: M2.2 YouTube.
- Context: every way of downloading from YouTube is outside YouTube's Terms of Service; the review compared six
  options. CLAUDE.md forbids DRM circumvention and sign-in-only media.
- Decision:
  - YouTube links are resolved by the bundled yt-dlp only (option A). Other sites keep option D: the extension
    offers the HLS and DASH streams a page loads (ADR-0023).
  - No cookies, and no PO tokens, captured or generated. Option B (cookies) is not offered; options C (our own
    googlevideo/SABR client) and F (token replay) are ruled out.
  - Every format marked DRM or "maybe" DRM is dropped.
  - Only links the user pasted or opened. No crawling of playlists or channels.
  - yt-dlp needs a JavaScript runtime for YouTube; Deno ships as a third pinned program (ADR-0029). The app itself
    can't act as Node (ADR-0016).
  - The limits are written into CLAUDE.md.
- Consequences:
  - Some videos will fail: anything that needs a sign-in, a token or DRM. The app says so in plain words.
  - YouTube changes often; the pinned yt-dlp must be updated when it breaks (about monthly upstream).
  - Before the public 1.0 release, get a lawyer's view (the review notes a German ruling).

## ADR-0027: Every release attaches the source of the programs it bundles

- Status: Accepted by the owner (2026-11-11).
- Context: GPL version 3 (yt-dlp's macOS program) and LGPL version 2.1 (our FFmpeg, ADR-0028) require us to make
  the Corresponding Source available. Pointing at someone else's server is allowed, but we stay responsible if it
  disappears (`docs/MEDIA-TOOLS.md`).
- Decision: the release workflow attaches, to every GitHub release:
  - FFmpeg's source release tarball, exactly the one the build verified, plus our build script (in the tagged
    repository);
  - yt-dlp's source tarball for the bundled version, pinned by its published SHA-256.
  - Deno is MIT: its licence text ships in the app, and no source is attached.
- Consequences: each release carries about 20 MB of source archives. GitHub Releases is free for public repositories.

## ADR-0028: Mergelane builds its own minimal FFmpeg (supersedes ADR-0022's FFmpeg part)

- Status: Accepted by the owner (2026-11-11).
- Context:
  - ADR-0022 picked Martin Riedl's static GPL build. Its build script downloads x264 from the `master` branch on
    every build and doesn't record the commit (`script/build-x264.sh`, checked 2026-11-11), so we can't attach the
    exact source of the program we would ship (ADR-0027).
  - Mergelane only joins and rewraps media with stream copy (`app/src/main/media/mux`), so it needs no encoders.
- Decision:
  - `scripts/media-tools/build-ffmpeg.sh` builds FFmpeg from FFmpeg's official source release at build time:
    - the tarball is pinned by SHA-256, and FFmpeg's GPG signature was checked when it was pinned (key
      `FCF986EA15E6E293A5644F10B4322F04D67658D8`, as published on ffmpeg.org);
    - `--disable-everything`, then only what stream copy needs:
      - demuxers mov, mpegts, matroska, aac, mp3, ac3 and eac3, and muxers mp4 and matroska;
      - parsers, a few decoders that read stream parameters, and the needed bitstream filters;
      - the `file` protocol for the media, and `pipe`, for the mux module's `-progress pipe:1` (inputs stay limited to
        `file` by `-protocol_whitelist file`). Leaving `pipe` out broke every join through the app, which the first
        52-combination check, run without `-progress`, did not catch; `e2e/mux.spec.ts` now checks the protocol list;
    - no network, no devices and no outside libraries beyond macOS's zlib and system frameworks;
    - not `--enable-gpl` or `--enable-version3`, so the program is **LGPL version 2.1 or later**. The script
      refuses a build that reports anything else.
  - The tests make their sample media with a full FFmpeg (Homebrew's, test-only, never shipped) and join it with
    ours.
- Evidence (2026-11-11, FFmpeg 9.0.2, this Mac):
  - the build takes about 35 s and gives a 4.1 MB program (the static build was 66 MB);
  - it links only macOS's own libraries;
  - it joined all 52 of our video and audio combinations, identical to Homebrew's full FFmpeg 8.1.2:
    - H.264, HEVC, VP9 and AV1 video, each with AAC (MP4 and ADTS), Opus, MP3, AC-3 and E-AC-3 audio, into both MP4
      and MKV;
    - MPEG-TS with H.264 or HEVC, rewrapped into both.
- Consequences:
  - The exact Corresponding Source is one tarball plus one script. Two separate builds gave the same SHA-256.
  - Each app build compiles FFmpeg (the first fetch takes about 80 s in all). The result is cached in
    `app/resources/bin`, keyed by the tarball, the script and the program's hash.
  - Anything beyond stream copy, such as re-encoding, would need this build to grow.

## ADR-0029: Deno ships as a third pinned program

- Status: Accepted by the owner as part of option A (2026-11-11). Implemented in M2.2 YouTube.
- Decision:
  - Deno 2.9.8 (`deno-aarch64-apple-darwin.zip`) is fetched by `fetch.mjs`, with both of the publisher's SHA-256s
    pinned (zip and program). It ships as `Contents/Resources/deno` with its MIT licence, and `package-test.sh` checks
    that it runs JavaScript after the hardened-runtime re-sign.
  - Only yt-dlp runs it, through `--no-js-runtimes --js-runtimes deno:<path>`, with `DENO_DIR` in a private folder
    deleted after each run and `DENO_NO_UPDATE_CHECK=1`.
  - yt-dlp's built-in, hash-checked challenge scripts (`yt-dlp-ejs`) are used. `--no-remote-components` is always
    passed, so no unpinned code is fetched at run time.
- Consequences:
  - About 81 MB more in the app. No source to attach, since Deno is MIT (ADR-0027).
  - Resolved (2026-11-11): Deno publishes no notices file, so `scripts/media-tools/deno-notices.mjs` builds
    `licenses/deno/THIRD-PARTY-NOTICES.txt` from pinned inputs. It reproduces byte for byte and ships in the app.
    - **Rust:** every crate in Deno's `Cargo.lock`, each checked against its hash. 25 crates carry only their
      licence's standard text, without the authors' copyright lines.
    - **V8:** rusty_v8 and its submodules (V8, ICU, Abseil, LLVM's libc++ and others).
    - **JavaScript and TypeScript:** TypeScript, and Node.js's own licence part.

## ADR-0030: How YouTube downloads run on several networks (implements ADR-0026)

- Status: Accepted (2026-11-11). Implemented in M2.2 YouTube (`app/src/main/media/youtube`).
- Context: YouTube's media addresses carry the asking IP address as a signed parameter (`ip` is in `sparams`), so
  an address fetched over one network is meant for that network only.
- Decision:
  - Each network asks yt-dlp for its own addresses, through a loopback CONNECT proxy:
    - the proxy's connections are pinned to that network with `IP_BOUND_IF`;
    - it listens on 127.0.0.1 only, only for one yt-dlp run, and only for random credentials.
  - Each network then downloads with its own addresses, in byte ranges of at most 10 MiB (yt-dlp's chunk size).
  - Addresses are never saved, only the watch page and the format IDs. A network asks again on every run, a minute
    before its addresses expire, and after an HTTP 403. After two refusals in a row it sits out.
  - A network whose request fails sits out; if every network fails, the download fails in plain words.
- Consequences:
  - Each download costs one yt-dlp run per network, plus one for the New download dialog. That is more requests to
    YouTube, so bot checks or rate limits may come sooner than for a single-network downloader.
  - That two real networks with different public IPs each get working addresses must still be confirmed on real
    hardware.

## ADR-0031: Ship yt-dlp's unpacked macOS build (updates ADR-0022's yt-dlp part)

- Status: Accepted (2026-11-11).
- Context: the single-file `yt-dlp_macos` unpacks its Python runtime on every start. On the owner's Mac that took
  about 24 s per run. YouTube downloads run yt-dlp at least twice (ADR-0030).
- Decision: ship the official `yt-dlp_macos.zip` from the same release instead, a folder with the program and its
  `_internal` files, pinned by its SHA-256 in the release's `SHA2-256SUMS`. It starts in about 0.25 s after the
  first run.
- Consequences:
  - The fetch script installs a folder rather than one file.
  - The published zip stores three symlinks inside `_internal/Python.framework` as plain copies (yt-dlp's
    `build.yml` zips without `-y`), and codesign then refuses the folder ("bundle format is ambiguous"). The fetch
    turns each copy back into its link, only when it is byte-identical to the target (listed as `links` in
    `tools.json`). With that, a mock app signed as electron-builder signs verified, all 107 Mach-O files included.
  - Measured on the owner's Mac: the first start after a fresh install takes about 21–25 s (macOS's one-time check
    of new programs; 0.6 s of CPU), then 0.25 s. Re-signed with the hardened runtime: 0.32 s, then 0.25 s. The first
    start after a user installs the quarantined DMG is not measured yet.
  - Packaging re-signs every Mach-O file inside it.
  - The licence analysis is unchanged: the program as a whole is GPL-3.0-or-later, and its source is the same
    `yt-dlp.tar.gz`.

## ADR-0032: CI checks and releases run on the owner's Mac (follows ADR-0020)

- Status: Owner (2026-11-11). GitHub CI stays paused, and the owner chose to run everything on their own Mac.
- Decision:
  - `scripts/ci/local.sh` runs `ci.yml`'s jobs that need no root, reading the commands from `ci.yml` itself, so the
    two can't drift. A new non-root step runs automatically. A root step, an unknown action or a `${{ }}`
    expression stops the plan until a rule covers it.
  - `scripts/ci/local-root.sh` runs the root jobs (netsim, daemon acceptance, app acceptance) with the owner's
    password, typed once in their own Terminal:
    - It refuses to start while a VPN is up, a test is already running or Mergelane is open.
    - It backs up the installed helper (plist, binary, settings) to `/var/db/mergelane-local-ci`, checks the copies'
      hashes, and pauses the helper.
    - pf changes are limited to the harness's own anchor, released with a reference token.
    - It restores everything on success, failure, Ctrl-C or a closed Terminal, with a root watchdog for a runner
      that is killed outright. Then it verifies the routing table, the leftovers, the helper and the internet.
    - It offers a dry run and a `--restore` mode.
  - `scripts/release/local-release.mjs` mirrors `release.yml`. It uploads only with `--upload`, always as a draft,
    and refuses an existing tag.
  - "Works on a clean Mac" becomes the owner installing the DMG by hand.
- Consequences:
  - There is no CI record for new changes; the local logs in `local-ci-logs/` are the evidence.
  - While the root suite runs, the owner's real internet is cut for short stretches (about 3 minutes in 20).

## ADR-0033: The packaging test's local mode (amends ADR-0013 for local runs)

- Status: Accepted (2026-11-11).
- Decision: `package-test.sh --local` (or `MERGELANE_PACKAGE_TEST_LOCAL=1`):
  - **No quarantine flag and no Gatekeeper assessment.** An earlier local quarantine test brought up Apple's
    malware warning for the owner. A DMG that already carries the flag is refused.
  - **The packaged app's launch is isolated:**
    - it runs with `HOME` and `CFFIXED_USER_HOME` set to a test folder, plus `--user-data-dir` and
      `--use-mock-keychain`;
    - it is quit by PID, never through AppleScript;
    - before-and-after snapshots of the owner's Mergelane data, the browsers' native-messaging manifests,
      preferences and keychain item fail the test on any change;
    - it is skipped unless the saved `mergelane:` handler is already Mergelane's.
- Evidence: three local launches reached ready with all 106 snapshot entries unchanged, while the owner's own
  Mergelane kept running. `CFFIXED_USER_HOME` is read by Apple's open-source CoreFoundation but is not documented by
  Apple.
- Consequences: the Gatekeeper verdict ("not notarised", not "damaged") is proven only by the CI path.

## ADR-0034: The owner's redesign is Phase 3's first milestone (M3.1)

- Status: Accepted by the owner (2026-11-11). The plan around it, `docs/PHASE-3.md`, is proposed.
- Context: the renderer still looks like Plexo's. The owner designed a new look in a claude.ai artifact and declared it
  final on 2026-11-11. The roadmap has no place for it.
- Decision:
  - The redesign is M3.1, the first milestone of Phase 3, released as 0.2.0, before Phase 3's features. Their new
    screens are then built once, in the new style.
  - The reference is the fixed copy in `design-system/mergelane/redesign/` (artifact version `1794387759-a310`).
  - All seven themes ship, each in light and dark: Porcelain (the default), Sandstone, Graphite, Sage, Dusk, Liquid
    Glass and High contrast.
  - The app opens on Downloads.
  - Auto appearance (follow the Mac) comes back. Electron's `nativeTheme.themeSource` accepts `system`
    (electronjs.org, latest docs, read 2026-11-11; recheck on Electron 44 when building).
  - Screens for features the app doesn't have yet (updates, extension management, routing per direction, upload
    limits, daily totals, menu bar, login item, notifications) ship with the milestone that builds each feature. A
    control with nothing behind it is not shipped.
  - Features the app has that the design leaves out are kept and restyled into the new layout.
  - The per-network colour picker stays. A picked colour overrides the theme's colour, which is the default.
  - Network rows show the connection type, not the Wi-Fi name, so no Location permission is asked for.
  - Renderer code gets unit tests with Vitest, React Testing Library and V8 coverage: 90% of changed lines.
- Consequences:
  - `design-system/mergelane/MASTER.md` and `pages/dashboard.md` were rewritten for the new design in M3.1's first
    pull request, with the owner's OK (2026-11-11).
  - The owner's later changes to the design (so far, Dusk's light sidebar card, for contrast) are listed in
    `design-system/mergelane/redesign/README.md`.
  - Many Playwright specs change with the layout.
  - Seven themes in two modes make 14 colour sets to check on every screen.

## ADR-0035: Mergelane's own CPU and memory are read by the app, not reported by the helper

- Status: Accepted (2026-11-11), in M3.1 pull request 6b. It replaces `docs/PHASE-3.md`'s plan that the helper
  report its usage in a new optional status field.
- Context: the Dashboard's "Mergelane on this Mac" shows the CPU and memory of the app, the helper, and the
  download tools (yt-dlp, FFmpeg, Deno), as Activity Monitor counts them (100% is one core). Go can read its own
  CPU time, but its current resident memory on macOS needs Mach calls through cgo; `getrusage` gives only the peak.
- Decision:
  - The app's processes come from Electron's `app.getAppMetrics()`. CPU is the change in
    `cpu.cumulativeCPUUsage` (CPU seconds since the process started) over the time between readings;
    memory is `memory.workingSetSize`, in kilobytes (electronjs.org ProcessMetric, CPUUsage and MemoryInfo
    docs, read 2026-11-11).
  - The helper and the tools come from one unprivileged `/bin/ps -A -o pid=,ppid=,%cpu=,rss=,comm=` call. `ps`
    reports a root process's CPU and memory to any user. The helper is found by its executable name. The tools
    are the main process's descendants that aren't Electron's own (by pid), nor `ps` itself, nor the crash reporter.
  - Read once a second, only while the Dashboard shows.
- Consequences:
  - The helper and its protocol don't change. There are no new fixtures or contract tests, and no admin test run
    for this pull request.
  - Every part is measured the same way, so the totals add up as Activity Monitor would show them.
  - `ps` %CPU is a short decaying average, so a short burst shows a little later than in the app's own figure.

## ADR-0036: Updates are checked on GitHub, downloaded, verified, and opened for the user (replaces ADR-0010)

- Status: Owner (2026-11-11), for M3.2. The owner chose "download, verify, open the DMG" over an in-app swap and
  over check-only.
- Context:
  - The design's Settings › Updates downloads the DMG, checks its SHA-256, swaps the app and restarts.
  - Mergelane is ad-hoc signed (ADR-0003). Whether macOS accepts an app that replaced itself is unproven
    (ADR-0010), and a failed swap could leave a broken app.
  - CLAUDE.md allows update checks only against the public GitHub Releases API.
- Decision:
  - **Check.** The main process asks `GET /repos/ZahidNoor7/mergelane/releases` (Electron's `net.fetch`, which uses
    Chromium's network stack and the Mac's proxy settings). The request sends no token, the `Accept:
    application/vnd.github+json` header, `X-GitHub-Api-Version: 2026-03-10`, and a `User-Agent` of
    `Mergelane/<version>`.
    - Sources: docs.github.com, "REST API endpoints for releases", "API versions" and "Rate limits", read on
      2026-11-11.
    - Drafts are never listed without push access. The Stable channel skips prereleases; Beta takes them too. The
      newest version by semantic versioning wins, if it is newer than the running app and wasn't skipped.
  - **When.** On request, and once a day while the app runs, if automatic checks are on (the default). Requests
    without a token get 60 an hour per IP address, so a daily check never comes close. A 403 or 429 is shown as
    "try again later".
  - **Install (M3.2b).**
    1. Download the release's `Mergelane-<version>-arm64.dmg`, with progress.
    2. Check its SHA-256 against the release's own `SHA256SUMS`. GitHub's asset `digest` may be null, so it is
       not relied on.
    3. Open the DMG with `shell.openPath` and quit, so the user drags the new version over the old one.
    - Mergelane never replaces its own bundle, and it never needs an administrator password.
  - `electron-updater` is removed. electron-builder's `publish` block stays, because the release script reads the
    repository from it.
- Consequences:
  - An update takes one drag, and macOS may ask for "Open Anyway" once per new version.
  - A future Developer ID build can switch to an in-app install without changing how updates are checked.
  - The SHA-256 comes from the same release as the disk image. It catches a broken or tampered download on the
    way, but not a release replaced by someone who controls the GitHub account. A Developer ID signature would
    close that gap.
  - The disk image is kept in `<userData>/updates` and emptied at every launch. A test run writes the path it
    would open to a file (`MERGELANE_E2E_UPDATE_OPEN_LOG`) instead of opening anything or quitting.
  - The check sends GitHub the Mac's IP address and the `User-Agent`, and nothing else.

## ADR-0037: The menu bar, Open at login and download notifications (M3.3)

- Status: Owner (2026-11-11). For Open at login, the owner chose "try it, and show macOS's real status" over leaving
  it out until a Developer ID exists, and over a manual-only row.
- Context:
  - The design's Settings › General › "On this Mac" has three switches: Open at login, the merged speed in the menu
    bar, and a notification when a download finishes.
  - Electron's `app.setLoginItemSettings` uses Apple's `SMAppService` on macOS: by default `mainAppService`, the app
    itself, not a daemon. Electron's docs (v44.4.4, `docs/api/app.md`) warn: "your app should be code signed and
    notarized for login item settings to work reliably… `openAtLogin` may silently fail to take effect."
    Mergelane is ad-hoc signed.
  - Electron's Notification docs: macOS notifications use the UNNotification API, which "requires an application
    to be code-signed"; an unsigned app gets a `failed` event.
- Decision:
  - **Open at login:**
    - It is off by default. Apple asks that an app not open at login without the user's consent, so the design's
      default (on) is not followed here.
    - Turning it on calls `app.setLoginItemSettings({ openAtLogin })` with the default `mainAppService`.
    - Settings then shows the `status` that `app.getLoginItemSettings()` reports: `enabled`, `requires-approval`
      or `not-registered`. When macOS didn't take it, the row says how to add Mergelane in System Settings ›
      General › Login Items.
    - Only a packaged app registers itself. A development or test build never does.
    - Opened at login (`wasOpenedAtLogin`), the app starts without its window, in the menu bar and the Dock.
  - **Menu bar:**
    - On macOS, an Electron `Tray` with the template icon (`resources/trayTemplate.png`, `@2x`). macOS colours it
      for a light or dark menu bar.
    - While bytes move, its title is the merged speed (`setTitle`, `monospacedDigit`), in the units the window
      uses.
    - On by default; turning it off removes the item. The menu: Open Mergelane, then Quit Mergelane.
  - **Notifications:**
    - When a download finishes and Mergelane isn't the app in front, it posts "Download finished" with the file's
      name. Clicking it shows that download.
    - On by default. A `failed` event is logged; macOS's own notification settings govern the rest.
  - In a test run, none of the three reaches macOS: what would be shown or registered is kept in memory for the
    tests to read.
- Consequences:
  - Whether ad-hoc signing is enough for `SMAppService` and UNNotification is only known on a real install. The
    Settings row reports what macOS says rather than assuming.
  - Developer ID signing and notarization (Later) should make all three reliable without code changes.

## ADR-0038: Browser extensions: loaded by hand, documented browsers only (M3.4)

- Status: Owner (2026-11-11). The owner chose a guided manual install over a Chrome Web Store listing (a US$5
  developer account, a paid service CLAUDE.md rules out without approval), and Safari as its own later milestone.
- Context:
  - The design's Settings › Browser extensions installs, updates, turns on and uninstalls the extension in each
    browser. On macOS, Chrome-family browsers only install an extension by themselves from their store; otherwise
    the user loads it through Developer mode's "Load unpacked". Release Firefox keeps an unsigned add-on only until
    it quits.
  - Native messaging folders are documented by Google (Chrome, Chromium), Microsoft (Edge, Stable channel:
    `~/Library/Application Support/Microsoft Edge/NativeMessagingHosts`) and Mozilla (Firefox). Brave and Vivaldi
    document none: community reports conflict (Brave reportedly reads Chrome's folder). Arc's maker says Arc stops
    working on 22 December 2026.
- Decision:
  - **Packaging:** the extension is built (`npm run build:extension`) before packaging and ships inside the app,
    in `Contents/Resources/browser-extension/{chrome,firefox}`. The packaging test checks it is there.
  - **Copying:** Mergelane copies the extension to `<userData>/Browser Extension/<kind>` whenever its version
    changes. That folder is the one the user loads, so the path stays the same across app updates.
    (Replaced by ADR-0047: Mergelane now saves it in Downloads, or a folder the user chooses, on Install. The old
    folder is still kept up to date for anyone who loaded it.)
  - **Settings › Browser extensions:**
    - it finds Chrome, Edge, Chromium and Firefox in `/Applications` and `~/Applications`;
    - each found browser gets an Install… guide: show the folder in the Finder, the browser's extensions page (to
      copy), Developer mode, and Load unpacked (or Firefox's temporary add-on).
    - Brave and Vivaldi show as "not supported yet", with the reason; Safari shows as coming later.
    - It says whether any browser's extension has reached Mergelane (`browserExtensionUsed`).
  - **Registration:** Edge is added to the helper registration, next to Chrome, Chromium and Firefox.
  - The design's Update, Uninstall and on/off switches are left out: Mergelane can't do them to a browser, and the
    guide says what to do instead.
- Consequences:
  - Each browser needs one manual load, and Firefox needs one per restart until the add-on is signed by Mozilla
    (free, but needs a Mozilla account: the owner's decision).
  - Next (M3.4b): which browser connected (the helper reports its parent browser), and the capture rules set once
    in the app for every browser.

## ADR-0039: One set of capture rules in the app, and which browser connected (M3.4b; bridge protocol v3)

- Status: Owner (2026-11-11). The owner chose the design's default rules, plus files of unknown type.
- Context:
  - The design's Settings › Browser extensions › "What the extension does" sets the rules for every browser:
    send downloads or not, a minimum size, the file types, and the video list.
  - Before this, each browser's extension kept its own settings (send on or off, an optional minimum size,
    excluded sites), and the app couldn't tell which browser had connected.
- Decision:
  - **Rules (`shared/captureRules.ts`, saved as `captureRules`):**
    - defaults are the design's: over 1 MB; video, archives, disk images and apps;
    - files of a type Mergelane doesn't know are always taken (`.bin`, no extension);
    - torrents, news files, magnet links and YouTube links aren't sorted by type;
    - images aren't offered as a type, so they stay with the browser.
  - **The app enforces them** in the bridge's `add`. Every download is checked against the rules whatever the
    extension's version, and a download that doesn't qualify answers `kept`, so the browser keeps it.
  - **The extension's part:** the reply to `ping` and `wake` carries `rules: { capture, videoButton }`. The
    extension stores them, greys its icon when sending is off, and lists a page's videos only when allowed. Its
    own pause switch and excluded sites stay per browser.
  - **Which browser:**
    - mergelane-nmhost reads its parent process's executable (`/bin/ps -o comm= -p <ppid>`, no privileges) and
      sends it as `browser` on each request line. Protocol v3; the field is left out when it can't be read.
    - The extension sends its version as `extension` on `ping` and `wake`.
    - The app maps the path to a browser by its app bundle name and saves `browserContacts` (when and which
      version), at most once an hour per browser unless something changed.
    - Settings shows "Reached Mergelane 5 min ago, extension 1.0.0", or "Restart Edge to use 1.0.0" when the
      loaded copy is older than the one Mergelane ships.
  - The design's row "Show a Download button on video pages" says what the extension really does: "List the
    videos on a page" (its menu, and the count on its icon).
- Consequences:
  - **Fewer files sent by default:** documents, images, audio and files under 1 MB now stay with the browser. All
    of it can be changed in Settings.
  - **Upgrading:** an extension built for protocol v2 shows "Update Mergelane" against a v3 app until its browser
    restarts with the copy Mergelane keeps up to date.

## ADR-0040: Routing Mergelane's downloads to one network (M3.5a)

- Status: Accepted (2026-11-11), from the final design's RoutingPanel. M3.5 is split: downloads now (M3.5a); uploads
  and upload limits next (M3.5b), since torrent uploads follow each peer's network and nothing limits them yet.
- Context:
  - The design's Networks › "Which network carries what" sends every download over one chosen network, or over
    all of them, and asks what to do when the chosen one drops.
  - Before this, a download used the networks it was started on (and switched by hand). Nothing moved downloads
    between networks, and nothing stood in for a network that dropped.
- Decision:
  - **The setting:** `routing: { down: 'all' | <network id>, fallback }`, saved in app settings.
  - **The engine (`DownloadManager.reconcile`):**
    - while `down` names a connected network, every download wants only that one, the running ones included;
    - the others get a new network status, `routed`;
    - each download's own choice (`enabled`) is untouched, and comes back when routing returns to all networks.
  - **When the chosen network isn't connected:** with `fallback` on, each download uses its own networks; with it
    off, every network is `routed` and downloads wait.
  - **All transfers follow it:** HTTP, HLS/DASH and YouTube, Usenet and torrents, because each uses only the
    networks whose status is `on`.
- Consequences:
  - Routing applies at once to running downloads (`limitsChanged` re-reconciles them).
  - A download's details show "Not used: downloads go over another network" on the set-aside networks.

## ADR-0041: Routing torrent uploads to one network, and upload speed limits (M3.5b)

- Status: Accepted (2026-11-11), from the final design's RoutingPanel ("Uploads use") and its per-direction limits.
- Context:
  - Only torrents upload. Each peer is on one network (dialled over it, or reached on its address), and before this
    every network uploaded to its own peers. Nothing limited uploads: `Limits` only metered received bytes.
  - webtorrent's documented upload control is `uploadLimit` / `throttleUpload()`, for a whole client, on every
    network at once (webtorrent docs/api.md). Mergelane runs one client per download, so it can give neither one
    total for all downloads nor a limit per network.
- Decision:
  - **The setting:** `routing.up: 'all' | <network id>` beside `down`; the one `fallback` switch covers both, as the
    design draws it. Saved settings without `up` read as `'all'` (`shared/routing.ts`, `sanitizeRouting`).
    `routeFor(routing, 'up', connected)` is the same rule as downloads: the pin while it's connected; when it isn't,
    `null` (as before) with fallback on, and nothing (uploads wait) with it off.
  - **'all':** unchanged. A torrent uploads over the networks it downloads over.
  - **Pinned:** only peers on the chosen network are uploaded to. Peers on other networks are kept choked (BEP 3)
    and still downloaded from. Pinned to a network downloads don't use (routed, or switched off for that download),
    its peers are dialled anyway, for uploading only: never asked for pieces, and told we're not interested. Twins
    (the per-network second connection to a peer) are dialled on it too, so a peer found on one network can be
    downloaded from there and uploaded to on the other. A network at its data limit carries nothing, as before.
  - **How webtorrent is told (`torrent/wireGate.ts`), without a new patch:** on our own torrent and wires only,
    wrap `Torrent._updateWire` (no requests to a peer we don't download from), `_updateWireInterest` (uninterested
    in it), `_rechoke` (rank only peers we may upload to, so the others take no upload slot), `Wire.unchoke` (no
    unchoke for them) and `Wire.piece` (hold each block for the upload limits). These are internal to webtorrent
    3.0.21 and bittorrent-protocol 5.0.9, read from their source (neither README documents them); both are
    pinned. Patching webtorrent again would also have meant changing the shared `node_modules` to test it.
  - **Upload limits:** `AppSettings.uploadLimit` (total) and `NetworkPreference.uploadLimit` (per network), token
    buckets beside the download ones in `Limits` (`takeUpload`). A block waits until both allow it; a peer choked
    meanwhile gets it rejected (BEP 6), not sent. Slow mode stays download-only. Protocol messages other than blocks
    aren't metered (a few bytes each).
  - **Data limits** still count received bytes only, as the dialog says ("Uploads and other apps don't count").
- Consequences:
  - A peer that dialled in over another network is not uploaded to while uploads are pinned: webtorrent doesn't
    send its listen port (BEP 10 `p`), so there's no address to twin it on. Peers Mergelane dials out to are.
  - Tracker announces still go out over the Mac's default route, as before; they aren't routed.
  - A running torrent follows a change at once (`limitsChanged` re-reconciles it): newly barred peers are choked,
    newly allowed ones offered a slot, and the next rechoke (every 10 s) settles the slots.
  - A routed network's status now reads "Not used for downloads: they go over another network", as it may still
    upload.
- **Update (owner, 2026-11-11, M3.5c):** two points above are reversed.
  - **Uploads count toward data limits.** Carriers count both directions, so a network's data limit now counts
    the torrent blocks Mergelane sends as well as the bytes it receives. A block counts once it is actually sent
    (`Limits.countUpload`, from the wire's `upload` event), not when it is asked for (`takeUpload`): one held back
    and then refused never goes out. At the limit a network carries nothing, uploads included: a network that
    downloads use gets status `limit` and its peers are dropped, as before; a network that only carries uploads
    (`routed` or `off` for that download) is now left out of `TorrentTransfer.uploadOnly()` too, so its peers
    and twins are dropped. Before this, an upload-only network went on uploading past its limit.
  - **Slow mode holds uploads too.** While on, its speed stands in for the total upload limit as well, in a bucket
    of its own: at most that speed down and that speed up. Like the download side, it replaces the total limit
    rather than lowering it, so a total upload limit below the slow mode speed is not in force while slow mode
    is on. Per-network upload limits still apply.
  - The dialog's data limit hint, the reset-usage confirmation, slow mode's hints (Speed & data limits, Settings ›
    General, the sidebar switch's tooltip) say so. Tests: `e2e/limits.spec.ts` "data limits and uploads", and
    slow mode's upload test with its total-speed-limit control.

## ADR-0042: Diagnostics bundle, and Today's dropouts and fastest speed kept across restarts (M3.7)

- Status: Owner (2026-11-11): keep the bundle as built below. Download hosts are included, because they help debug
  server problems; file names, folders, paths, custom network names and IP addresses are not.
- Context:
  - CLAUDE.md asks for a diagnostics bundle in Phase 3, made on request and never sent anywhere.
  - The final design's Dashboard "Today" shows the fastest merged speed and the network dropouts of the last 24
    hours, and Networks lists recent dropouts. Both lived only in the window's memory, so a restart emptied them.
    The app showed "Fastest download" (one download's peak) instead of the merged speed.
  - Finished downloads (history.json) and unfinished ones (their saved block progress, per network) already
    survive a restart, so Today's totals per network did too. Only the events and the merged peak were lost.
- Decision:
  - **Network activity moves to the main process** (`main/networkActivity.ts`, logic in
    `shared/networkActivity.ts`):
    - It is logged from `NetworkMonitor`'s lists, so it is kept even while the window is closed.
    - It is saved to `userData/network-activity.json`: at most 50 events and none older than a week.
    - At launch, a network whose last event is a drop and that is connected again is logged as "came back while
      Mergelane was closed". How long it was out isn't known, so no duration is shown.
    - A network that was there at the last quit and is missing now logs nothing: it may have been unplugged on
      purpose.
  - **The fastest merged speed** is the most `DownloadManager.totalSpeed()` held over 5 one-second samples (as a
    download's own peak needs 5 seconds), kept per local calendar day. It is saved at most every 2 seconds.
    Today shows the higher of it and the best single download's peak.
  - **The window receives the activity** over `networkActivity` / `networkActivityChanged`. The Dashboard counts
    the dropouts of the last 24 hours, as the design does.
  - **The diagnostics bundle:**
    - **Where:** Settings › General › Troubleshooting › Diagnostics (the design has no place for it), and the app
      menu's "Save Diagnostics…", which opens that row and saves from there.
    - **Saving:** Electron's `dialog.showSaveDialog`, defaulting to `Downloads/Mergelane-Diagnostics-<date>.zip`.
      The files are written to a temporary folder, zipped with `/usr/bin/ditto -c -k --norsrc --keepParent`, and
      copied to the chosen path. The temporary folder is always removed. Nothing is uploaded.
    - **Contents:**
      - `README.txt`: what is in it, and what was removed.
      - `diagnostics.json`: the app, Electron, Chrome and Node versions; Rosetta or not; macOS version, kernel,
        architecture, processor and memory; the helper's snapshot (read only, through the existing client);
        each network's id, kind and macOS name, with addresses only as family and scope; the network activity;
        the settings that change how downloads run; Usenet without host or user; unfinished downloads and the
        last 50 finished ones.
      - `helper-log.txt`: the last 200 lines of `/Library/Logs/Mergelane/daemon.log`, if it can be read.
    - **Redaction:**
      - Fields are picked from an allowlist, so a field added later stays out until someone decides it may go in.
      - Links keep only their scheme and host; magnet links become `magnet:…`.
      - File names keep only their extension. Destination folders are described ("a folder in the home folder"),
        not named.
      - Left out entirely: proxy hosts, user names and passwords; Usenet host and user; custom network names
        (only whether a network was renamed); MAC addresses; IP addresses; cookies and browser sign-ins.
      - Free text (errors, the helper's reasons, log lines) loses links, emails, paths in the home folder or on
        other disks, the account name and public IP addresses.
      - Every string then passes a second net, `redactIdentity`.
- Consequences:
  - Old events stay visible after a restart for up to a week, so the empty text now says "No network has dropped
    in the last week".
  - The bundle shows sites (hosts) of downloads and the processor model. The owner may want even less (hosts
    hashed, say) or more (full settings).
  - The bundle is macOS-only (`ditto`), like the app.

## ADR-0043: Offer links I copy: off by default, read only on switching to Mergelane (M3.6)

- Status: Accepted (2026-11-11). The owner chose off by default and reading only when the user switches to
  Mergelane.
- Context:
  - CLAUDE.md's Phase 3 lists a clipboard monitor: a link the user copied elsewhere is offered in New download.
  - macOS controls programmatic pasteboard access. Apple's `NSPasteboard.AccessBehavior` says that with `ask`,
    "The system will notify the user and ask for permission before granting pasteboard access. However, access
    that is both user originated and paste related will always be allowed, and will not result in a
    notification." Its `default` case says the general pasteboard asks upon programmatic access, and that the
    first alert lists the app in System Settings, where the user can choose ask, always allow or always deny.
  - Reading the clipboard by itself is not user-originated paste. On macOS 27 it may show that alert, and a
    download manager polling the clipboard would read whatever the user copies in any app, passwords included.
- Decision:
  - **A setting, off by default:** Settings › Downloads › Adding downloads › "Offer links I copy", saved only as
    `offerCopiedLinks: true`. Its hint says macOS may ask once to allow it.
  - **When it is read:** only when one of Mergelane's windows gains focus (Electron's app
    `'browser-window-focus'`), so only as the user switches to Mergelane. Never on a timer, and never while another
    app is in front. When the setting is off, the clipboard is not read at all.
  - **Where:** in main (`main/clipboardOffers.ts`), with Electron 44's `clipboard.readText()`, which returns a
    promise. Only a link goes to the window, never other clipboard text: one web or magnet link with no spaces,
    or a .torrent or .nzb path, at most 16 KB (`shared/links.ts copiedLink`, built on New download's
    `acceptedLink`, which moved there).
  - **Not the same link twice:** main keeps only the SHA-256 of the last link it offered, in memory. The clipboard
    text is never written to disk. Turning the setting off forgets the hash. The window also skips a link that is
    already in New download, was just started, or is downloading or in history.
  - **The offer:** a notice in the update notice's style, at the sidebar's foot, or under the compact bar in a
    narrow window: "Download the link you copied?" with the link's host and path (or a magnet link's name),
    "Download…" (primary) and "Dismiss". It never takes focus and never starts anything. Download… opens New
    download with the link in it. It hides while New download is open, where ⌘V already pastes the link.
- Consequences:
  - The first focus after turning it on may bring macOS's pasteboard alert. A user who chooses "always deny"
    simply gets no offers (`readText` refusing is treated as nothing to offer). That alert cannot be checked in
    CI or e2e. It needs a manual check on the owner's Mac.
  - New download's existing read of the clipboard when it opens empty is unchanged. It happens on the user's
    action, so it is outside this setting.
  - Tests never change the owner's clipboard for longer than one test. The e2e suite swaps main's `readText` for a
    stand-in, and the one real-clipboard test saves every format first and puts it back.

## ADR-0044: New download's "When": Now, Add to queue, At a time (M3.9)

- Status: Accepted (2026-11-12), decided unattended for the owner's review. The choices below follow the final
  design (`design-system/mergelane/redesign/prototype.html`, `NewDownloadSheet`) and CLAUDE.md.
- Context:
  - The design's New download sheet has a "When" row: Now, Add to queue, or At a time with a time field. The
    button follows it ("Download", "Add to queue", "Start at 01:00"). A waiting row says "Waiting for a turn", one
    with a time "Starts at 01:00", and both offer "Start now".
  - Until now a download started at once if "Downloads at once" and the schedule allowed, and otherwise waited in
    the queue (`queued`, shown as Waiting). A queued download not enrolled in the schedule came back paused after
    a relaunch. There was no start time for a single download (PROGRESS, M3.1 pull request 5c).
  - In the design's prototype a download added to the queue starts as soon as there's room. In Mergelane, "Now"
    already waits for room, so that reading would make Add to queue the same as Now.
- Decision:
  - **Now:** unchanged. It starts if there's room and the schedule allows, and otherwise waits in the queue.
  - **Add to queue:** the download is made (its file name reserved, as before) but not started, even with room.
    It is `queued` with `held: true` and waits for a turn. The turn comes when a running download's run ends
    (finished, failed, paused or stopped), which makes room, or when the user chooses **Start now**. It keeps its
    place in queue order, behind downloads already waiting. Raising "Downloads at once" or the schedule's window
    opening does not start it: those aren't a turn. With nothing else running, it waits until the user starts it.
    The sheet says so under the row: "It waits for a turn: it starts when a running download finishes, or when
    you start it."
  - **At a time:** the design's time field (`<input type="time">`, 01:00 first, as in the design). The start time
    is the next time the Mac's clock reads it, in its time zone: today if still to come, otherwise tomorrow. It is
    sent and saved as an absolute time (`startAt`, ms since the epoch), and the main process takes any time up to
    7 days ahead (`shared/startAt.ts parseWhen`). Anything else is refused before a download is made. The sheet
    shows only a time, as the design does. The button and the row name the day when it isn't today ("Start
    tomorrow at 1:00 AM", "Starts tomorrow at 1:00 AM"). Times are shown in the Mac's format, as the schedule's
    are.
  - **When the time comes:** main looks at the clock at least once a second while any download waits for a time,
    as the schedule's timer does, so a sleep or a clock change can't make it late. A download that is due goes to
    the front of the queue and starts as soon as there is room. "Downloads at once" still applies.
  - **With the schedule:** the schedule wins. A start time outside its hours makes the download wait for the
    hours to begin, as any queued download does. The sheet warns when the time picked is outside them: "That's
    outside your download schedule, so it starts tomorrow at 2:00 AM, when the schedule allows." Once the
    schedule has ended, it says the download waits until the schedule is turned off.
  - **Across relaunches:** `held` and `startAt` are saved in the download's manifest. A download added to the
    queue or for later comes back waiting, not paused like other queued ones. A start time that passed while
    Mergelane was closed is due at the next launch: it starts then and keeps `missedStartAt`. Its row says
    "Started late", and its details say "Planned to start at 1:00 AM, while Mergelane was closed. It started when
    Mergelane opened." There is no system notification: "Notify me when a download finishes" is about finishing.
  - **Start now and Pause:** a new action, `start` ("Start now": the row's button, and first in menus and on the
    toolbar), for a download added to the queue or for later. It goes through `resumeDownload`: the download loses
    its hold or time and goes to the front of the queue, starting if there's room. Pause makes it an ordinary
    paused download, and Resume then starts it as any other.
- Consequences:
  - No new IPC channel: `StartDownloadRequest` gains an optional `when`, and `resumeDownload` also starts a planned
    download. A request without `when` gets Now.
  - The Dashboard's list of downloads still says "Waiting for a turn" for one with a start time. Its rows aren't
    built from the list's code, so that is left for a later change.
  - A date field could be added later without changing the engine, which already takes up to 7 days ahead.

## ADR-0045: Each network's role for downloads: Use, Standby, Don't use (M3.10)

- Status: Accepted (2026-11-12). The roles are the owner's choice (2026-11-11); the details below were decided
  unattended for the owner's review, following CLAUDE.md (Phase 3, "link priorities and cost rules") and the
  final design (`design-system/mergelane/redesign/prototype.html`), which has no priority, standby or metered
  setting of its own.
- Context:
  - The owner chose a role per network for Mergelane's own downloads: **Use** (normal), **Standby** (used only
    while no Use network is connected, for example an iPhone's data plan kept as a backup; once a Use network is
    back, running downloads move back to it) and **Don't use** (never used for downloads).
  - Until now the only per-network choice was `NetworkPreference.off`: the networks New download left out last
    time, so the next one starts without them too ("remember the last pick", like the folder). The Networks
    screen's switch "Use … for new downloads" set the same flag. It never touched running downloads.
  - Routing (ADR-0040, ADR-0041) already sets networks aside for every download, the running ones included, with
    the status `routed` while keeping each download's own choice (`enabled`).
- Decision:
  - **Saved as** `NetworkPreference.role`: `'standby'` or `'never'`, left out for Use, so existing settings mean
    Use and nothing has to be migrated. `shared/networkRoles.ts sanitizeRole` keeps only those two values (main's
    settings sanitizer uses it), and `roleOf` reads a preference as `'use'` unless it says otherwise.
  - **`off` keeps its meaning and is not a role.** It stays "left out of new downloads", set by New download's
    remembered pick. It isn't turned into Don't use, because a network unticked once in New download would then
    silently stop carrying the running downloads too. Picking any role on the Networks screen clears `off`, so
    "Use" there puts a left-out network back into New download's pick, as the old switch did.
  - **Roles apply to every download, the running ones included,** in `DownloadManager.reconcile` through the pure
    `shared/networkRoles.ts networkStatuses`. A download's own choice (`enabled`) is kept, as routing keeps it, for
    when the role changes back. Two new network statuses, which every transfer kind already follows (only `on` and
    `unreachable` carry anything):
    - `standby`: a Standby network held back. It is held back while one of **that download's** Use networks is
      trying to carry it: on, or connected but not getting through yet (`unreachable`, which keeps trying). A Use
      network that the download has off, that is gone, at its data limit, or `failed` does not count, so the
      Standby network takes over then. Per download rather than "any Use network on the Mac": a download whose
      only Use network is switched off in it, or failed, would otherwise wait for nothing. `unreachable` still
      counts as connected, as the owner's words say: a server that is down would otherwise spend the backup's
      data for nothing. A Standby network is checked for being gone or at its limit first, and one that had failed
      is tried afresh when it takes over.
    - `unused`: a Don't use network the download has on. Never used, connected or not. One the download has off
      stays `off`.
  - **Routing wins over roles.** While "Downloads use" names a network (connected, or waiting for it with fallback
    off), roles don't apply: that pin is the more specific choice, and RoutingPanel's text already says every
    download goes over it. With fallback on and the pinned network gone, roles apply again. Torrent uploads
    routed to a network (ADR-0041) go out over it whatever its role: `uploadOnly` takes `standby` and `unused`
    networks as it takes `routed` and `off` ones. Without upload routing, a torrent uploads only over the networks
    it downloads over, so a held-back Standby network uploads nothing. Data limits still stop a network
    altogether.
  - **A file that can't be split** (one network) is given a Use network before a Standby one, in main
    (`byRole`) and in New download.
  - **Networks screen:** the line's "Use for new downloads" switch becomes a pop-up button showing the role
    ("Use", "Standby", "Don't use"), the Mac's control for a choice of a few in a list row, where a three-part
    segmented control would not fit the line at the window's narrowest. Its menu says what each role does, which
    is the hint ("Used only when no network set to Use is connected, like a phone's data plan kept as a
    backup."). The line's status says "Standby: used only when no network set to Use is connected", "Standby,
    carrying downloads" or "Connected, not used for downloads"; a Don't use network's tile is dimmed. The header
    counts standby networks apart: "New downloads use 1 of them, 1 more on standby."
  - **New download:** a Don't use network is shown unticked and can't be picked (as one at its data limit),
    tagged "Don't use", with the hover note "Set to Don't use on Networks"; it is never sent and its `off` is not
    touched. A Standby network is ticked by default (it must be on in the download to stand in), tagged
    "Standby", with the hint as its hover note. Every network set to Don't use says so: "Every network is set to
    Don't use. Change one on Networks."
  - **A download's details** say "Standby: used only when no network set to Use is connected" or "Not used: set
    to Don't use on Networks" for a network held back by its role.
- Consequences:
  - A download started while a network was Don't use doesn't have it on. Switching the role to Use later doesn't
    add it to that download: switch it on in the download's details. One that had it on gets it back at once.
  - With routing and roles both set, the routing pin decides until it is back on All networks or its network is
    gone with fallback on.
  - Only Mergelane's own downloads follow roles. System merge (the daemon) has no notion of them yet.
  - Real hardware (an iPhone's USB tethering dropping and coming back) is not proven here: the e2e tests use the
    two test networks, rewriting the interface list to drop and restore one.

## ADR-0046: Remove helper: merging off first, then the helper's own uninstall through one password prompt

- Status: Accepted (2026-11-12). Made unattended, following CLAUDE.md; open to the owner's review.
- Context:
  - The app installs `mergelane-daemon` as a LaunchDaemon through an administrator password prompt (M2.4,
    `installCommand.ts`), but had no way to remove it (PROGRESS, Phase 2 follow-ups).
  - The daemon already has `mergelane-daemon uninstall` (`launchd.Uninstall`). As root it boots `system/<Label>`
    out and waits until `launchctl print` no longer finds it, runs route cleanup (the work of
    `mergelane-daemon cleanup`) while the installed binary still exists, then deletes
    `/Library/LaunchDaemons/<Label>.plist` and `/Library/PrivilegedHelperTools/<Label>`. The log folder stays.
    Its launchctl calls were checked against launchctl(1) when they were written (the package comment in
    `daemon/internal/launchd/launchd.go`); this step adds no launchctl call of its own.
  - Apple's Technical Note TN2065: `do shell script "command" with administrator privileges` "runs the command
    as the root user", always through /bin/sh, and a command that exits non-zero "throws an AppleScript error
    with the status as the error number", whose message is what the command printed to standard error.
    osascript(1): `-e` enters one line of a script. AppleScript's error table: -128 is "User cancelled".
- Decision:
  - **Where:** Networks › Other apps › System merge, at the section's foot, only while the helper is installed.
    That includes a helper that isn't running or is out of date: a stuck helper is exactly the one to remove. A
    short line says the helper runs system merge and downloads don't need it, next to **Remove helper…**
    (`secondary`).
  - **Confirmation:** the app's alert dialog, "Remove Mergelane's helper?": "System merge turns off, and can't
    be used until you install the helper again. Your Mac asks for your administrator password. Downloads keep
    working on every network." Buttons: Cancel and **Remove helper** (`destructive`). The design prototype has
    nothing for this; the dialog follows `RemoveDialog`.
  - **Order** (main, `main/daemon/removal.ts`):
    1. If merging is on (or turning on), the helper is asked to turn it off (`disable`), so its routes go first
       (CLAUDE.md, Crash safety). If it can't be asked, or refuses, removal goes on: the uninstall's bootout
       stops it (on SIGTERM it turns merging off), and its cleanup removes leftover routes.
    2. One prompt: `/usr/bin/osascript -e 'do shell script "'<Mergelane.app>/Contents/Resources/mergelane-daemon'
       uninstall" with administrator privileges'`. The bundled binary's path is single-quoted for the shell and
       escaped for AppleScript (`uninstallCommand`). The bundled binary is used, as for install: it is the one
       this app knows, and its uninstall acts on the fixed /Library paths whatever version is installed.
  - **Result**, kept in the section until the next action (the polls that follow don't clear it):
    - removed: "Helper removed. Install it again to use system merge." The section then offers Install.
    - prompt dismissed (-128): "Removal canceled. The helper is still installed." Nothing was removed, so
      merging that was on is turned back on. If the helper refuses, the note adds why it stayed off.
    - failed: "Couldn't remove the helper:" and the reason, that being osascript's standard error, with its
      undocumented "0:42: execution error: … (1)" wrapping removed when it matches. Merging stays off.
    - A development build has no bundled helper and says "Removing the helper needs the packaged app."
  - **Test seam:** `MERGELANE_E2E_ADMIN_PROMPT` (`allow`, `cancel` or `fail:<reason>`; ignored by a packaged
    build, like every test knob). With it, the app records the osascript argv (`testRecord('adminCommands')`)
    and answers the prompt itself; nothing is run. `MERGELANE_E2E_DAEMON_INSTALLED` is now read on every call,
    so a test can make the helper disappear after a removal.
- Consequences:
  - Removing and then reinstalling costs two password prompts. There is no partial removal to undo.
  - No test runs the real prompt, bootout or file removal. They need a manual check on the owner's Mac with a
    packaged build. The helper's own uninstall keeps its Go tests, which record launchctl instead of running it.
  - Install is unchanged, except that it now runs osascript through the same function.

## ADR-0047: The extension saved where the user can find it, and a shorter guide

- Status: Owner's request (2026-11-12): finding `~/Library/Application Support/Mergelane/Browser Extension/chrome`
  in a browser's file picker is hard, because Library is hidden. The owner asked for a default in Downloads or on
  the Desktop, a folder picker, and to look into one-click installation in Chrome.
- Context, from official sources (read 2026-11-12):
  - Branded Chrome dropped `--load-extension` in Chrome 137. The Chromium Extensions PSA (2025-04-04) says
    the flag keeps working only in Chromium and Chrome for Testing.
  - On macOS, an app can only add an extension to Chrome through the Chrome Web Store. Chrome's "Install and
    manage extensions" page says the `update_URL` must point to the Chrome Web Store, and that "no external
    installs are allowed from a path to a local CRX file on Mac OS".
  - No official page offers a way to open "Load unpacked" with a folder already chosen.
  - Chrome's Hello World tutorial says "By design `chrome://` URLs are not linkable", so Mergelane doesn't try to
    open `chrome://extensions` itself.
  - Apple's keyboard-shortcuts page lists Shift-Command-G as "Open a Go to Folder window". It doesn't mention file
    pickers, so the guide offers this as a tip, not a required step. Checking it is on the owner's hands-on list.
- Decision:
  - **Where:** `<location>/Mergelane Extension`, shared by Chrome, Edge and Chromium, and `<location>/Mergelane
    Extension for Firefox`. The location is the Downloads folder (`app.getPath('downloads')`) unless the user
    chooses another in Settings › Browser extensions › Save the extension in › Change… (`extensionLocation`).
  - **When:** saved when the user clicks Install…, never just by opening Settings. Every folder Mergelane saved is
    recorded (`extensionCopies`), together with the folder it used before (`<userData>/Browser Extension/<kind>`).
    Each one that carries Mergelane's `.mergelane-version` stamp is brought up to the running version at every
    launch and every scan, so an extension loaded once keeps up with app updates. A folder the user deleted is
    left deleted.
  - **Never someone else's folder:** if a folder of that name is already there without Mergelane's stamp and
    isn't empty, Install says so and leaves it alone. The guide offers to choose another folder.
  - **The guide:**
    1. The saved folder's path, with Show in Finder (the folder selected).
    2. The browser's extensions page, with Copy and Open <browser>. Open runs `open` on the browser's app bundle
       ("as if you had double-clicked the file's icon", open(1)).
    3. Developer mode.
    4. Load unpacked, with Copy path and the ⌘⇧G tip.
    Copy path sits on the step that needs it, so copying the page's address in step 2 doesn't overwrite it.
    Firefox's Copy path copies its manifest.json.
  - **Tests** never write to the computer's Downloads. A test run's default location is `<userData>/Test
    Downloads`. It isn't named "Downloads" because the download engine's own `<userData>/downloads` is there, and
    macOS folder names ignore case. Show in Finder and Open <browser> are recorded, not run.
- Consequences:
  - One more folder in Downloads. It must stay there while the browser uses it. The Settings row and step 1 say so.
  - Choosing the folder in the browser stays a manual step. It can only go away with a Chrome Web Store listing,
    which needs a paid developer account (ADR-0038).

## ADR-0048: System merge keeps each website on one network (sticky-per-site), on by default

- Status: Owner (2026-11-12): build it as a switch, on by default. It is a Phase 3 item from CLAUDE.md.
- Context:
  - System merge balances each new connection over the links (per flow). Each link has its own public
    address, so one website can see a visitor arrive from several addresses at once. Banks and sign-ins may then
    sign the user out, sites may ask for a captcha, and calls or carts may break.
  - Flows reach the helper through the userland TCP/IP stack as bare addresses. The app has already resolved the
    name, and big sites use many addresses (CDNs). So the address alone isn't the site.
  - An HTTPS client's first message, its TLS ClientHello, names the server it wants in the server_name extension
    (RFC 6066 §3; ClientHello layout in RFC 8446 §4.1.2). It is sent before anything else and in the clear.
- Decision:
  - **What a site is:** the registrable domain (eTLD+1, from the Public Suffix List via `golang.org/x/net/publicsuffix`,
    already a dependency) of the server name. So `www.example.com` and `login.example.com` are one site.
  - **How the name is learnt:** while sticky is on, a TCP flow to port 443 has its ClientHello read before it is
    dialed (`engine.SniffServerName`, in `tun/forward.go`), for up to 300 ms, then replayed to the real
    connection. The userland stack completes the client's handshake itself, so a browser's ClientHello arrives at
    once. Only port 443 is read, because elsewhere a server may speak first. The parser reads one TLS record (at
    most 16 KiB). A fuzz test covers it, and found one bug before release (a name ending in two dots).
  - **Flows without a name** (plain HTTP, QUIC on UDP 443, other ports) belong to the site last seen at their
    address within 10 minutes, or else to the address alone. Other UDP (DNS, torrents) is not kept on one network.
  - **Keeping it** (the first burst fixed 2026-11-12, found by the M3.8 run): the link is chosen and made the site's
    in one step under the site table's lock (`Sticky.acquire` around `Scheduler.AcquireSticky`), so connections a
    browser opens to a new site at once all take the first one's link. A site's first flow is balanced as usual. Its later flows take the same link while that link can
    carry them: it has the address family, it isn't in a failure cooldown, and it isn't worse than the best link
    (`Scheduler.AcquireSticky`). A failover moves the site to the link that worked. A site forgets its link after
    10 minutes without a new flow. At most 4096 sites and addresses are kept; the least recently used go first.
  - **Setting:** the protocol-1 method `setStickySites {enabled}` and the status field `stickySites`, added the
    way `setAutoResume` was, with fixtures on both sides. It is saved in `prefs.json`; a file without the field
    (from before) means on. The CLI command is `mergelane-daemon sticky-sites on|off`. Turning it off forgets
    every site.
  - **App:** Networks › System merge › "Keep each site on one network", under "Turn back on after a crash", in the
    same style. An older helper without the setting shows "Needs the updated helper." and is reported out of date.
    The diagnostics bundle includes the setting.
- Consequences:
  - Other apps get one link's speed per site, while different sites still spread. Mergelane's own downloads
    bind their sockets to links themselves and are unaffected. README's honest limits say so.
  - Sites behind Encrypted Client Hello show only the provider's public name, so they share one site key. They
    stay consistent, just less spread.
  - A client that sends nothing first on port 443 waits up to 300 ms before it is dialed.
  - The forwarder lines that call the reader run only with a real utun (root), so the root acceptance and
    hardware suites cover them. Unit tests cover the reader, the site table, the scheduler, the per-site dial with
    failover, and the proxy's per-site dialing.

## ADR-0049: The browser extension wears the app's default theme

- Status: Owner-approved task (2026-11-12): restyle the extension's popup and options page to match the app.
- Context:
  - The extension still had its own look: green switches, orange links, uppercase monospace section labels and
    grey cards. The app's look is the owner's final design (ADR-0034): seven themes, Porcelain the default.
  - The extension can't read which theme the user picked without new messages through the native host, and its
    pages are plain HTML, CSS and TypeScript, with no React or Tailwind.
  - The app's fonts, Archivo and Fragment Mono (OFL 1.1), already ship in the extension: `build.mjs` copies
    `src/renderer/src/assets/fonts`, licences included (about 250 KB). Nothing new is downloaded or bundled.
- Decision:
  - The extension always uses **Porcelain**, light or dark following the browser (`prefers-color-scheme`). Its
    seeds are copied from `src/shared/themes.ts`, and every other colour is derived from them with the same
    `color-mix()` formulas as `main.css`.
  - The switch, buttons, field, tag and settings groups copy the app's `ui/` components and `settingsParts.tsx`:
    sentence-case group titles over rounded cards of hairline rows, capsule buttons, the accent-filled switch.
  - `prefers-contrast: more` raises lines and secondary text to the High contrast theme's strengths.
    `prefers-reduced-motion` stops the transitions, and a press dims instead of shrinking.
  - The CSS features used (`color-mix()`, `:has()`, the `translate` and `scale` properties, `prefers-contrast`)
    are all supported by the extension's minimum browsers, Chrome 123 and Firefox 121, according to MDN's
    browser-compat-data (read 2026-11-12).
- Consequences:
  - A user on another theme (Sandstone, High contrast and so on) sees Porcelain in the extension. Following the
    app's theme would need the app to send it through the native host; that can come later.
  - Porcelain's seeds are written in two places. A change to them in `themes.ts` must be copied to
    `extension/src/ui.css`.

## ADR-0050: The real-hardware suite is a guided script the owner runs (M3.8)

- Status: Owner (2026-11-12): "Guided script in Terminal". CI stays paused (ADR-0020). The owner can connect Wi-Fi,
  iPhone USB, Ethernet and Android USB at once.
- Context:
  - CLAUDE.md asks for real Wi-Fi, iPhone USB and Ethernet, unplugging, sleep and wake, and a VPN on and off,
    "later" on a self-hosted runner labelled `hardware`.
  - Most of it needs hands: a runner can't pull a cable or switch a VPN. A runner is also a background service
    on the owner's Mac, and CI is paused.
- Decision:
  - **Script:** `scripts/hardware/hardware.mjs`, run by the owner as `node scripts/hardware/hardware.mjs`
    (docs/HARDWARE.md).
    - It drives the installed helper over its control socket, with the shared contract (`shared/daemon-api.ts`).
    - It reads the routing table and VPN state with the tested `scripts/ci/local-root-lib.mjs`.
    - It downloads public speed-test files with curl, and asks the owner at the right moments.
  - **Measuring:**
    - Per-network shares come from the helper's `stats`, sampled every 0.5 s.
    - Every network is capped at 16 Mbit/s with the helper's `setLimit` (4 Mbit/s while one is unplugged). So a
      download lasts long enough to measure on fast Ethernet, and the data stays near 200 MB plus about 50 MB per
      network unplugged. The run states this before it starts.
  - **Safety:**
    - It never runs sudo. The crash check is optional: the owner runs the `sudo kill -9` it shows in a second
      Terminal window. Running sudo from inside the script (the first version) let the script's prompt and sudo
      read the keyboard at once, which echoed a password on screen.
    - Any failure in the preflight stops before anything changes.
    - Ctrl-C ends the prompt or wait in progress.
    - A `finally` always restores the limits and sticky sites, turns merging off unless it was on, and checks that
      no capture route is left (or prints the cleanup command).
    - The commands that restore the limits are printed up front, in case the run is cut off.
  - **Mergelane's own downloads** (`IP_BOUND_IF` while merging is on) are confirmed by the owner from the
    download's networks, the one check the script can't see.
  - **Report:** `local-ci-logs/hardware-<time>/` (ignored by git), with no addresses.
  - **Tests:** `scripts/hardware/hardware.test.mjs` runs the suite against a stand-in Mac, and `ci.yml`'s
    repo-checks gains it with the 90% line gate, like the other scripts.
- Consequences:
  - The exit criterion ("hardware suite green on the owner's Mac") is met by a passing run's report, which the owner
    shares.
  - A self-hosted runner could still run the checks that need no hands, by passing `--skip unplug,sleep,vpn,crash,app`
    and answering "y" to start. That stays a later choice.
  - The public test files could move or change. The preflight's 1 MB download and each check's note show it.

## ADR-0051: The sidebar offers the helper's update as soon as Mergelane opens

- Status: Owner (2026-11-12). The owner asked why the app and the helper update separately, and chose this
  over the old flow.
- Context:
  - The app updates itself (ADR-0036), but the helper is a root LaunchDaemon in `/Library/PrivilegedHelperTools`
    and `/Library/LaunchDaemons`. Only an administrator may replace it, so the app can't update it silently.
    `SMAppService`, which would bundle and update it, needs a Developer ID (CLAUDE.md: later).
  - Until now the only way was Networks › System merge › Update. After an app update the owner had to know to
    look there, and the M3.8 run found the owner's helper still at 0.1.0 three app versions later.
- Decision:
  - **Notice:** `HelperUpdateNotice` sits in the sidebar's foot under `UpdateNotice`, in the same style. It reads
    "Update the helper to match Mergelane <version>. System merge needs it. Your Mac asks for your password.",
    with **Update…** and **Later**.
  - **When it shows:** the helper is installed and out of date (the snapshot's `helperOutdated`). It is checked at
    launch and whenever the window comes to the front, so it appears as soon as an updated Mergelane opens.
    Someone who never installed the helper is never asked.
  - **Update…** runs the same install as Networks' Update (`installSystemMerge`): one administrator prompt, and
    merging that was on comes back on. A failure shows its reason in the notice.
  - **Later** hides it for this launch only.
  - **On Networks** it is hidden: the System merge section's banner says the same with more.
- Consequences:
  - The app and the helper are still two updates with one password prompt between them. That prompt now comes up
    by itself instead of being found.
  - A real update needs the packaged app. Tests run the prompt through the test seam (ADR-0046) or a development
    build, which says it needs the packaged app.

## ADR-0052: Networks that connect mid-download join it; tunnels aren't networks

- Status: Owner (2026-11-12). The owner plugged in an iPhone while a download ran on Wi-Fi and saw it stay on Wi-Fi
  only.
- Context:
  - Each download keeps its own list of networks. A network that connected while it ran was added switched off
    (Plexo's behaviour, imported as it was and never decided here), so merging needed a manual switch per download.
  - macOS tunnels (`utun0`: a VPN app, iCloud Private Relay, or system merge's own) have addresses, so they were
    listed as networks for downloads. They carry traffic over a real network rather than being one.
- Decision:
  - **Joining:** a network that connects while a download runs, or that wasn't there when it was saved, joins it
    switched on. Roles (ADR-0045) and routing (ADR-0040) still decide what it carries. A download that can only
    use one connection (the server doesn't take byte ranges) keeps to its one network.
  - **The user's choice is kept:** a network switched off for a download, or left out in New download, is marked
    `chosenOff` on that download. It stays off when it drops out and comes back, and the mark is kept while the
    network is gone. Switching it on clears the mark. Downloads saved before this have no marks, and their networks
    keep their current switch.
  - **Tunnels:** on macOS, `utun`, `ipsec`, `ppp`, `gif`, `stf`, `tun` and `tap` devices are never listed as
    networks (`shared/tunnels.ts`, used by `listActiveInterfaces`).
- Consequences:
  - Plugging in a phone speeds up what's already downloading, with no clicks.
  - Someone who wants a download to stay off a network switches that network off for it once.


## ADR-0053: Mergelane for Windows, on its own branch

- Status: Owner (2026-11-12). The owner asked for a Windows version. Asked what is needed, they chose:
  - support for Windows 10 and Windows 11, alongside the Apple-silicon Mac;
  - PCs with Intel/AMD (x64) and with ARM (arm64) chips;
  - free tools and services only;
  - CI paused for both the macOS and the Windows checks;
  - start Windows now, ahead of the Safari extension;
  - all of it on a separate branch.
- Context:
  - CLAUDE.md said "no Windows". Both upstreams ran on Windows: Plexo had Windows builds and an NSIS installer, and
    Net Merge had Wintun-based Windows files (`tun_windows.go`, `nics/*_windows.go`, `platform_windows.go`,
    `state/replace_windows.go`, `scripts/fetch-wintun.ps1`). Mergelane removed them (`docs/UPSTREAM.md`).
  - Electron supports Windows 10 and later, with x64 and arm64 binaries (Electron's README, "Platform support").
  - Microsoft's docs:
    - SmartScreen shows "Windows protected your PC" for an unsigned app, and the user can choose "Run anyway".
    - With Smart App Control in enforcement mode (Windows 11), an app that isn't signed by a trusted CA and isn't
      known to Microsoft is blocked, with no way round it. Turning Smart App Control off is one-way in Settings.
    - Code signing that Windows trusts costs money (Azure Artifact Signing about $9.99 a month, for individuals
      in the US or Canada only; or a certificate at $150–300 a year). The free routes are SignPath Foundation's
      open-source program (its terms ask for automated builds from the public repository) and the Microsoft Store
      (free registration for individuals).
    - Windows 10 reached end of support on 14 October 2025. Consumer Extended Security Updates ended on
      13 October 2026.
  - Winsock's `IP_UNICAST_IF` / `IPV6_UNICAST_IF` set a socket's outgoing interface on computers with several
    networks. They are the Windows counterpart of `IP_BOUND_IF`.
  - Wintun is a TUN driver for Windows, shipped by its authors as prebuilt, signed DLLs for AMD64, x86, ARM64 and
    ARM that may be distributed with other software (wintun.net). Its source is GPL-2.0, and the prebuilt DLLs
    have their own licence inside the ZIP.
- Decision:
  - **Platforms:** Windows 10 and 11, x64 and arm64, plus macOS 27 on Apple silicon as before. Windows 10 22H2 is
    the oldest version tested, because it is the last Windows 10 release. (The macOS minimum is 13 since ADR-0065.)
  - **Branch:** all Windows work is on the long-lived `windows` branch, made from `main` at 0.3.5 + #73. Work there
    in milestone branches made from `windows`, with pull requests into `windows`. `main` keeps receiving Mac fixes,
    and `windows` merges `main` in regularly. Merging `windows` into `main` is the owner's decision.
  - **Signing:** free only. Windows builds are unsigned until a free route is approved (SignPath Foundation needs
    CI; the Microsoft Store needs research on the helper). The README states Smart App Control's block plainly.
  - **CI:** paused for macOS and Windows (ADR-0020 still holds).
  - **Where (owner, 2026-11-12):** Claude builds everything on the owner's Mac, in a separate `mergelane-windows`
    worktree on the `windows` branch. The owner installs the builds on their Windows laptop and runs the Windows
    test kit there (`docs/WINDOWS-PLAN.md`, "How Windows is tested"). Claude never runs on the laptop.
  - **Safari:** postponed, not dropped. Phase 3 is otherwise complete.
  - **Order:** the plan in `docs/WINDOWS-PLAN.md`, W1 to W6. In-app merging, the extension, the media tools, the
    installer and updates come first. The system-wide helper comes last, because it is the largest and riskiest
    part.
- Consequences:
  - CLAUDE.md on the `windows` branch is updated: platforms, free-only signing, the Windows architecture, the
    `IP_UNICAST_IF` rule, Windows tests, and the safety rules for the owner's Windows laptop.
  - Every macOS test must keep passing on the `windows` branch. Platform code goes behind `process.platform`
    checks and Go build tags.
  - Windows 10 users get no more security updates from Microsoft. Mergelane still runs there, but the README says
    Windows 11 is recommended.
  - Users whose Smart App Control is On can't run unsigned builds, until free signing is in place.

## ADR-0054: The Windows test kit: built on the Mac, run by the owner on the laptop, read back here (W1)

- Status: Proposed with W1's first pull request (2026-11-12). It fills in `docs/WINDOWS-PLAN.md`, "How Windows is
  tested", including how the kit's PowerShell is tested.
- Context:
  - Claude works only on the owner's Mac; the owner runs Windows builds on their laptop (ADR-0053). CI is paused.
  - The laptop must need no installs. Windows 10 and 11 come with Windows PowerShell 5.1.
  - Windows' default execution policy on client PCs is Restricted, which runs no scripts. `powershell.exe
    -ExecutionPolicy Bypass` sets the policy for that session only: it isn't stored, and it ends with the session.
    A Group Policy setting overrides it. (Microsoft Learn, `about_Execution_Policies`, PowerShell 5.1.)
  - Windows PowerShell reads a script without a byte-order mark in the ANSI code page, so non-ASCII text is garbled
    (`about_Character_Encoding`).
  - Smart App Control's mode is the registry value `VerifiedAndReputablePolicyState` under
    `HKLM\SYSTEM\CurrentControlSet\Control\CI\Policy`: 0 Off, 1 On, 2 Evaluation (Microsoft Learn, "Test your
    app's signature with Smart App Control"). The chip is `Win32_Processor.Architecture` (9 x64, 12 ARM64). The
    Downloads folder is the `{374DE290-123F-4565-9164-39C4925E467B}` value under `HKCU\...\Explorer\User Shell
    Folders` (FOLDERID_Downloads), `%USERPROFILE%\Downloads` by default.
  - Windows 11 on Arm runs x64 programs through emulation; Windows 10 on Arm doesn't (Microsoft Learn, "How
    emulation works on Arm").
  - `go test -c -o <file>` compiles a package's tests into a program without running it; flags to that program
    need the `test.` prefix; a package with no test files for the platform produces no program (`go help test`,
    `go help testflag`, Go 1.27.3).
- Decision:
  - **The kit** is a folder and a zip of it, built by `node scripts/windows/kit.mjs` into `dist/` (ignored by
    git). It holds `test-kit.ps1`, `Run test kit.cmd`, `README.txt`, `kit.json` and the Go test programs.
  - **Starting it:** the owner double-clicks `Run test kit.cmd`, which runs
    `%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe -NoProfile -ExecutionPolicy Bypass -File
    test-kit.ps1` and then waits for a key. No setting changes.
  - **The script** (`scripts/windows/test-kit.ps1`) targets Windows PowerShell 5.1 and stays ASCII; `kit.mjs`
    refuses to build a kit otherwise. It:
    - stops if it has administrator rights;
    - reads the Windows version, the chip and Smart App Control (read only), and whether Windows marked the kit
      as downloaded (the `Zone.Identifier` stream);
    - lists the names, sizes and dates in Downloads before and after, and reports any change;
    - checks each program's SHA-256, then runs the ones this PC's chip can run (`Start-Process -Wait`, output
      redirected into the kit's `results` folder);
    - writes `report.txt` in the kit folder and copies it to the clipboard. The user's profile path is replaced
      with `%USERPROFILE%`.
  - **Go test programs:** `GOOS=windows GOARCH=amd64|arm64 CGO_ENABLED=0 go test -c -cover -trimpath`, one per
    package listed in `kit.mjs`'s `GO_PACKAGES`. Without cgo there is no `-race` on Windows; `go test -race` keeps
    running on the Mac. Each program writes a coverage profile; the report carries back the lines for
    `*_windows.go` files, so the coverage of Windows-only code is measured where it runs. A package can carry
    `until: "W<n>"`: before that milestone its failures are reported as "not yet" and don't fail the run.
  - **The report** is JSON between two marker lines, so it survives being pasted into a chat.
    `node scripts/windows/report.mjs [file]` (or standard input) says what it shows, lists per-file coverage of
    the Windows-only files, and exits 1 if something that must pass failed or Downloads changed.
  - **How the PowerShell is tested:** everything that can run anywhere lives in Node (`kit.mjs`, `report.mjs`),
    tested on the Mac with `node --test` to at least 90% of lines. The script stays thin, and its tests on the Mac
    are static (`kit.test.mjs`): ASCII only; the same report markers as `report.mjs`; it reads the `kit.json`
    fields `kit.mjs` writes; it contains no command that changes the system (registry writes, execution policy,
    services, routes, firewall, Defender, downloads, elevation); it writes only inside the kit folder. Its first
    real run is the owner's. Parsing and linting it on the Mac (PSScriptAnalyzer, Pester) would need PowerShell 7
    installed here, which is the owner's decision.
- Consequences:
  - The owner needs nothing installed on the laptop, and no setting changes there.
  - With Smart App Control On, Windows may refuse the unsigned test programs; the report shows it.
  - A Group Policy that fixes the execution policy would stop the kit; the owner would see PowerShell's message.
  - Later milestones add steps to the same kit: the unpacked app (W1), the extension (W2), media (W3), the
    installer (W4) and, after a warning, the administrator steps (W5).

## ADR-0055: On Windows, a download socket is pinned by its source address (W1)

**Status:** accepted, 2026-11-12. **Milestone:** W1 (`docs/WINDOWS-PLAN.md`, pull request d).

### Context

On macOS, Mergelane makes each download socket itself (libc through koffi), sets `IP_BOUND_IF` on it, and hands
it to Node as a file descriptor, because binding the source address alone doesn't keep a socket off system
merge's capture routes there (CLAUDE.md). The Windows plan asked first whether Node on Windows can take a socket
made outside it, and to decide the design from the answer.

What the documentation says:

- **Node:** `net.Socket`'s `fd` option wraps "an existing socket with the given file descriptor". On Windows a
  Winsock socket is a `SOCKET` handle, not a C runtime file descriptor, and Node's documentation doesn't say that
  it can wrap one. Not verified either way; it would need a Windows run.
- **Microsoft Learn, `MIB_IPINTERFACE_ROW` (Remarks):** Windows Vista and later use the strong host model by
  default (`WeakHostSend` is false). "With the strong host mode, a unicast packet can be sent out a specific
  interface that does not have the lowest metric for a route by binding the socket to the source address of the
  specific interface." `IP_UNICAST_IF` exists too (IPPROTO_IP socket options), but needs the socket's handle,
  which Node doesn't expose on Windows.

### Decision

- On Windows, a download socket is pinned by binding it to its network's own address (`localAddress`), which
  Node supports everywhere. `deviceBindingSupported()` is true on Windows without loading anything, so the app
  no longer warns that combining is unavailable there.
- The macOS path (`IP_BOUND_IF` through koffi) is unchanged.
- CLAUDE.md's Windows pinning rule now says this instead of `IP_UNICAST_IF` through koffi. The system-wide helper
  (W5) still uses `IP_UNICAST_IF` for its own sockets: Go can set it directly (`nics/egress_windows.go`).

### Consequences

- **The weak host model breaks it.** An adapter with weak host send or forwarding turned on (Mobile Hotspot,
  Internet Connection Sharing, Hyper-V and some VPNs turn these on) routes by destination only, ignoring the
  bound address, as upstream Net Merge found. In-app downloads then follow the routing table on that adapter.
  W5's helper turns these off on the adapters it merges while it runs, and puts them back after, as upstream did.
- No native code runs for downloads on Windows, so nothing there can fail to load.
- Proven only on the laptop: the kit's checklist downloads over two networks and watches both carry traffic.

## ADR-0056: The browser bridge on Windows: a named pipe and per-user registry keys (W2)

**Status:** accepted, 2026-11-12. **Milestone:** W2.

### Context

On macOS the native messaging host reaches the app over a 0600 Unix socket in the app's folder, and each browser
finds the host through a manifest file in its own profile folder. On Windows, Node serves a local server as a named
pipe ("On Windows, the local domain is implemented using a named pipe"), Go's net package can't dial one, and the
browsers find hosts through the registry.

### Decision

- **Transport:** the app listens on `\\.\pipe\mergelane-browser-<hash>`, the hash being the first 16 hex digits of
  the SHA-256 of the app folder's path (A-Z lowercased). One pipe per folder keeps a test profile away from the
  user's Mergelane, and keeps account names out of the system's pipe list. The default named-pipe security gives
  other users read access only (Microsoft Learn), so no chmod-like step is needed. The host opens the pipe with
  `CreateFile(… FILE_FLAG_OVERLAPPED …)` and `os.NewFile`, which Go makes pollable, so deadlines work.
- **Registration:** two manifests in the app's folder and one `HKCU` key per installed browser that documents one
  (Chrome, Edge, Firefox), written with `reg.exe` on every start. Chromium, Brave and Vivaldi are "not supported
  yet" on Windows, as Brave and Vivaldi are on macOS.
- **Wake:** `Mergelane.exe` is started with `CREATE_BREAKAWAY_FROM_JOB`, as MDN asks of any process a host starts
  to outlive it, falling back to a start inside the job.
- **Test runs** with their own `--user-data-dir` register nothing, as with `mergelane://`.

### Consequences

- The uninstaller (W4) must delete the three keys and the manifests.
- A user whose Group Policy turns off user-level hosts (Edge's NativeMessagingUserLevelHosts) can't use the
  extension; nothing Mergelane can do without administrator rights.
- The test kit checks the pipe's health answer after the window opens, which proves the app side on the laptop.
  Loading the extension in a browser stays on the kit's checklist.

## ADR-0057: The media tools on Windows, fetched and built on the Mac (W3)

**Status:** accepted, 2026-11-12. **Milestone:** W3.

### Context

Windows needs yt-dlp, Deno and FFmpeg for x64 and arm64. yt-dlp and Deno publish official Windows builds for both
chips in the pinned releases. FFmpeg must stay Mergelane's own minimal LGPL build from the signed source (ADR-0028),
built on the Mac like everything else (ADR-0053).

### Decision

- **One manifest per chip** (`tools-windows-x64.json`, `tools-windows-arm64.json`), with the same versions as
  `tools.json`. `fetch.mjs` learns a manifest's target (`platform`, `arch`): Windows programs are named `.exe` and
  their chip is read from the PE header.
- **yt-dlp:** the unpacked Windows builds, shipped unchanged, with their own third-party licence list.
- **Deno:** the official Windows zips.
- **FFmpeg:** cross-compiled with llvm-mingw 20261020 (macOS universal build), with zlib 1.3.2 built from source
  and linked in statically, so the program needs only Windows' own DLLs. Both archives are pinned by SHA-256 and
  passed to the build script by `fetch.mjs` (`buildInputs`), with the chip (`buildArgs`). The LGPL guard reads
  `config.h`. x64 is built without hand-written assembly (no nasm), which stream copy doesn't need.
- **Pins:** the newest llvm-mingw and zlib were about a week old, so the previous ones were pinned. Their SHA-256s
  were taken from the downloads over GitHub's TLS. zlib's PGP signature was not checked here: that would mean
  importing its author's key.

### Consequences

- Each Windows FFmpeg build takes about a minute and a half on the Mac and downloads the 124 MB toolchain once per
  build. The stamps keep it from rebuilding until something pinned changes.
- Every release attaches zlib's source and the Windows build script next to FFmpeg's (W4's release script).
- The Windows programs are proven on the laptop: the kit's checklist downloads a video, which runs yt-dlp, Deno and
  FFmpeg.

## ADR-0058: The Windows installer, updates and releases (W4)

**Status:** accepted, 2026-11-12. **Milestone:** W4.

### Context

Windows users need an installer that asks for no administrator password, updates from Settings › Updates as on the
Mac, and the same draft release as the Mac files. CI is paused (ADR-0020), so the release is built on the Mac, and
the builds stay unsigned until free signing is set up (ADR-0053).

### Decision

- **Installer:** electron-builder's NSIS target, one-click and per user (`perMachine: false`), so it installs into
  the user's own programs folder without administrator rights and opens Mergelane afterwards. **One installer per
  chip**, `Mergelane-<version>-<x64|arm64>-setup.exe`, each built alone with `--x64` or `--arm64`: a chip list under
  `win.target` overrides those flags and packs both chips into one installer (seen on the first W4 build). The
  elevate helper is left out (`packElevateHelper: false`): it serves per-machine installs and electron-updater,
  which Mergelane doesn't use.
- **Open with, never the default:** `build/installer.nsh` gives `.torrent` and `.nzb` Mergelane's own ProgIDs under
  `HKCU\Software\Classes` and lists them in each extension's `OpenWithProgids`, which adds Mergelane to Open with
  without changing the default app (Microsoft Learn, "How to Include an Application in the Open With Dialog Box";
  "File Types" for the `SHChangeNotify` call). This matches the Mac's `LSHandlerRank: Alternate`.
- **No `magnet:` handler yet.** Microsoft documents the "a choice, not the default" registration for protocols
  (Default Programs, `RegisteredApplications`) only under `HKEY_LOCAL_MACHINE`, which needs administrator rights.
  A per-user `HKCU\Software\Classes\magnet` key would take magnet links from a torrent app installed for all users.
  Magnet links still reach Mergelane by pasting, the clipboard offer and the browser extension. An opt-in setting
  can come later.
- **Uninstall:** on a real uninstall (not the one an update runs, `${isUpdated}`), the hook removes what Mergelane
  wrote for the user: the Open with entries, the browsers' native messaging keys and their manifests (ADR-0056),
  `mergelane://`, and the Open at login entry. Settings and downloads stay, as the one-click uninstaller leaves app
  data by default.
- **Updates:** Settings › Updates picks the installer for this PC's chip by name (`shared/releases.ts`,
  `updateAssetName`), checks its SHA-256 against `SHA256SUMS` as on the Mac (ADR-0036), starts it and quits. The
  installer replaces the old version and opens the new one.
- **Releases:** `scripts/release/local-release.mjs` and `release.yml` build, after the Mac app, the Windows helpers,
  the Windows media tools, both installers, and run `scripts/windows/check-build.mjs`. The release attaches the
  installers and the Windows sources (zlib and the Windows FFmpeg build script, ADR-0057), lists them in
  `SHA256SUMS`, and the notes gain an "Install on Windows" section. `--mac-only` leaves Windows out of a dry run
  only: a published release without the installers would offer Windows users an update they can't install.
- **Checks:** on the Mac, `check-build.mjs` reads what can't be run there: each installer exists, every program in
  each chip's app is built for that chip (PE header), the app's `package.json` says the version, and
  `Mergelane.exe`'s Electron fuses match `electron-builder.yml` (read with `@electron/fuses`). On the laptop, the
  test kit installs each installer silently into its own folder, opens the app, checks the window, the browser
  bridge, the helpers' versions and the Open with entries, uninstalls it and checks nothing is left.

### Consequences

- **Unsigned:** SmartScreen may stop the installer until the user clicks **More info › Run anyway**. Smart App
  Control **On** blocks it with no way round it. The README and the release notes say so and never tell users to
  turn Smart App Control off.
- The helpers' version stamp can't be checked on the Mac: `go version -m` shows no `-ldflags` for these `-trimpath`
  builds, and a Windows program can't run here. The kit runs the helpers on the laptop instead.
- A release takes about ten minutes more (two Windows FFmpeg builds and two installers).
- Only the laptop can prove the install, SmartScreen's prompt, Open with, the uninstall and the update itself (which
  needs two Windows releases).

## ADR-0059: The system-wide helper on Windows: a LocalSystem service, a named pipe, Wintun (W5)

**Status:** accepted, 2026-11-12. **Milestone:** W5.

### Context

System merge needs a privileged helper on Windows as on macOS (ADR-0005): a virtual adapter, capture routes and a
control API the app drives. Net Merge's Windows engine is an elevated tray program with no service and no API, so
only its adapter and route code carries over. The app has no Apple-style password prompt on Windows, and Node.js
can't speak Unix sockets there. CLAUDE.md: no Network Extension equivalent, crash safety, coexist with VPNs.

### Decision

- **Engine:** Net Merge's `tun_windows.go` (2b333a3) re-imported: a Wintun adapter named `mergelane` (type
  `Mergelane`, its own fixed GUID), its address and MTU set with `netsh`, and two `/1` capture routes added with
  `route` without `-p`, so they never outlive a restart. Both tools run by their System32 path. While capture is
  on, weak host send and forwarding are turned off on the links (Windows ignores a pinned socket there) and put
  back on off, after a crash, or by `cleanup`; the record of what to put back lives in the state folder.
- **Wintun:** the official signed `wintun.dll` 0.14.1 per chip, pinned by the SHA-256 wintun.net publishes, fetched
  by `build-helpers.mjs`, shipped beside the helper with its licence (WireGuard LLC's Prebuilt Binaries License:
  redistribution allowed alongside software that uses only `wintun.h`'s API; not open source).
- **Service:** `mergelane-daemon.exe install` copies the program and `wintun.dll` into `%ProgramFiles%\Mergelane`
  (only administrators may change it: the app's own folder is the user's, and a SYSTEM service must never run a file
  a user can replace), then registers the service `mergelane-daemon`: automatic start, LocalSystem, and recovery
  that restarts it after 1, 5 and 30 seconds, also when it ends with an error. An installed helper is stopped
  before its files are replaced. `uninstall` stops and deletes the service, cleans up, and removes the program.
  The state folder, `%ProgramData%\Mergelane\daemon` (prefs, limits, log), is owned by Administrators with
  full control for SYSTEM and Administrators and read for users, nothing inherited, set every time the helper
  starts.
- **Control API:** the same protocol (`shared/daemon-api.ts`) over the named pipe `\\.\pipe\mergelane-daemon`
  (go-winio 0.6.2, already in the module graph through tun2socks). Its security descriptor allows SYSTEM,
  Administrators and the one user the app installed it for, so Windows refuses everyone else before a connection
  exists; that replaces macOS's `LOCAL_PEERCRED` check. Only a user account's SID is accepted (`S-1-5-21-…`,
  `S-1-12-1-…`), never a group such as Everyone.
- **Install from the app:** Windows' administrator prompt (User Account Control) through PowerShell's
  `Start-Process -Verb RunAs`, with the script passed as `-EncodedCommand` and every argument quoted for
  `CommandLineToArgvW`. The app passes its own user's SID (from `whoami /user`). An elevated program's output
  can't be read back, so the helper writes "ok" or its error to a new `--report` file the app names; a declined
  prompt is exit code 1223 (ERROR_CANCELLED).
- **VPN guard:** the routing table is read with `GetIpForwardTable2`. A route counts as a tunnel's when its adapter
  isn't network hardware (by IANA ifType) or when it is a `/1` half (OpenVPN's TAP adapter calls itself Ethernet,
  but only a VPN splits the default route). Windows' own VPN connections that are up (PPP adapters) count as on, as
  macOS's network services do.

### Consequences

- Wintun's docs don't promise the adapter disappears if the helper is killed, so crash safety rests on the
  service restarting at once and cleaning up first (routes on the `mergelane` adapter, strong-host settings), on
  `cleanup`, and on the routes not surviving a restart. The laptop's System merge test kills the helper to prove it.
- The kit's Go tests now run the API over the pipe and the daemon command's tests on Windows; nothing waits for W5.
- The System merge test is the one part of the kit that changes the PC: opt-in, as administrator, after the owner
  types YES, refusing next to an installed helper, and always removing the helper again.
- The app speaks of "an administrator's permission" on Windows where macOS asks for a password.

## ADR-0060: The Windows 11 look: Mica, a Windows title bar and navigation pane, Windows geometry (W7)

**Status:** accepted, 2026-11-13. **Milestone:** W7. **Changes:** the "Liquid Glass on Windows" part of W1f
(`docs/WINDOWS-PLAN.md`, Windows habits).

### Context

The owner's redesign prototype (`design-system/mergelane/redesign/prototype.html`, its "Windows 11" study) shows
how the same window should look on Windows 11. W1f had only swapped the Mac's traffic lights for Windows' caption
buttons and offered Liquid Glass on Windows 11 as acrylic. The study asks for more, and for less: Liquid Glass is
macOS's design language, so Windows gets Windows' own material and shapes instead.

### Decision

- **Material:** Mica behind every theme on Windows 11 22H2 (build 22621) and later, through Electron's
  `backgroundMaterial: 'mica'` (BrowserWindow docs: Windows 11 22H2 and later). The page is clear where the title
  bar and the navigation pane sit, so Mica shows through; the content sits on its own layer with a hairline top
  edge and an 8px top-left corner. Reduced transparency, or an older Windows, gives the ground the study
  draws: the theme's window colour with 7% of its accent (`shared/themes.ts` `windowsGround`).
- **Liquid Glass is the Mac's only.** Settings › Appearance doesn't offer it on Windows and says why. A Liquid
  Glass choice saved on a Mac (settings can be copied) opens as Porcelain on Windows and stays saved, so the Mac
  still shows it (`themeOnPlatform`).
- **Title bar:** Microsoft's standard title bar (Learn, "Title bar design"): 32px, the 16px window icon 16px from
  the left edge, the title 16px after it in Segoe UI Variable at caption size (12px), dimmed while another window
  has the focus. Windows draws the caption buttons (`titleBarOverlay`, 32px), so snap layouts work.
- **Navigation pane:** NavigationView's left pane: 248px, 36px items on a 4px backplate, and one 3×16px accent pill
  that slides to the current place.
- **Geometry** (Learn, "Geometry in Windows"): 8px for dialogs, menus and flyouts; 4px for everything in the page
  (buttons, fields, cards, lists) and for tooltips; 6px for a segmented control's track.
- **Controls:** buttons dim when pressed instead of shrinking, with a hairline that is darker along the bottom;
  a focused text field gets a 2px accent line along its bottom edge; toggle switches are Fluent's (40×20, outlined
  when off, the knob growing on hover and stretching when pressed). The app's own type stays Archivo, which ships
  inside the app.
- **Words:** "Start with Windows", Task Manager's way of counting CPU, and Windows' administrator approval.
- **Testing:** `MERGELANE_E2E_RENDERER_PLATFORM=win32` (ignored by packaged builds) renders the Windows look on
  the Mac, so `e2e/windowsLook.spec.ts` checks the real stylesheet in Chromium. What Windows draws itself (Mica,
  the caption buttons) is on the laptop checklist.

### Consequences

- Windows 10 and Windows 11 before 22H2 get the solid ground: same layout, no Mica.
- The notification-area icon and its flyout and menu from the study are ADR-0061.

## ADR-0061: Mergelane in Windows' notification area: the mark, a flyout and a menu (W7)

**Status:** accepted, 2026-11-13. **Milestone:** W7.

### Context

W1 gave Windows a notification-area icon that was the app's full icon, opened the window on a click and had a two-item
menu. The redesign's Windows 11 study draws more: the blue mark alone, a flyout on a click with the merged speed, each
network, Open and Pause all, and a menu on a right-click. Microsoft's notification-area guidance (Learn, "Notification
Area") agrees: an icon with 16, 20 and 24px versions; a tooltip; a left click shows what people most want, near the
icon, gone when they click elsewhere; a right-click shows the menu with the default command first; items that don't
apply are removed, not greyed.

### Decision

- **Icon:** `app/resources/tray.ico`, the mark alone at 16, 20, 24, 32, 40, 48 and 64px, rendered from
  `brand/svg/mark.svg` by `design-system/mergelane/redesign/brand/tray/render.mjs`. ICO, as Electron's Tray docs
  recommend on Windows. It is loaded from its unpacked copy (`?asset&asarUnpack`), a real file for Windows' icon
  loader, and `check-build.mjs` checks that copy is there and is an ICO.
- **Tooltip:** "Mergelane", or "Mergelane: 4.2 MB/s merged" while bytes move.
- **Flyout (a click):** a small frameless window of the app's own page (`#tray`, `TrayFlyout.tsx`), 300px wide and as
  tall as its content, centred on the icon just clear of the taskbar on whichever edge it is, inside the work area
  (`shared/trayFlyout.ts flyoutBounds`). Windows 11 rounds it. It closes on a second click, on Esc, on Open Mergelane,
  or when anything else takes the focus. The window publishes what its sidebar shows (names, colours, speeds), the
  units and the theme (`useTrayStatus`), so the two never disagree; main passes it on.
- **Menu (a right-click):** Open Mergelane; Pause all downloads (only while something downloads or waits); Merge for
  every app with a check mark (only while the helper is installed, answering and current); Settings; Exit. A refused
  Merge opens the window on Networks, which says why. Electron menus can't put the default command in bold, so Open
  comes first. A double-click opens the window.
- **Pause all:** new `DownloadManager.pauseAll`, the user's own Pause for each download downloading or waiting, the
  waiting ones first so none starts in a paused one's place.
- **Closing the window:** Settings › General's switch on Windows is now "Keep running in the notification area when I
  close the window" (the same `menuBarSpeed` setting). On, closing the window keeps Mergelane there. Off, closing it
  quits, unless downloads run or a browser needs Mergelane (as before).
- **Testing:** the test knob (ADR-0060) also gives a test run on the Mac the Windows shell, with a stand-in for the icon
  that a test clicks, right-clicks and chooses from; the flyout is the real window.

### Consequences

- What Windows draws (the icon at each scale, the menu, the flyout's corners and place) is on the laptop checklist.
- On Windows, Settings no longer has a separate "show the merged speed" switch: the tooltip always shows it while the
  icon is there.

## ADR-0062: Ping through system merge gets the real reply, over a link

**Status:** accepted, 2026-11-13. **Milestone:** fix found by an audit of system merge on the owner's Mac.

### Context

An audit of the owner's Mac with system merge on checked where every socket's traffic went (`netstat -anv`,
`nettop` by interface for 90 s, the interface counters). Every app's internet traffic went through the TUN; only the
daemon's own pinned sockets used the link, and only Bonjour, AirDrop and Continuity used `en0` directly, all
local-network traffic. One thing never reached a network at all: ping.

`ping 1.1.1.1` answered in 0.2 ms over Wi-Fi, and `ping 203.0.113.9` (TEST-NET-3, where nobody is) answered too.
tun2socks v2.7.0 answers every IPv4 echo request itself when no `ICMPHandler` is given (`core/icmp.go`,
`handlePacket4`), and upstream net-merge gave none. So while system merge was on, ping said every host was up, even
with every link dead, and any app or script that checks the internet with ping was told it worked.

### Decision

- **The relay.** `internal/tun/icmp.go` is the TUN's `ICMPHandler`. It takes every IPv4 echo request, sends the app's
  ICMP message unchanged through a link with `engine.Balancer.Echo`, and writes only the real reply back into the
  TUN, as from the host. With no reply within 5 s, the app gets none, as without Mergelane.
- **The link.** Picked like a UDP flow's: balanced, or the site's link while sticky-per-site is on (the address is
  the site, ADR-0048). A link that can't open the socket is skipped, and sidelined if the error says it is down. The
  ping is counted on its link's bytes. It holds no balancing slot.
- **The socket (macOS).** A datagram ICMP socket, the unprivileged kind `ping` itself uses: `IP_BOUND_IF` to the
  link (as `nics.ForceEgress` pins every other daemon socket, so the capture routes can't take it back), bound to the
  link's address and connected to the host, with `IP_STRIPHDR` as `golang.org/x/net/icmp` sets it on Darwin.
- **Limits.** Pings to a multicast or broadcast address are not relayed and get no reply. At most 128 pings are
  relayed at once; more are dropped, as on a congested link. Other ICMP (timestamps, replies) is left to tun2socks.
- **Windows** keeps tun2socks' handler for now (`engine.EchoSupported` is false there): it needs another socket
  (`IcmpSendEcho2Ex` from the link's address is the likely one), and that can only be proven on the laptop.

### Consequences

- Ping, and anything built on it, tells the truth while system merge is on. Measured on the owner's Mac through the
  new code on the real Wi-Fi: 1.1.1.1 in 28.6 ms and 8.8.8.8 in 41.8 ms (before: 0 s for both), and no reply from
  203.0.113.9 (before: an instant reply).
- Still not real through the TUN: traceroute (its probes are UDP or ICMP with a short TTL, which the userland stack
  ends inside the Mac), ping over IPv6 (no reply, which is honest), and ping on Windows (made up, as before).
- The tests can't count on the Mac answering its own pings: with the firewall's stealth mode on, as on the owner's
  Mac, macOS drops every echo request, loopback included. So the round trip is tested with a stand-in socket, and the
  real socket is tested for opening pinned, sending, deadlines and its failures.

## ADR-0063: The browser extension blocks ads with uBO Lite, and is GPL-3.0-or-later

**Status:** accepted, 2026-11-13. Owner's decision: "go with option 1 with your recommendations" (one extension,
built on uBlock Origin's code, the extension licensed GPL-3.0-or-later).

### Context

The owner wants ad and tracker blocking in Mergelane's one browser extension rather than a second extension. Two
projects were reviewed from their source (gorhill/uBlock `2bc679d`, AdAway/AdAway `928cda7`):

- **AdAway** is an Android app (Java), blocking by host name through the hosts file (root) or a local VPN's DNS
  proxy. Nothing in it runs in a browser, on macOS or on Windows. Only its hosts list (CC BY 3.0) would be useful,
  and uBO Lite already carries comparable host lists.
- **uBlock Origin**'s classic engine needs blocking `webRequest`, which Chrome removed with Manifest V2 (Chrome 138,
  Chrome's MV2 deprecation timeline). Its Manifest V3 edition, **uBO Lite**, compiles filter lists into Chrome's own
  blocker (`declarativeNetRequest`) at build time, hides leftover ad boxes and runs scriptlets through
  `scripting.registerContentScripts`, and has Chromium, Edge, Firefox and Safari builds. Mergelane's extension is
  already MV3.
- Both are GPL-3.0. CLAUDE.md said app code is MIT; the owner approved the extension becoming GPL-3.0-or-later.

### Decision

- **One extension, uBO Lite inside.** `scripts/adblock/ubol.mjs` fetches uBO Lite's official release builds (the
  `.chromium.zip` for Chrome, Edge and Chromium; the `.firefox.signed.xpi` for Firefox), pinned by version and SHA-256
  in `scripts/adblock/ubol.json` as the media tools are (ADR-0027), into `app/extension/.cache` (gitignored).
  `build.mjs` copies the build into each browser folder, puts Mergelane's files on top and writes one manifest from
  both. uBO Lite's files keep their places (`js/`, `rulesets/`, ...), because they refer to each other by absolute
  paths; no Mergelane file has the same name (checked at build time). Its popup is left out.
- **Why the release build, not building from source:** uBO Lite's own build downloads the live filter lists, which
  change every few hours, so it can't be pinned. Its release builds can, and each names the gorhill/uBlock commit it
  was made from (uBOL-home's `uBlock` submodule at the release tag). That commit's source is attached to every
  Mergelane release by `sources.mjs`, and the release notes have a section for the extension.
- **One service worker.** Chrome: `service-worker.js` imports Mergelane's background, then uBO Lite's, both as modules
  (Chrome's service-worker docs: static `import` with `"type": "module"`; no dynamic `import()`). Firefox: both in
  `background.scripts` with `"type": "module"`, as uBO Lite's own Firefox build does. Mergelane's comes first so it
  still runs if uBO Lite's fails to start.
- **Shared messages and storage.** uBO Lite's `runtime.onMessage` listener reads `request.what` and skips any whose
  `what` holds a colon, so every message Mergelane's pages send carries `what: 'mergelane:ask'` (`extension/src/ask.ts`).
  uBO Lite keeps its state in `storage.local` next to Mergelane's settings; Mergelane's listeners react only to their
  own keys (`ownChange`).
- **Mergelane's changes to uBO Lite** (`PATCHES`, each must match exactly once or the build stops): the blocked-request
  count on the toolbar badge is off by default, so the badge keeps counting a page's videos; uBO Lite doesn't change
  the toolbar icon, which keeps saying whether downloads go to Mergelane; its pages say "Mergelane" in place of "uBO
  Lite" in every language, with Mergelane's icons and mark. Its credits, links and About pane are unchanged.
- **The user's controls:** the popup's **Block ads on this site** switch sets that site's mode through uBO Lite's own
  messages (`popupPanelData`, `setFilteringMode`): off is "no filtering", on is the default mode (or "optimal" when
  blocking is off everywhere). The tab reloads, as uBO Lite's own popup does. Options › **Ad-blocking settings** opens
  uBO Lite's settings page (lists, default mode, custom filters, picker). Blocking is on by default, with uBO Lite's
  default lists.
- **No downloading of lists.** The extension uses the lists compiled into the pinned build; they change only when
  Mergelane pins a newer uBO Lite. The extension contacts no list servers, so "no servers" in CLAUDE.md still holds.
  uBO Lite's "imported lists" feature stays available: a list the user imports is downloaded from the address they
  give, and fetched again when it says it expires (`imported-lists.js`). Nothing is fetched unless they import one.
- **Licence:** the extension as built is GPL-3.0-or-later (`app/extension/LICENSE.md`, `LICENSE.txt` in each built
  folder). The app and Mergelane's own source stay MIT. The filter lists' licences are in `THIRD-PARTY-NOTICES.md`.
- **Version and minimums:** the extension is 1.1.0. Firefox needs 128 or later (uBO Lite's minimum); Chrome stays 123.
- **Saving the extension:** a copy is now about 39 MB and 1,000 files. Mergelane writes a saved copy next to its
  folder and swaps it in (`browsers.ts copyExtension`), so a browser never loads a half-copied folder.

### Consequences

- Each Mergelane release should pin the newest uBO Lite: take the two digests from its release page and the `uBlock`
  submodule commit at its tag, then run `node --test scripts/adblock/ubol.test.mjs` (it checks that every patch
  still applies to the cached builds) and the extension e2e specs.
- Filter lists are as fresh as the last Mergelane release; uBO Lite itself ships about weekly.
- The app bundle carries the extension twice (Chrome and Firefox), about 78 MB more before compression.
- The Chrome Web Store asks for one purpose per extension; that doesn't apply while the extension is loaded by hand
  (ADR-0038, ADR-0047), but would be a question for a store listing.
- Ad blocking on YouTube (uBO Lite's scriptlets) joins the lawyer's review before 1.0 (ADR-0026).
- Peter Lowe's list states no licence and the URLhaus filter's MIT may not cover its data; both are recorded as such.
- Custom filters that hide elements or run scriptlets need Chrome's per-extension "Allow User Scripts" switch
  (Chrome 138 and later; Chrome's `userScripts` docs). Network filters work without it.
- Tests: `scripts/adblock/ubol.test.mjs` (28, 100% of `ubol.mjs`), `extension/src/adblock.test.ts` and
  `settings.test.ts` (Vitest, 100% of both files), `e2e/extensionAdblock.spec.ts` (10 checks in Chromium: a
  request to an ad server is blocked and the site loads; Mergelane's and uBO Lite's messages both answer; the popup
  switch lets a site's ads through and blocks them again; the settings page opens as Mergelane with uBO Lite credited;
  the hiding scripts and scriptlets are registered for every site; at the complete level an ad box is hidden and the
  page's content isn't; the badge doesn't count blocked requests; a badware site is stopped on a block page that says
  Mergelane; the popup has no switch on the browser's own pages; uBO Lite's error log and the extension's pages stay
  free of errors), and the existing extension specs, which now run with uBO Lite in the extension. Firefox is not
  driven by the e2e suite.
- uBO Lite applies generic hiding rules (such as `#AdBillboard`) only at its "complete" level; at the default,
  "optimal", it hides with rules written for particular sites, and blocks requests and runs scriptlets everywhere.
  That is uBO Lite's own design, kept as it is.
- In Firefox, site access is granted after install, so uBO Lite starts at "basic"; it moves itself to "optimal" once
  the user allows access to all sites (`syncWithBrowserPermissions`), which the popup's Allow access asks for.

## ADR-0064: The connection speed test

**Status:** accepted by the owner, 2026-11-13 (plan approved in chat; questions A to D answered).

### Context

The owner asked for a speed test of each network and of the merged connection: download, upload, latency and
jitter, live progress, a comparison and a history, with real measurements only. Mergelane has no servers
(CLAUDE.md), so a test needs someone else's. The app already ties a socket to one network (`deviceBinding.ts`,
`routes.ts`, ADR-0055), and system merge balances each connection over the networks, keeping each website on one
network by default (ADR-0048).

### Decision

- **Server (owner, answer A):** Cloudflare's public speed test, `https://speed.cloudflare.com`: `GET /__down?bytes=N`
  and `POST /__up`, the endpoints Cloudflare's own MIT client uses (github.com/cloudflare/speedtest). It is
  contacted only when the user presses Start test, never on a schedule. Settings key `speedTestServer` points the test
  at another server answering the same two paths (Networks › Speed test › Change server…). Cloudflare publishes no
  terms or rate limits for other apps using these endpoints; if it limits or changes them, the test fails with the
  server's answer, and the setting is the way round it. Results are never sent anywhere.
- **Three kinds of test** (`shared/speedTest.ts`, `main/speedTest/`):
  - *Each network:* networks one after another, never at the same time, so networks behind one router or radio don't
    slow each other's result. Every connection is tied to the network, as downloads' are, so the result is right
    whether system merge is on or off.
  - *All together:* every chosen network at once, each with its own tied connections, as Mergelane's downloads use
    them. The total is what arrived on all of them together, sampled every 100 ms, not the networks' results added
    up; a test with two networks behind one 3 MB/s line measures about 3 MB/s (e2e/speedTest.spec.ts proves it).
    Each network's part is measured on its own connections at the same time.
  - *Other apps (owner, answer C):* connections tied to no network, so system merge's helper routes them as any
    other app's. Which networks carried the test comes from the helper's `stats` (no protocol change). With "Keep
    each site on one network" on, the test is one site and reaches one network; the setting is left alone and the
    result says so. A speed limit in system merge applies, and the result says so too. Offered only while system
    merge is on.
- **How it measures:**
  - *Latency and jitter:* one request to open the connection, then 20 empty responses (`bytes=0`) one after another on
    it. Latency is the median time to the first byte, less the server's own time from its Server-Timing header
    (`cfRequestDuration`, or the first metric with a duration). Jitter is the mean absolute difference between
    consecutive samples, as Cloudflare describes theirs.
  - *Download:* 6 connections per network for 10 s, requests starting at 256 KiB and doubling while they finish within
    a second (to 64 MiB). The first 2 s, or a quarter of the time if shorter, are left out as TCP warm-up.
  - *Upload:* 4 connections per network for 10 s, random bodies with a Content-Length, starting at 64 KiB. It is
    measured from the server's answers, which come only once it has the whole body, because Node's count of bytes
    handed to the system runs ahead of the network by the send buffer (seconds of data on a slow uplink). Each
    answered request's bytes are spread evenly over the time it took (`spreadTimeline`), and the result ends at the
    last moment every connection's bytes are known (the earliest of their last answers). Counting a whole request
    at its answer would put one that began in the warm-up wholly after it, and overstate a slow uplink. The live
    dial uses the handed-over count, which moves smoothly.
  - *Caps:* at most 150 MB down and 50 MB up per network; a transfer ends when any network reaches its cap, so every
    sample has every network in it.
- **Fairness and safety:** while a test runs, Mergelane's downloads are held as outside the schedule's hours
  (`DownloadManager.holdForSpeedTest`): running ones go back to the front of the queue, nothing starts, and those
  waiting keep their turn and their start time (ADR-0044); after the test the queue runs again. A quit during a test
  leaves them as any quit does. Every byte counts against the network's data limit (`Limits.countUsage`), those
  arriving after the deadline too; a network whose limit is reached isn't tested, and one that reaches it during the
  test stops there. Mergelane's own speed limits don't hold the test back: it measures the network. A network that disconnects,
  or moves nothing for 5 s, fails with that reason, and the others go on. With the helper installed, a network whose
  interface carried much more than the test (more than 15% more and 128 kB/s) is noted as busy.
- **Kept:** `speed-tests.json` in userData, `{ version: 1, runs }`, newest first, at most 200 runs and 90 days, read
  field by field. A cancelled test isn't kept. Runs keep the system's name for a network, never the Wi-Fi network's
  name. They are not in the diagnostics bundle.
- **Window (owner, answers B and D):** a view inside Networks (Test speed in its toolbar, and a button on each
  network's line), with a dial drawn by Gauge UI (MIT), eight files copied from commit `bdd0c85` into
  `components/gauge/` (docs/UPSTREAM.md). The arc follows each reading with a critically damped spring and snaps under
  Reduce Motion; its scale only grows during a test. The reading is HTML at its centre, and the dial is a
  `role="meter"` with its value in words. Results are a table: the total first, each network with Fastest, Slowest
  and Steadiest, and each figure's change since the last test of the same kind. History lists past tests, filters by
  network with its download trend, and clears after a confirmation.

### Consequences

- A third thing reaches out, only when asked; the README says so beside the other two.
- Results depend on Cloudflare's nearest server and its load as much as on the networks; a different server gives
  different numbers. The test can't see other apps' traffic without the helper.
- Tests: `shared/speedTest.test.ts` (Vitest, 100% of lines), `e2e/speedTest.spec.ts` (26, real transfers paced per
  network by `e2e/speedServer.ts`, a slow uplink among them), `e2e/speedTestUi.spec.ts` (5, the app end to end
  against the local server, with downloads held and released, and a quit mid-test),
  `e2e/daemonApi.spec.ts` (3 more for the helper reads), and the view's Vitest specs. Nothing in the suite contacts
  Cloudflare.

## ADR-0065: The Mac app runs on macOS 13 Ventura and later (amends ADR-0003 and ADR-0053)

**Status:** Owner, 2026-11-17. The owner asked for macOS 11 Big Sur as the minimum. Shown the audit below, they chose
macOS 13 Ventura ("go with macOS 13").

### Context

- The app required macOS 27 (`minimumSystemVersion: '27.0'`). Every Apple-silicon Mac, the first M1s included, can
  run macOS 27 (Apple Support, "macOS 27 Golden Gate is compatible with these computers"). A lower minimum therefore
  adds no Macs, only Macs that have not been updated.
- What the programs in the app actually need (`vtool -show-build`, the 0.5.0 build):
  - Electron 44.4.4 and its helpers: macOS 13.0.
  - `mergelane-daemon` and `mergelane-nmhost`, built by Go 1.27: macOS 13.0.
  - Native modules: koffi 11.0; utp-native, bufferutil, utf-8-validate and fs-native-extensions 13.0. All of these
    except koffi are optional and fall back when they can't load.
  - yt-dlp 11.0, Deno 2.9.8 12.0.
  - Our FFmpeg 27.0, only because `build-ffmpeg.sh` set `MACOSX_DEPLOYMENT_TARGET=27.0`.
- What Electron and Go support, from their own documentation:
  - Electron 38 dropped macOS 11 and Electron 44 dropped macOS 12 (electronjs.org, Breaking Changes). Electron 37, the
    last for macOS 11, reached end of life on 2026-01-15 (releases.electronjs.org/schedule).
  - Go 1.24 was the last for macOS 11, Go 1.26 the last for macOS 12, and Go 1.27 requires macOS 13 (go.dev release
    notes). Go 1.24 has had no fixes since 2026-02-10 (go.dev/doc/devel/release).
  - So macOS 11 would mean an Electron and a Go that no longer get security fixes. That includes the root helper
    that carries the Mac's traffic, and the same Go code is the Windows helper. macOS 12 would need Electron 43 and
    Go 1.26, whose support ends in early 2027.
- Apple's last security update for macOS 11 was 11.7.10, in September 2023 (Apple security releases).
- The daemon's system calls, route messages, `IP_BOUND_IF`, `LOCAL_PEERCRED` and `scutil --nc list` format are all
  present in macOS 11.0.1's open-source XNU, network_cmds and configd, so nothing in the helper's own code needs a newer
  macOS. Open at login uses `SMAppService` (macOS 13), and the app's wording ("System Settings › Privacy & Security")
  is macOS 13's, so neither needs a fallback.

### Decision

- `minimumSystemVersion: '13.0'` (`app/electron-builder.yml`), arm64 only as before.
- FFmpeg is built with `MACOSX_DEPLOYMENT_TARGET=13.0`.
- No program in the app may need a newer macOS than the minimum:
  - `scripts/media-tools/fetch.mjs` (`MACOS_MINIMUM`) refuses a fetched or built program whose arm64 code needs a
    newer macOS (`vtool -show-build`).
  - `scripts/ci/package-test.sh` (`MACOS_MINIMUM`) checks the same for every Mach-O file in the packaged app, and that
    `LSMinimumSystemVersion` is the minimum. Files with no macOS arm64 code (Intel-only and iOS prebuilds that npm
    packages ship) are counted and passed, because an Apple-silicon Mac never loads them.
  - A test (`fetch.test.mjs`) keeps those two, `electron-builder.yml` and `build-ffmpeg.sh` at the same version.
- `scripts/ci/local-root.sh` runs on macOS 13 or later.
- Builds are still made and tested on macOS 27 (the owner's Mac, ADR-0032). The README's requirements, the release
  notes and the READMEs say macOS 13 Ventura or later.

### Consequences

- The minimum follows Electron and Go. When a future Electron or Go drops macOS 13, updating it raises the minimum
  again. The checks above fail at fetch or packaging time instead of shipping an app that won't start.
- Not yet run on macOS 13 itself. GitHub has no hosted runner older than macOS 15 any more, and CI is paused
  (ADR-0020). Apple doesn't say whether a Mac VM can run older macOS versions. Behaviour first seen on macOS 27 needs
  checking on macOS 13 by hand:
  - `launchctl print` parsing;
  - `networksetup -listallhardwareports` output;
  - how macOS keeps default routes for secondary links (`tun_darwin.go`);
  - the quarantined helper being killed before approval (ADR-0019);
  - Open Anyway's place in System Settings;
  - the clipboard reading (ADR-0043);
  - the Liquid Glass theme, whose under-window material looks different before macOS 26.

## ADR-0066: While System merge is on, the menu bar shows the whole Mac's download speed (amends ADR-0037)

**Status:** Owner, 2026-11-17. The owner asked why the menu bar showed no speed. The speed only appeared while
Mergelane's own downloads ran, so on a Mac using System merge for everything else it stayed empty. Offered the
change, the owner said "yes, show system-wide speed when merge is on".

### Context

- ADR-0037: while bytes move, the menu bar item's title is the merged speed, which was
  `DownloadManager.totalSpeed()`: Mergelane's own downloads only.
- The helper's `stats` already reports, for each network it knows, two receive rates (`shared/daemon-api.ts`
  `LinkStats`):
  - `rxBps`: what system merge carried on that network;
  - `linkRxBps`: everything on the network adapter, from the OS's own counters (`daemon/internal/nics`, on macOS and
    on Windows).
- Mergelane's own downloads pin their sockets to a network (`IP_BOUND_IF`, CLAUDE.md), so they don't pass through
  system merge and are not in `rxBps`. Adding `rxBps` to the downloads' speed would still count twice anything of
  Mergelane's that does go through system merge, such as yt-dlp or a torrent that isn't pinned.

### Decision

- While System merge is **on** (status `on`, not `starting`), the macOS menu bar shows the sum of `linkRxBps` over
  the helper's networks. Each byte is counted once, on the network adapter it came in on, whichever app asked for it.
  That includes Mergelane's own downloads, and also traffic inside the home network on those adapters, such as
  copying files from another computer over Wi-Fi.
- Otherwise it shows Mergelane's own downloads, as before. That covers: merging off or starting, no helper installed,
  and a helper that refuses, gives an answer the app can't read, or doesn't answer within 0.9 s.
- It shows receive (download) speed only, like before. Upload speed is not shown. (Amended by ADR-0067: the title
  now shows download and upload, and a click opens a menu.)
- Read once a second, the same rate as before: `status`, then `stats` only while merging is on. Without a helper
  nothing is asked. A tick still waiting for the helper makes the next one skip rather than queue
  (`main/menuBar.ts`). Code: `readSystemSpeed` in `main/daemon/snapshot.ts`, `systemMergeSpeed` in
  `main/daemon/daemon.ts`.
- A test run asks only a fake helper (`MERGELANE_E2E_DAEMON_SOCKET`), never the Mac's real one, so a developer's own
  System merge can't change a test's result.
- Settings › General › "Show the merged speed in the menu bar" gets a hint: "Mergelane’s download and upload speed.
  While System merge is on, this Mac’s, in every app." (as amended by ADR-0067)
- **Windows is unchanged.** Its notification-area tooltip and its flyout both show the window's merged speed
  (Mergelane's downloads). Changing only the tooltip would make the two disagree. Doing it on Windows too is a later
  choice, once the Windows helper has been tested on the laptop.

### Consequences

- With System merge on, the menu bar now nearly always shows a number, because a Mac rarely receives nothing at all.
  It goes blank only when nothing is received in a whole second.
- The menu bar's number and the window's "Merged" can differ while System merge is on: the window still shows
  Mergelane's downloads only.
- While the menu bar item is shown and a helper is installed, the helper gets one small request a second over its
  local socket, or two while merging is on. They are the same requests the Networks screen already makes.
- Tests: `e2e/daemonApi.spec.ts` ("what the menu bar reads from the helper": on, off, refusals, an unreadable or silent
  helper, no helper) and `e2e/onThisMac.spec.ts` (the app's menu bar title against the fake helper, switching on and
  off, in bytes and bits, and the fall-back to Mergelane's downloads). The real menu bar with a real helper on real
  networks is a check by hand.

## ADR-0067: The menu bar shows download and upload, and a click opens Mergelane's menu (amends ADR-0037 and ADR-0066)

**Status:** Owner, 2026-11-17. The owner asked to match the design's "In the menu bar" and "The menu bar menu" (the
redesign prototype, published as a claude.ai artifact, `MenuBarMock` and `MenuBarMenu`).

### Context

- ADR-0037 gave the menu bar item a title (the merged download speed) and a two-item context menu: Open Mergelane,
  Quit Mergelane. ADR-0066 made the title the whole Mac's download speed while System merge is on.
- The design shows "↓27.9 ↑2.8 MB/s": download and upload in one unit. A click opens a 360px menu:
  - "Merged across 3 of 3 networks", the merged download and upload, and a bar of each network's share;
  - every network with its download and upload speed, its share, and what it brought in today, or "Out" with
    "Not connected", or "Off";
  - "28 GB downloaded today";
  - the commands: Open Mergelane ⌘O, Pause all downloads, New download… ⌘N, then Settings… ⌘, and Quit
    Mergelane ⌘Q. The design says it is a real menu that works with the arrow keys and Return.
- On the Mac the main window can be closed while Mergelane runs in the menu bar, and closing it ends its page. So
  the menu can't take its numbers from the window, as Windows' flyout does (ADR-0061).
- Electron 44.4.4 (its `electron.d.ts`): the Tray's `click` event gives the icon's bounds; `setTitle` takes
  `fontType: 'monospacedDigit'`; frameless windows have rounded corners by default (`roundedCorners`).
  `setVisibleOnAllWorkspaces` briefly hides the window and the Dock on every call for an app with a Dock icon, so
  it is not used.

### Decision

- **Title:** `formatSpeedPair` (`shared/speedText.ts`): "↓27.9 ↑2.8 MB/s", both in the unit the faster one needs,
  in the window's units (bytes or bits). It is empty when nothing moves either way. The source follows ADR-0066:
  - System merge on: the sum of each network's `linkRxBps` and `linkTxBps`;
  - otherwise: Mergelane's downloads (`DownloadManager.totalSpeed`) and its torrents' uploads
    (`totalUploadSpeed`).
- **The menu** is a frameless, always-on-top window without a taskbar or Mission Control entry
  (`main/menuBarPanel.ts`). It draws the app's page at `#menubar` (`renderer/components/MenuBarPanel.tsx`).
  - It opens on a click or right-click on the icon, just under the menu bar, with its right edge at the icon's,
    and stays on screen (`menuBarPanelBounds`). There is no context menu any more: the menu has the commands.
  - Another click on the icon, a click anywhere else, Esc or a command closes it. It is kept hidden between uses,
    so it opens at once. It is made on the first click.
  - It keeps its own list of downloads and networks. The main process now sends download, history and network
    updates to it as well as to the window (`main/otherPages.ts`), including while the window is closed. While it
    is open it asks the main process once a second for the helper's traffic and for the saved units, theme and
    network names (`menuBarPanel` IPC), so it matches the window.
  - Each network's speeds follow the same rule as the title. "Today" is what Mergelane's downloads brought in
    today, the Dashboard's Today (`todayTotals`): the helper keeps no daily totals.
  - The share is each network's part of the merged download. "Merged across X of Y": X is the networks receiving
    now, and not off or out; Y is all the networks listed.
  - "Off" is a network set to Don't use (ADR-0045). "Out" is a network a download still lists but the Mac no
    longer has.
  - The commands are buttons with `role="menuitem"`. The pointer or the arrow keys move one highlight, and the
    arrow keys skip a disabled command. Return or Space chooses. ⌘O, ⌘N, ⌘, and ⌘Q work while the menu is open
    (`aria-keyshortcuts`). Pause all downloads is greyed out while nothing is downloading or waiting, as macOS
    greys out menu items that don't apply. The menu reopens with nothing highlighted.
  - New download… and Settings… open the window there (the existing `showPlace`, now with `newDownload`, heard on
    the Mac too).
- Speeds use the app's own formatting, the same as in the window, rather than the prototype's approximations. The
  highlighted command uses the theme's accent and its text colour.
- **Windows is unchanged:** the notification-area icon, tooltip and flyout stay as ADR-0061 has them.

### Consequences

- The menu bar's numbers and the window's "Merged" agree while System merge is off. While it is on, the menu bar and
  its menu show the whole Mac, and the window shows Mergelane's downloads.
- A network the helper counts but the window doesn't list adds to the title but has no row in the menu.
- The hidden menu window costs a page in memory, and its list follows every download update.
- Tests:
  - unit: `menuBarPanel.test.ts` (13), `speedText.test.ts` (`formatSpeedPair`), `MenuBarPanel.test.tsx` (11),
    `useTrayStatus.test.tsx` (New download on the Mac);
  - end to end, against the real window and page: `e2e/onThisMac.spec.ts` (the title, the menu's numbers with the
    fake helper on, Pause all, ⌘N, the arrow keys and Return, opening and closing) and `e2e/daemonApi.spec.ts`
    (`readSystemTraffic`).
- To check by hand: the menu's place under a real icon, its corners and shadow, opening over a full-screen app or
  another Space, and the icon's highlight while the menu is open.

## ADR-0068: The menu bar's menu opens over full-screen apps

**Status:** Owner, 2026-11-17. The owner reported that a click on Mergelane's menu bar icon showed no menu while
another app (VS Code, Chrome) was in full screen, and that it worked otherwise.

### Context

- The owner was running 0.5.1, whose icon has Electron's native context menu (ADR-0037), not the menu of
  ADR-0067. Why that native menu doesn't show over a full-screen app was not confirmed from Electron's tray source
  (`tray_icon_cocoa.mm`): fetching it was blocked while the Mac was busy. It is replaced by ADR-0067's menu.
- ADR-0067's menu, as first written, would fail there too. Electron 44.4.4, from its docs and from
  `shell/browser/native_window_mac.mm` at tag v44.4.4:
  - A full-screen app has its own Space. An ordinary window belongs to one Space, so it can't appear there. Electron
    itself notes that Apple changed this in macOS 10.14 "to disallow NSWindows from floating on top of fullscreen
    apps".
  - `show()` and `focus()` call `[NSApplication activateIgnoringOtherApps:]` unless the window is a panel. Activating
    Mergelane lets macOS switch to the Space with Mergelane's window, out of the full-screen app.
  - BaseWindowOptions `type: 'panel'` "enables the window to float on top of full-screened apps by adding the
    `NSWindowStyleMaskNonactivatingPanel` style mask … Also, the window will appear on all spaces (desktops)."
  - `setVisibleOnAllWorkspaces(visible, { visibleOnFullScreen, skipTransformProcessType })` sets
    `NSWindowCollectionBehaviorCanJoinAllSpaces` and `NSWindowCollectionBehaviorFullScreenAuxiliary`. Without
    `skipTransformProcessType` it hides the Dock icon (`DockHide`) on every call.
  - `setAlwaysOnTop(true, 'pop-up-menu')` sets `NSPopUpMenuWindowLevel`; the docs say that level and higher are
    "shown above the Dock on macOS".
- Over a full-screen app the menu bar slides in over the app, and the display's work area starts at the top of the
  screen. The menu was placed a fixed 4 px under the work area's top, so there it would have covered the menu bar
  and the icon.
- A first reproduction here (two Electron stand-ins: one full screen, one showing the menu window) showed an
  ordinary, activating window leaving the full-screen app's Space. The runs were stopped, unfinished, while the
  owner was working in full screen; the fixed window was not measured that way.

### Decision

- The menu's window (`main/menuBarPanel.ts`) is `type: 'panel'`, with `setAlwaysOnTop(true, 'pop-up-menu')` and
  `setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true })`, so the Dock icon
  stays.
- It is shown with `show()` alone. For a panel, Electron makes it the key window without activating Mergelane, so
  the arrow keys and Esc work and the Mac stays in the full-screen app's Space.
- It is placed under the icon (`menuBarPanelBounds`: the larger of the work area's top and the icon's bottom, plus
  the gap), on the display that has the icon.

### Consequences

- Tests: `menuBarPanel.test.ts` (full screen, and a display above another); `e2e/onThisMac.spec.ts` checks that the
  real menu window is on every Space and on top.
- To check by hand, on the owner's Mac: the menu over VS Code and Chrome in full screen, in windowed mode, on the
  second display, and that a click elsewhere or Esc closes it.

## ADR-0069: The speed beside the menu bar icon is automatic, and Networks' options say plainly what they do

**Status:** Owner, 2026-11-17. The owner asked for a way to turn the speed beside the icon on and off, so it takes
less room in the menu bar: off by default, turning on by itself when there is more than one network. They also
asked for the System merge and routing options to be reworded so users aren't confused.

### Decision

- **The speed beside the icon** has three choices: Automatic (the default), Always and Never. The setting is
  `menuBarSpeedText`, saved as 'on' or 'off', and absent means Automatic (`shared/menuBarPanel.ts`
  `speedBesideIcon`).
  - Automatic shows it only while two or more networks are connected, counting the networks Mergelane lists and
    leaving out any set to Don't use (ADR-0045). With one network there's nothing to combine, so just the icon
    shows.
  - The icon and its menu stay whatever the choice. Settings › General's switch is now "Show Mergelane in the menu
    bar" (still `menuBarSpeed`, the name older than the menu), with "Speed beside the icon" under it: Automatic,
    Always, Never, greyed out while the icon is off.
  - The menu has a switch for it, "Speed beside the icon", above Settings…: a `menuitemcheckbox` drawn as a small
    switch, as macOS's own menu bar menus show one. It shows whether the speed shows now. Choosing it saves the
    opposite as Always or Never, and the window's Settings hears the new choice. Automatic is chosen again in
    Settings.
  - When the choice changes, the menu bar says its title again even when the title is now empty. Before this, an
    empty title after a change was taken for no change, and the old speed stayed.
- **Wording** (Networks, and the Dashboard's Other apps):
  - "Other apps": "Mergelane’s own downloads always use all your networks. System merge spreads your other apps’
    connections, like your browser’s, across them too."
  - System merge: "On. Your other apps’ connections are spread across all your networks." / "Off. Your other apps
    use only the network macOS picks." (Windows on a PC.)
  - "Turn back on after a crash" becomes "Turn back on if the helper crashes": "If Mergelane’s helper stops
    unexpectedly while system merge is on, it turns system merge back on by itself when it starts again." (ADR-0024:
    only after a crash.)
  - "Keep each site on one network" becomes "Keep each website on one network": "Recommended. Sign-ins, bank sites and
    video calls can break when a website sees you switch networks. Each website then gets one network’s speed;
    Mergelane’s own downloads still use them all." (ADR-0048.)
  - The traffic list is headed "Your other apps right now", names each network as the window does (Wi-Fi, iPhone USB)
    rather than by its device name (en0), and says "65 connections" rather than "· 65".
  - The dropout history names networks the same way, and says "lost internet" rather than "dropped".
  - The helper's line: "System merge needs Mergelane’s helper. Mergelane’s own downloads work without it."
  - Routing's fallback becomes "If the chosen network disconnects, use the others": "Only matters when downloads or
    uploads are set to one network. On: they carry on over your other networks until it’s back. Off: they pause
    until it’s back."

### Consequences

- With one network, the menu bar now shows just the icon by default. A user who wants the speed anyway chooses
  Always, in the menu or in Settings.
- Tests: `menuBarPanel.test.ts` (`speedBesideIcon`), `OnThisMacSettings.test.tsx` (the three choices, and greyed out
  while the icon is off), `MenuBarPanel.test.tsx` (the switch row), `useTrayStatus.test.tsx` (the menu's choice
  reaches Settings), `SystemMergeSection.test.tsx`, `RoutingPanel.test.tsx`; end to end, `onThisMac.spec.ts`
  (Automatic with one network, then two, the menu's switch, Settings showing Never, and Automatic again),
  `systemMerge.spec.ts` and `dashboard.spec.ts` for the wording.

## ADR-0070: The Dashboard shows the total speed of all apps; the Downloads view, the download speed

**Status:** Owner, 2026-11-17. The owner updated the design (the published prototype, "Mergelane Redesign"): "In the
dashboard, display the combined overall speed of all system activity, even when no downloads are in progress. In
the Downloads route, show only the active download speed. Keep these metrics separate so users can clearly
distinguish overall system speed from download speed." They also asked for the design's look: the speed on a glass
card over the lanes.

### Context

- The design's Dashboard Confluence is labelled "Total speed, all apps". Each network's lane is "every byte crossing
  each network, in and out, from every app on the Mac, Mergelane's downloads and uploads included. It keeps moving
  when nothing is downloading." Its caption is "Includes … of downloads", or "No downloads running. This is other
  apps." The Downloads view's Confluence is labelled "Download speed".
- The design's Confluence floats the speed on a glass lens over the merged road (GlassLens: an SVG displacement map
  in a backdrop filter, with a specular rim and a sheen), says "N× your fastest network", puts a swatch beside each
  network's name and its share beside its speed, and picks a network's lane out when it is pointed at or focused.
  The app's Confluence (M3.1) was built before those.
- Only the helper read each adapter's counters, and only while System merge is on (ADR-0066). The Dashboard needs
  them always, without a helper.
- The macOS SDK (`<sys/sysctl.h>`, `<sys/socket.h>`, `<net/route.h>`, `<net/if.h>`, `<net/if_var.h>`) gives
  `sysctl {CTL_NET 4, PF_ROUTE 17, 0, 0, NET_RT_IFLIST2 6, 0}`: one `RTM_IFINFO2` (0x12) message per adapter, an
  `if_msghdr2` with `ifm_index` at byte 12 and `if_data64` at 32, whose 64-bit `ifi_ibytes` and `ifi_obytes` sit at 64
  and 72 within it. This is what `daemon/internal/nics/counters_darwin.go` reads. It needs no privileges. On the
  owner's Mac the parsed counters for `en0` matched `netstat -ibn` to within a few hundred bytes between the two
  reads. koffi 2.16.3 declares `size_t` (`index.d.ts`).

### Decision

- **Counters** (`shared/interfaceCounters.ts`, `main/network/trafficCounters.ts`): the main process reads every
  adapter's counters through libc (koffi `sysctl`, then `if_nametoindex` per network). When asked (IPC
  `networkTraffic`), it returns each listed network's received and sent bytes a second since the last reading.
  - Readings closer than 0.9 s share one.
  - Readings more than 5 s apart start again, rather than average over the gap.
  - Counters that go back (an adapter reconnected) give no speed for that reading.
  - The Mac only for now: Windows answers null, and its Dashboard keeps the merged download speed. The Windows
    equivalent (GetIfEntry2, as `counters_windows.go`) is a later change, to be tested on the laptop.
- **Dashboard** (`DashboardScreen`): "Total speed, all apps". Each network's lane is its received plus sent speed,
  from every app; the speed is their sum. It is never idle once the first reading is in. The caption is "Includes
  X of downloads" (Mergelane's merged download speed) or "No downloads running. This is other apps.", with the
  speed limit's line under it when one applies. "1 downloading, about … left" is now the Downloads view's alone.
- **Downloads** (`DownloadsScreen`, its empty state too): "Download speed", Mergelane's downloads alone, as before.
- **Confluence**:
  - the speed sits on the glass lens (`components/GlassLens.tsx`; main.css `.mergelane-lens`), floating over the
    road at its right, 220px wide (188px compact). The road's merge point moves left to leave the lens room. The
    drawing is at least 152px tall (124px compact), so the lens doesn't spill out of it. A narrow layout has no
    lens: the speed sits above the lanes, as before;
  - "N× your fastest network" is shown when two or more lanes carry bytes and the merged speed is at least 1.05×
    the fastest single lane;
  - each lane has a swatch beside its name and its share of the total beside its speed. Pointing at a network or
    its lane, or focusing it (each is focusable, and named with its speed and share), dims the others;
  - the glass is a plain card with solid glass (`data-solid`), Reduce Transparency and Increase Contrast. Dark mode
    follows the system's colour scheme, which is how the app sets it.

### Consequences

- The Dashboard's number is no longer what Mergelane downloads, and says so. It moves whenever anything on the Mac
  uses a network, Mergelane or not. The Downloads view and the menu bar are unchanged.
- Loopback, local copies and anything else on a listed adapter count: it is the adapter's own counter.
- Tests:
  - Vitest: `interfaceCounters.test.ts`, `GlassLens.test.tsx`, `useNetworkTraffic.test.tsx`, and
    `Confluence.test.tsx` (lens, gain, share, picking a lane out);
  - Playwright: `networkTraffic.spec.ts` (the sampler with stand-in counters, and this Mac's loopback) and
    `dashboard.spec.ts` (with this Mac's loopback as the only network: no downloads, then a download over it with
    "Includes … of downloads" and the lane at 100% of the total, and the Downloads view's "Download speed" with
    "1 downloading").

## ADR-0071: Three speed units, counted in 1,000s; a frosted card; the last minute of all apps

**Status:** Owner, 2026-11-17. On Liquid Glass the Dashboard's card flickered, its text was hard to read, and it
was "too glassy: make it a little glassy or frosted". The owner asked what the "Last minute" beside it was. And:
"Ensure the application consistently supports all three speed units: Mbps, MB/s, and KB/s. Apply the selected unit
consistently across the entire application… Ensure unit conversions and formatting are accurate and consistent."

### Context

- **Units.** The app had two units:
  - MB/s counted in 1024s (formatBytes), switching to KB/s and B/s at the bottom;
  - Mbps counted in 1000s, switching to Kbps, bps and Gbps by itself (the owner saw "106 Kbps").
  - So Settings' "8 Mbps is 1 MB/s" was about 5% off.
  - The design (`UNIT_OPTIONS`, `fmtSpeed`) has three: KB/s always in KB/s; MB/s, dropping to KB/s below 1 MB/s;
    Mbps always in Mbps. All count in 1,000s, "as macOS counts".
- **The card.** ADR-0070's lens bent the lanes with an SVG displacement filter in a backdrop filter, and glowed its
  text. Both were redrawn for every frame of the lane markings moving under it. Over Liquid Glass's clear window the
  text showed doubled and ghosted.
- **Last minute.** Beside the card, the chart was Mergelane's downloads over the last minute, so it was empty
  without a download while the card showed all apps.

### Decision

- **Units** (`shared/speedText.ts` `formatSpeed`, `formatSpeedPair`, `SPEED_UNITS`, `SPEED_UNIT_LABELS`): `SpeedUnit`
  is `'kb' | 'bytes' | 'bits'`. Every speed counts in 1,000s.
  - KB/s: whole KB/s, with a thousands separator ("27,900 KB/s").
  - MB/s: one decimal, whole from 100 MB/s; whole KB/s below 1 MB/s, and from 999.5 KB/s up it is "1.0 MB/s".
    (Amended by ADR-0072: MB/s is always MB/s.)
  - Mbps: one decimal, whole from 100 Mbps, never another unit.
  - Settings › General offers KB/s, MB/s and Mbps, in the design's order, each with a hint that gives the
    conversion. Every place uses the one choice: the window, the Dashboard and Downloads, the speed test, limits and
    the chart axes, the menu bar item and its menu, and Windows' tooltip and flyout.
  - The axis labels share the separators, and never step below a hundredth of the unit.
  - Speed limits are typed in the chosen unit, KB/s included, counted in 1,000s. Slow mode's default is 2,000,000
    bytes a second, so it still reads 2 MB/s.
  - Sizes (formatBytes: files, today's totals, data limits) still count in 1024s; this is about speeds. A video's
    quality (`streamQuality`, "2.5 Mbps") is a bitrate, not a transfer speed, and keeps its own unit.
- **The card** (`GlassLens.tsx`, main.css `.mergelane-lens`) is frosted:
  - a 16px blur and a mostly solid fill (white 74% in light mode, a dark grey at 80% in dark mode), the same on
    every theme, so the figure reads over Liquid Glass's clear window;
  - a faint rim, no refraction, no glow on the text;
  - the lane markings stop where the card begins (`markEnd`), so nothing moves behind it;
  - solid glass, Reduce Transparency and Increase Contrast get a plain card.
- **Last minute, all apps:** while the counters are read, `useNetworkTraffic` keeps a minute of each network's
  speed, received and sent together, and the chart beside the card draws that. Its heading says so. Where the
  counters can't be read (Windows), it is the downloads' last minute, as before.

### Consequences

- MB/s figures are about 5% higher than before for the same speed, since they now count in 1,000s. Limits saved
  before are the same bytes a second, so a 20 MiB/s limit now reads 21 MB/s.
- Measured on the owner's Mac with the window shown, Liquid Glass and dark mode, using `top` (percent of one core):
  the Dashboard took 1.9% with nothing downloading and 2.3% with a 3 MB/s download under the card. The Downloads
  screen took 4.7–6.0%. Electron's per-process readings in the same setup fell from 11.6% to 7.9% against the
  refracting lens; those count against all cores, not one, so only the drop compares. The owner's 61% was not
  reproduced.
- Tests:
  - `speedText.test.ts` (each unit, the edges, the pair);
  - `format.spec.ts` (axes in each unit);
  - `chrome.test.tsx` (the three-way switch) and `SettingsScreen.test.tsx` (the hints);
  - `GlassLens.test.tsx` and `Confluence.test.tsx` (the markings stop at the card);
  - `useNetworkTraffic.test.tsx` (the minute kept);
  - `dashboard.spec.ts` (the chart draws real loopback traffic).
  - Tests that gave speeds in MiB now give them in 1,000s.

## ADR-0072: The chosen speed unit is the only one shown (amends ADR-0071)

**Status:** Owner, 2026-11-17: "i have selected MB/s still seeing kbs fix this". ADR-0071 followed the design, where
MB/s drops to KB/s below 1 MB/s. The owner wants the unit chosen to be the unit seen, everywhere.

### Decision

- `formatSpeed` shows a speed only in the chosen unit: KB/s, MB/s or Mbps, still counted in 1,000s.
  - KB/s: whole, with a thousands separator.
  - MB/s and Mbps share one rule, so a slow speed still reads in the chosen unit instead of switching unit or
    showing zero:
    - whole from 100;
    - one decimal from 1 ("27.9 MB/s");
    - two decimals below 1 ("0.05 MB/s");
    - three below a hundredth ("0.002 MB/s");
    - "0" for nothing.
  - The menu bar's pair says the chosen unit once: "↓0.05 ↑0.002 MB/s".
- Settings' MB/s hint: "Megabytes per second, always. 1 MB/s is 1,000 KB/s, or 8 Mbps."
- Chart axes follow the same unit, down to a hundredth of it ("0.02 MB/s").

### Verification

- `e2e/speedUnits.spec.ts`, new: with a 0.3 MB/s download running, it chooses each unit in Settings, then reads the
  Dashboard, the downloads list, the download's details, Networks, the menu bar item and its menu. It fails if any
  other unit appears. Brought back, the old drop to KB/s below 1 MB/s made it fail; with this rule it passes.
- `speedText.test.ts` (every unit only ever in itself, at slow and fast speeds, and the pair) and `format.spec.ts`
  (axes in each unit).

## ADR-0073: The daemon follows gVisor's `go` branch and pins a patched Go toolchain

**Status:** Proposed (2026-11-23), in the Go module update the owner approved with the dependency plan.

### Context

- gVisor is built with Bazel. For Go users it keeps a synthetic `go` branch that standard `go` tooling can build
  (gVisor README, "Using `go get`": `go get gvisor.dev/gvisor/pkg/tcpip/...@go`). The daemon already used a
  commit of that branch, the same one tun2socks v2.7.0 requires.
- The `go` branch head of 2026-11-23 declares `go 1.27.3`, so `go get` raised the daemon's `go` line from 1.27.
- With x/net v0.63.0, x/sys v0.50.0 and that gVisor, govulncheck still reported one advisory the daemon's code
  reaches: GO-2026-6859, an HTTP/1 server crash in `net/http`, fixed in Go 1.27.4. The daemon's only HTTP server
  is the `-pprof` profiler: off by default and loopback only.

### Decision

- gVisor is updated to the `go` branch head, as its README says. A commit closer to the weekly release tag was
  tried first; the Go proxy timed out fetching it, so it could not be pinned.
- `daemon/go.mod` gets `toolchain go1.27.4` (`go get toolchain@go1.27.4`). With the default `GOTOOLCHAIN=auto`,
  the `go` command downloads that release and checks it against the Go checksum database before it builds, so the
  shipped daemon has the fixed standard library even on a Mac with Go 1.27.3 installed. CI's `setup-go` reads the
  same file (`go-version-file: daemon/go.mod`).
- The `go` line stays at what the dependencies require (1.27.3); the `toolchain` line moves with Go's security
  releases.

### Verification

- `go build`, `go vet` and staticcheck v0.8.2 pass for macOS arm64 and Windows x64 and arm64.
- `go test -race ./...`: 14 packages pass.
- govulncheck v1.10.0: "No vulnerabilities found" for macOS and Windows, down from 1 reached (Go standard library)
  and 7 present but not reached (x/net) on `main` built with Go 1.27.3.
- The built `mergelane-daemon` reports go1.27.4 and `minos 13.0`.

## ADR-0074: app.asar lists what goes in, and the build checks it

**Status:** Proposed (2026-11-23), the packaging fix the architecture audit found and the owner asked for.

### Context

- `electron-builder.yml`'s `files` only listed what to leave out, so everything else in `app/` went into `app.asar`.
  0.6.0's archive held 217 MB of files, 135 MB of which the app never reads:
  - the browser extension's uBO Lite build cache, `extension/.cache` (66 MB), and its Chrome and Firefox builds,
    `extension/dist` (66 MB). The packaged app copies the extension from `Contents/Resources/browser-extension`
    (`browsers.ts`, `bundledExtension`), which `extraResources` fills; the copy in the archive was unused;
  - `e2e/`, Playwright's `test-results/`, `scripts/`, `patches/`, the tsbuildinfo files and test and build configs;
  - `app/LICENSE`, Plexo's MIT notice, which also ships in `Contents/Resources/LICENSE` and, in full, in
    `THIRD-PARTY-NOTICES.md`.
- electron-builder 26.18 ("Application Contents"): when `files` has an include pattern, `**/*` is no longer
  assumed; `package.json` and the production `node_modules` are always included, and in `node_modules` only
  exclusions count.

### Decision

- `files` names what goes in: `out/**` (what electron-vite builds) and `resources/**` (the icons the main process
  imports), less `resources/bin` and `resources/bin-win`. The koffi and WebRTC exclusions stay.
- `scripts/check-package.mjs`, the `afterPack` hook (it replaces `check-torrent-package.mjs` and keeps its WebRTC
  check), fails the build when the archive holds anything at its top other than `package.json`, `node_modules`,
  `out` and `resources`, or holds the media tools or the WebRTC packages. A folder added to `app/` later stays out
  of the app, and if a rule ever lets one in, the build says which.
- `electron-builder.win.yml` extends these rules, so the same holds for the Windows builds.

### Verification

- `scripts/check-package.test.mjs` (node:test): 8 tests, 100% of `check-package.mjs`'s lines, branches and
  functions. Run against 0.6.0's archive, the check rejects it, naming those files.
- A Mac build with the new rules: `app.asar` 30.9 MB, down from 214.8 MB in 0.6.0 (135 MB from this change; the
  rest from moving the window's libraries to devDependencies). The app bundle is 571 MB, down from 782 MB.
- `scripts/ci/package-test.sh --local` on that DMG passes: signatures, metadata, bundled programs, and the app
  reaches ready.

## ADR-0075: Windows is tested on GitHub's Windows machines while there is no Windows PC

**Status:** Owner, 2026-11-23: "i dont have a windows machine at the moment can you do your own testing", then chose
GitHub's Windows machines over a local virtual machine or waiting, and said "merge #104" to add the workflow.
Amends ADR-0020 (CI paused) for this one workflow, which runs only when started by hand.

### Context

- The Windows test kit (ADR-0054) had never run: the owner's laptop run was still pending.
- GitHub's standard runners are free and unlimited for public repositories (docs: "Billing for GitHub Actions"),
  for Windows on x64 (`windows-latest`, Windows Server 2025) and on arm64 (`windows-11-arm`, Windows 11).
- They run everything as administrator with User Account Control off (docs: "Administrative privileges"). The kit
  refuses administrator rights, and the System merge test waits for a typed YES.
- GitHub starts a `workflow_dispatch` workflow only if its file is on the default branch (docs: "Manually running a
  workflow"); a run then uses the branch named with `--ref`.

### Decision

- `.github/workflows/windows-test.yml` (on `main` through #104): a macOS job builds one kit per chip as `release.yml`
  builds the release; a Windows job per chip runs the daemon's Go tests from the source, the kit, its report reader
  and the System merge test; the kits are deleted when the run ends, the reports kept for 14 days.
- Only where `GITHUB_ACTIONS` is `true` and `RUNNER_ENVIRONMENT` is `github-hosted`: the kit runs with administrator
  rights and says so in its report (`elevated`, `onRunner`), and the System merge test starts without the YES. On a
  PC both behave as before; `kit.test.mjs` checks the conditions.
- Tests that show a normal user refused skip when elevated (`elevated()` asks `platform.IsAdmin`; `os.Geteuid` is -1
  on Windows). The laptop, as a normal user, still has to show those.

### What the first runs found (all fixed)

- **The kit:** it stopped on a process path read twice while the process quit; its report crashed with
  `OutOfMemoryException`, because Windows PowerShell 5.1's `Get-Content` adds provider properties to each line and
  its `ConvertTo-Json` writes them out (Microsoft's `ConvertTo-Json` page: PowerShell 7.2 stopped that); its Go
  programs couldn't find `shared/fixtures`. `Read-Lines` uses `File.ReadAllLines`, results keep only their table,
  and the kit ships the fixtures at `go/shared/fixtures`.
- **Go tests that assumed macOS** in files with no build tag: `/usr/bin/true` and `/bin/sh`, sockets in `/tmp`,
  Unix permissions and error words, root checks. They moved to `!windows` files, use Windows' own words, or skip
  when elevated; the nmhost command test talks to a real named pipe on Windows. `runCommand` moved, unchanged, to
  `platform_unix.go`, its only user. New: `TestPrepareSecuresTheDirectory` checks the Windows state folder's owner,
  protected DACL and entries against `StateDirSDDL`.
- **One race in the code:** the SOCKS5 server refused an unsupported command before reading the rest of the request
  and closed with it unread, so Windows reset the connection and could discard the refusal (failed once on x64).
  `refuseEarly` closes the sending side first and drops what was sent. The shipped helper doesn't serve SOCKS5, so
  users never met it.

### Verification

- Run 45251499528 (`windows-ci`), both chips: the daemon's Go tests pass natively (the kit's 13 packages) and as the
  kit's 13 programs; Mergelane installs, opens (window, browser bridge, both helpers say the version, Open with for
  .torrent and .nzb) and uninstalls cleanly; the Downloads folder is unchanged; the report says `elevated` and
  `onRunner`; the System merge test passes every step (service, Wintun adapter, capture routes, internet while
  merging, the helper killed and restarted by Windows with its routes removed, merging left off after the crash,
  nothing left after removal).
- macOS: `go test -race ./...` passes (14 packages, 83.8%); vet and staticcheck pass for macOS and Windows x64 and
  arm64; the kit scripts' tests pass (96).

## ADR-0076: The extension's two settings pages read as one

**Status:** Owner, 2026-11-24: asked for a better settings screen for the browser extension, showing both Mergelane's
options page and uBO Lite's settings page, then chose "Both pages" over Mergelane's page only.

### Context

- The extension has two settings pages: Mergelane's own (`options.html`: capture, sites, the connection) and uBO
  Lite's (`dashboard.html`: filtering mode, filter lists, custom filters), which ADR-0063 merges in at build time.
- They looked like two products: uBO Lite's page has its own fonts, colours, square buttons and tabs, and the only
  way between them was a button that opened uBO Lite's page in a new tab, with no way back.
- Mergelane's page showed whether it reached Mergelane only at the bottom, put the size field for small files before
  the switch it depends on, and had two footer links to the same address.

### Decision

- **One header on both pages,** drawn as the app's Settings screen draws its own (`ui.css` `.page-top`): the name,
  then Downloads and Ad blocking as the app's segmented control. They are links between the two pages, in the same
  tab. uBO Lite's own tabs (Settings, Filter lists, Custom filters, About) sit under it as a second row.
- **Mergelane's page** shows the connection beside the name, with Open Mergelane when it is closed. The small-file
  size sits under its switch. Capture's explanation changes with the switch. A notice appears when Mergelane's own
  Settings › Browser extensions has stopped sending downloads. The sites field has a visible label and says what
  is wrong inline. The ad-blocking row is a link to uBO Lite's page.
- **uBO Lite's page in Mergelane's look** through `extension/src/ubol-theme.css`, linked after uBO Lite's own
  stylesheets. It maps uBO Lite's colour and size custom properties to the app's tokens, and draws its tabs, mode
  cards, checkboxes, buttons and fields as the app's components. uBO Lite's markup, wording and behaviour are
  unchanged apart from three new patches in `scripts/adblock/ubol.mjs`: the stylesheet link, the shared header,
  and `dashboard.js` leaving the header's two links in the same tab (it opens every other link in a new one).
- As every patch, each must find its text exactly once, so an update of the pinned build that moves one stops the
  build. The stylesheet can't fail the build that way: a uBO Lite update that renames a class would only lose that
  part of the look, so each update of the pin is looked at on both pages, light and dark.

### Verification

- `options.test.ts`: 19 tests on the page's real markup, 100% of `options.ts` (now in Vitest's covered list).
- `ubol.test.mjs`: the three patches apply to a stand-in build and to the pinned builds in the cache (28 tests,
  `ubol.mjs` 100% of lines).
- `extensionAdblock.spec.ts`: the settings test now follows the link to uBO Lite's page in the same tab, checks the
  shared header and Mergelane's font there, and goes back through Downloads; all 10 tests pass, with no errors on
  the extension's pages. `extension.spec.ts` (the popup, which shares `ui.css`) passes, 4 tests.

## ADR-0077: Progress is saved every 2 seconds, flushed to the drive, and a crash resumes what was running

**Status:** Owner, 2026-11-26: approved Phase 1 of `docs/plans/2026-11-new-features-plan.md` (feature 5, crash-safe
resume), then took the plan's recommendations, including D5 (recover at the next launch, no relaunching) and D6
(downloads running at a quit carry on too).

### Context

- A running download saved its chunk map every 15 s. A crash, a force quit or a power cut could lose up to 15 s of
  data, which was then fetched again.
- The chunk data was flushed before the map was written, and the map was written through a temporary file and a
  rename, so the map never claimed bytes that weren't on disk. But the map's own file and its folder were not
  flushed, so a power cut could still lose or garble the rename.
- After any restart, downloads came back paused: a crash and a quit looked the same, and the user had to resume
  each one.
- On macOS, Node's `FileHandle.sync()` already asks the drive to flush its own cache. libuv's `uv__fs_fsync` (src/
  unix/fs.c, v1.52.1, the version in Electron 45's Node 24.22.3) calls `fcntl(F_FULLFSYNC)`, then F_BARRIERFSYNC,
  then `fsync`. Apple's `fsync(2)` man page says plain `fsync` would not flush the drive's cache. No koffi call is
  needed.

### Decision

- **Every 2 seconds** while a download runs (`shared/recovery.ts`, `CHECKPOINT_MS`), and four times as long as the
  last save took on a drive that is slow to flush, up to 15 s. A run that starts or resumes saves at once too, so a
  crash in its first seconds still finds it running (`chaos.spec.ts` found this: Pause, Resume, then a crash
  brought it back paused).
- **In this order** (`shared/journal.ts`): take the map as it stands, flush the data, write the map to
  `manifest.json.tmp` and flush it, rename it over `manifest.json`, flush the folder (macOS; Windows can't open a
  folder for this). A property test with a model of a drive that loses unflushed writes checks the order
  (`journal.test.ts`).
- **A save cut off at its rename** leaves a garbled or missing manifest and a whole temporary file. The launch reads
  the temporary file then, instead of discarding the download.
- **Crash or quit:** `session.json` in userData says whether the last launch quit cleanly. It is written (flushed)
  at launch with `cleanExit: false`, and with `cleanExit: true` only after a quit has paused and saved every
  download. While anything downloads, a heartbeat notes each download's bytes every second (not flushed). With no
  record, a save that still says "downloading" counts as a crash.
- **After a crash or a quit,** downloads that were running take their turns again from their last save, ahead of
  those that were waiting, which keep their places (D6). A quit marks the ones it pauses (`resumeAtLaunch` in the
  manifest), so a download the user paused stays paused. Only a crash shows the note.
- **The note:** Downloads shows "Mergelane recovered after quitting unexpectedly", with how many downloads were
  picked up, how long before it quit their last save was, and how much is fetched again, from the heartbeat. When
  the heartbeat didn't survive (a power cut), it leaves the numbers out. The inspector shows "progress saved N s
  ago" while a download runs. Settings › Downloads › "If something goes wrong" says progress is saved every 2
  seconds, always on.
- **Not done:** Mergelane doesn't reopen by itself after a crash, as the prototype's overlay says. Nothing can
  relaunch an app after `kill -9` or a power cut without a launchd job, which CLAUDE.md rules out (plan D5).

### Consequences

- About 10–20 ms of flushing per save on the owner's internal SSD (measured: 7–17 ms for 80 MB of data, 9–15 ms for
  the map and folder), so about 1% of the time. Slower drives save less often.
- Tests that expected a download to come back paused after a kill or a quit now expect it to carry on, each still
  checking what it was written for: `recovery.spec.ts` (kill, quit, and the sealed sign-in sent again),
  `hedge.spec.ts` (kill), `streamDownload.spec.ts` and `youtubeDownload.spec.ts` (quit: nothing fetched twice, the
  segment sizes read from the save), `torrent.spec.ts` (quit: pieces not fetched again, measured against the bytes
  the save holds; the chosen files kept), `speedTestUi.spec.ts` (a quit during a speed test: nothing stays held) and
  `chaos.spec.ts` (its restart step: a running download carries on, a paused one stays paused). A new test checks
  that one the user paused stays paused across a quit.

### Verification

- Unit: `recovery.test.ts` and `journal.test.ts` (100% of `recovery.ts` and `journal.ts`), `RecoveredBanner.test.tsx`,
  `SafetySettings.test.tsx`, and a new inspector test for "progress saved N s ago" (100% of each changed renderer
  file except `DownloadsScreen.tsx`, 98.9% of lines).
- e2e (`recovery.spec.ts`): a killed download resumes by itself and the note shows; saves arrive at most 2.6 s apart
  and a crash refetches less than 5 s of data; the queue carries on in its order after a crash; a save cut off at its
  rename is read from its temporary file; a clean quit leaves no note.

## ADR-0078: A link that stops working stops the download at its progress; a fresh one carries it on

**Status:** Owner, 2026-11-26: approved Phase 1 of `docs/plans/2026-11-new-features-plan.md` (feature 6,
expired-link recovery) and the plan's recommendations.

### Context

- Signed links (S3, CloudFront, Google Cloud Storage, Azure, many sites' own) stop working after a while. Mid-download,
  every request was then refused, and each stream spent its five strikes on each network before the download failed
  with "This link no longer works".
- A fresh link could already replace the old one (`relink`, from the Paste a new link dialog, or "Resume it" when the
  browser handed over a link matching a failed download by name, size and strong ETag). It didn't keep the fresh
  link's ETag or date, and a fresh signed link often comes with another ETag, so the browser rarely matched.

### Decision

- **Telling a link that stopped** (`shared/linkExpiry.ts`): a 401, 403 or 410 on a range request is a refusal; 404
  isn't (a removed file, a typo). Refusals are counted in a row, on any network, and the count starts over whenever
  bytes arrive. A signed link (a query key such as `X-Amz-Signature`, `Expires`, `Signature`, `sig`, `se`, `token`)
  has stopped after 2 in a row; any other after 3 in a row on every network it can use, so a server that turns some
  connections away with a 403, while the others keep receiving, isn't taken for one.
- **Then** the download stops at once, its progress kept, and fails with "The link stopped working. Paste a fresh
  one to carry on." and `problem: { kind: 'link-expired' }` on its state (no new status: it sits in Needs attention
  with the other failed ones). Running again clears it.
- **Its details** show the design's fresh-link panel: "The link expired at N%", where it carries on from, a field for
  the fresh link, "Open the download page" when the browser said which page it came from, and, with the setting
  on, that clicking it again in the browser works too. What isn't a link is refused there; everything else is checked
  in the main process.
- **Checking a fresh link** is as before (same size, range support, sampled bytes of what's downloaded), plus: a link
  of another size whose file has another name too is refused as "That link is for {name}, not this download. Add it
  as a new download instead."; the fresh link's ETag and date are kept and accepted as this download's version; and
  `relinked` records where it carried on, which its details show for 10 s ("Same file: the size and the bytes already
  downloaded match. Continuing from N%."). The prototype's "the server's file tag" is not what is checked, so the
  copy says what is.
- **From the browser:** a download handed over again matches one whose link stopped on its name and size alone (the
  bytes are still compared before anything is written). With Settings › Downloads › "Pick up fresh links from the
  browser" on (the default), it carries on by itself and a notification says so; off, or if the check fails, it is
  offered in New download as before. No change to the bridge protocol.

### Verification

- Unit: `linkExpiry.test.ts` (100% of `linkExpiry.ts`), `FreshLink.test.tsx` (100% of lines of `FreshLink.tsx`),
  `SafetySettings.test.tsx`, `format.test.ts` (`format.ts` joins the covered list, 100% of lines), a new inspector
  test and a new `downloadActions` test.
- e2e (`expiredLink.spec.ts`): a signed link refused mid-download stops it after fewer than 10 refusals and a fresh
  one carries it on with nothing fetched twice; a link to another file is refused with the message above; a server
  refusing every third request is no expired link; from the browser, the download carries on by itself and the
  notification says so; with the setting off, it is offered in New download. `download.spec.ts`'s expired-link test now
  checks the new message and `problem` instead of "status 403". Full suite: 843 passed, 5 skipped, 0 failed.

## ADR-0079: Keeping the computer awake is a setting; the end of the queue can sleep or shut it down

**Status:** Owner, 2026-11-26: approved Phase 1 of `docs/plans/2026-11-new-features-plan.md` (feature 7) and the plan's
recommendations, D10 included.

### Context

- Mergelane already held a `powerSaveBlocker('prevent-app-suspension')` while anything downloaded ("Keeps system
  active but allows screen to be turned off", Electron's docs), with no way to turn it off.
- Nothing happened when the queue finished, and nothing in the app could sleep or shut the computer down.

### Decision

- **Settings › General › "On this Mac":** "Keep the Mac awake while downloading" (on unless turned off) and "When the
  queue finishes": Do nothing (the default), Sleep or Shut down. "PC" on Windows.
- **The end of the queue** (`shared/queueEnd.ts`): a run that ends by itself (finished or failed) with nothing left
  to come on its own — nothing running, nothing waiting for a turn — starts a 60-second countdown. One waiting for a
  time or for the schedule's hours doesn't hold it up; the notice says when it starts (plan D10). A pause, a cancel
  or the setting set to Do nothing starts none; a download starting during it, Cancel, or turning the setting to Do
  nothing stops it. The computer stays awake through it.
- **The notice** (the design's `QueueDoneNotice`): "The queue is done", the seconds left, Cancel and "Sleep now" /
  "Shut down now"; a notification too, for a closed window. The sidebar says "Keeping this Mac awake[, then sleep]".
- **Asking the system politely** (`shared/powerCommand.ts`, `main/power.ts`):
  - macOS sleep: `pmset sleepnow`.
  - macOS shut down: the kAEShutDown Apple event (`'aevt'`/`'shut'`, AERegistry.h) to loginwindow, through
    osascript. Apple's QA1134: such a shutdown "can be cancelled by running applications". The app gains
    `com.apple.security.automation.apple-events` and `NSAppleEventsUsageDescription`. Apple's docs don't say how
    macOS treats an Apple event sent by osascript on an app's behalf, so this must be checked on a built app.
  - Windows sleep: `Application.SetSuspendState(Suspend, false, false)` through PowerShell ("false to cause Windows
    to send a suspend request to every application").
  - Windows shut down: `shutdown /s /t 0`, never `/f`, and never a time-out above 0, which "implies /f".
  - When the system refuses, a notification says so and what to do.

### Verification

- Unit: `queueEnd.test.ts` and `powerCommand.test.ts` (100%), `QueueEnd.test.tsx` (100% of lines).
- e2e (`queueEnd.spec.ts`, with a 3-second countdown and the power action recorded, never run): the last download
  done counts down and asks for sleep; Cancel stops it; no countdown while work is left or after a pause; a download
  starting stops it; Do nothing asks nothing.
- **Not verified, for the owner:** sleep and shut down on a built app, on the Mac (including the Automation prompt) and
  on the Windows laptop, with an unsaved document open for the shutdown.

## ADR-0080: Download history is kept in SQLite, every download started, until the setting's time

**Status:** Owner, 2026-11-26: approved Phase 2 of `docs/plans/2026-11-new-features-plan.md` and its recommendations,
D4 (Node's `node:sqlite`), D7 (Download again opens New download) and D13 (links sealed).

### Context

- History was `userData/history.json`: the last 500 finished downloads, the list's Finished group. Removing one from
  the list forgot it; a cancelled or removed unfinished download was never kept.
- The plan's History place needs every download ever started, searchable, kept for a time the user chooses.

### Decision

- **The store:** `userData/mergelane.db`, opened with Node's built-in `node:sqlite` (`DatabaseSync`; "Release
  candidate" in Node 24, Electron 45's 24.22.3), one connection in the main process (`main/store/database.ts`). No new
  dependency; the build keeps `require("node:sqlite")` as Node's own. Settings from sqlite.org: WAL ("does not work
  over a network filesystem"; userData is local), `synchronous=FULL` (NORMAL "might roll back following a power
  loss"), `secure_delete=ON`. Schema versions in `PRAGMA user_version`, each migration in a transaction. A file that
  fails `quick_check`, or can't be opened, is renamed `mergelane.db.damaged-<time>` (with its -wal and -shm) and a new
  one started. File mode 0600.
- **What it keeps** (`main/store/historyStore.ts`): one row per download, written when it starts (or found at launch
  from before), completed when it finishes, marked stopped when an unfinished one is removed from the list. Removing
  a finished one from the list, or Clear finished, only takes it out of the list. The list's Finished group is the
  finished rows still in the list (at most 500, the oldest leaving the list for History alone), as `listHistory`
  returned before.
- **Links:** the link is stored without its query (where signed links carry their signature); the whole link is
  sealed with the keychain (`secrets.ts`), and kept as it is only when it has no query or the computer can't seal.
  Download again and Copy link ask for the whole link (`history:link`).
- **History place** (the design's `HistoryScreen`): every download, the unfinished ones in the list live from the
  window's own state; search by name, site and link; All / On disk / Not in the list / File missing with counts;
  groups by when; Download again (opens New download filled in, D7), Show in Finder, Copy link; "Kept …, only on this
  Mac".
- **Settings › Downloads › "Duplicates and history":** Keep download history (30 days, A year, Forever: the default)
  and Clear history (forgets what's no longer in the list, then VACUUM). The time is applied at launch, when changed,
  and daily; only entries no longer in the list are ever forgotten.
- **Bringing history.json in:** once, at first open, then renamed `history.json.imported` (deleted in a later release).
  Entries of kinds this version doesn't read (an old build's Telegram ones) are left out, as before.
- **Diagnostics:** unchanged. The bundle lists the finished downloads in the list, their links cut to the host
  (`shared/diagnostics.ts`); the database itself never goes in.

### Verification

- Unit: `history.test.ts` (100% of `shared/history.ts`), `HistoryScreen.test.tsx`, `HistorySettings.test.tsx`.
- e2e (`history.spec.ts`): removed from the list it stays, and Download again gets the whole link; stopped, missing and
  live entries say so; filters and search; Clear history forgets only what's out of the list; history.json brought in,
  and 30 days forgets only what's out of the list; the file is 0600 and holds no signed query in the clear; a damaged
  file is set aside. `removal.spec.ts` now holds the save at the store's test gate instead of history.json's rename;
  the Telegram test in `recovery.spec.ts` hands its old entries over through history.json, the import.

## ADR-0081: A warning before downloading something already had: the same link, or the same file by its SHA-256

**Status:** Owner, 2026-11-26: approved Phase 2 of `docs/plans/2026-11-new-features-plan.md` and its recommendations,
D8 (the same torrent by its info hash) and D9 (name and size alone never warn).

### Context

- The plan's feature 4: New download says when a link is one the user already has, or is downloading, so they don't
  fetch the same file twice. The design's `findDuplicate` and `DuplicateNotice`.
- History (ADR-0080) now keeps every download started, so there is something to compare with.

### Decision

- **The rules** (`shared/duplicates.ts`, pure). The candidates are the downloads unfinished in the list, and the
  finished ones in History whose file is still where it was saved; the newest wins.
  - **Same link:** the same link without its query, or the same site and file name. Links are compared without their
    query because History keeps them that way (ADR-0080) and a signed link's query changes each time; a fresh signed
    link to the same file on the same site is the same link, which the design's "same host and file name" rule says
    anyway.
  - **Same torrent:** the same info hash, whatever link or trackers it came by (D8).
  - **Same file from another site** (setting "Link or file" only, HTTP only): the same name and size, another site, and
    the SHA-256 that site publishes equals the one Mergelane worked out when it finished. A name and size match alone
    never warns (D9).
- **Mergelane's own SHA-256:** worked out when an HTTP or stream download finishes, in a worker thread
  (`main/download/fileHash.ts`, 1 MiB reads), and kept in History (`downloads.sha256`, schema 2). A torrent or NZB
  folder has none.
- **What a site publishes** (`shared/digests.ts`), checked against the RFCs:
  - `Repr-Digest` (RFC 9530), `sha-256=:<base64>:`. It covers "the entire selected representation data", so a range
    response's still gives the whole file's, which is what the probe gets.
  - `Digest` (RFC 3230, SHA-256 from RFC 5843) is obsoleted by RFC 9530 and was implemented inconsistently, so it is
    taken only when it says SHA-256 and decodes to 32 bytes, or to the 64 hex characters RFC 5843's own example uses.
  - A `.sha256` file beside the link (`main/download/siblingDigest.ts`): the digest alone, `sha256sum` lines and BSD
    `SHA256 (name) = …` lines; where lines name files, only this file's counts. Asked for only when a finished file of
    the same name and size came from another site, so the extra request is rare. One `GET`, http or https only, no
    cookies, 5 seconds, at most 16 KiB read.
- **Where it is asked:** New download asks the main process (`history:find-duplicate`) once its link is checked,
  rather than the plan's `ProbeResult.duplicate`, so the same answer serves a pasted link, one from the browser, and a
  torrent, and the setting is read where it is kept.
- **The notice** (`DuplicateNotice.tsx`, `role="status"`, caution colours): "This is already downloading" / "It's in
  your list, N% done." with Show in list, or "You already have this file" / "Downloaded … to …, size." with Show in
  Finder; then "Same link." or "Same file from {host}: the name and size match, and so does the SHA-256 this site
  publishes." The button reads Download again. A link that resumes a stopped download shows no notice: that one says
  it resumes.
- **The setting:** Settings › Downloads › "Duplicates and history", "Warn before downloading something you already
  have": Off, Same link, Link or file (the default).

### Verification

- Unit: `digests.test.ts` and `duplicates.test.ts` (100% of lines), `DuplicateNotice.test.tsx`, `useDuplicate.test.tsx`,
  and new cases in `NewDownloadDialog.test.tsx` and `HistorySettings.test.tsx`.
- e2e (`duplicates.spec.ts`): the same link finished (Download again) and still downloading (Show in list); the same
  file from another site by `Repr-Digest`, and by a `.sha256` file, and not by one naming another file; the same name
  and size with nothing published is no duplicate; Off says nothing and Same link ignores another site's copy; the same
  torrent by its info hash.

## ADR-0082: Daily usage is recorded now, for Reports later: bytes per network a day, and the time merging saved

**Status:** Owner, 2026-11-26: approved Phase 2 of `docs/plans/2026-11-new-features-plan.md` and its recommendations,
D11 (a day's time saved worked out minute by minute) and D12 ("Clear history" leaves reports alone).

### Context

- Reports (the plan's feature 8, Phase 3) show each network's share of what was downloaded each day, and the time
  merging saved. They need weeks of real data on the day they ship, so the recording starts in Phase 2, with no screen
  yet.
- Every byte a download receives already goes through `network/limits.ts` (`take`), which counts it against the
  network's data limit. Uploads (`countUpload`) and speed tests (`countUsage`) go through other calls.

### Decision

- **What is counted:** only what downloads receive, handed on by `Limits.take` (`onReceived`), so "Downloaded" means
  what it says. Not uploads to torrent peers, not speed tests.
- **Where:** `mergelane.db`, schema 3.
  - `usage_days`: one row per local day and network, with its bytes and its name and kind. The name and kind are kept
    because the network may be gone later; a renamed network keeps its id and takes the new name.
  - `usage_saved`: one row a day, with the seconds that had traffic, the time merging saved, and the fastest merged
    speed held for 5 seconds (the same as the Dashboard's "fastest today").
- **When:** counted in memory (`shared/usage.ts` `UsageTally`, pure), written once a minute and at quit, in one
  transaction (`main/store/usageStore.ts`). A crash loses at most a minute's count. A write that fails keeps its counts
  for the next.
- **Time saved**, "against your fastest single network": `time × (total ÷ busiest network's bytes − 1)`, zero when one
  network carried everything.
  - A finished download's own figure uses its active time, start to finish with pauses left out, and goes in
    `downloads.active_ms` and `downloads.saved_ms`.
  - A day's figure is worked out minute by minute over every download together, with the seconds that had traffic as
    the time (D11). Adding up each download's own figure would count a minute once for each download running in it;
    a minute's figure can never be more than the minute.
- **Days** are local dates as counted. UTC offsets are whole minutes, so a minute never spans two days. When the clock
  goes back, the minute being counted is closed and a new one started.
- **Read:** `usage:report` gives every day from a date: what is written, plus what is counted but not yet written.
  Reports will read it; nothing in the app shows it yet.
- **Kept:** every row; one row per network per day is tiny. Clear history does not clear it (D12).

### Verification

- Unit: `usage.test.ts` (99% of `shared/usage.ts`): the formula, active time, local midnight, the minute rule with
  overlapping downloads, the clock going back, the day's fastest, pending counts, putting back failed counts, and
  merging with what was written.
- e2e (`usage.spec.ts`), run 5 times over with two networks:
  - a download over two networks is counted for today on each, with time saved, and written at quit, its own time
    saved included;
  - a later launch adds to the same day;
  - Clear history leaves usage alone;
  - a report from tomorrow is empty.

## ADR-0083: Hot-swap handover: a dropped network's blocks go straight to the networks left, and the app says so

**Status:** Owner, 2026-12-03: approved Phase 3 of `docs/plans/2026-11-new-features-plan.md` (feature 1) and its
recommendations.

### Context

- When a network drops mid-download, its streams were retired and their blocks went back to the queue, but the
  networks still up picked them up only at their next poll (every 250 ms), and only grew their stream count when the
  doubling rule allowed. A network that kept its address but carried nothing was caught only after 5 s of silence, a
  20 s stall timeout or the slow-stream refresh.
- Nothing recorded a handover: not the download, not the dropouts log, not the merge diagram.

### Decision

- **What counts as a drop:** a network in use that goes `offline` (its interface went away) or `unreachable` (it stopped
  getting through). Not one the user switches off, and not one that reaches its data limit: those are choices, not
  failures, and nothing is "handed over" (this narrows the plan's step 1, which listed `off` too).
- **Release at once** (`httpTransfer.ts` `handOver`, called from `reconcile` before streams retire): the blocks the
  dropped network was fetching (not its hedges) are marked released. The scheduler (`scheduler.ts`
  `nextWaitingBlock`) hands released blocks out first, the longest waiting first. A released block stays away from the
  network that dropped it while any other network has a stream, free or not: the one stream an unreachable network
  keeps asking would otherwise take it back and stall it again. With no other network left it is taken anyway, so it
  is never stranded.
- **Wake the others:** a stream with nothing to do now waits with `backOff`, which a nudge cuts short. When a released
  block goes back to the queue, the idle streams on the other networks are nudged and look at once.
- **Absorb on Auto** (`ConcurrencyController.absorb`): the networks left take the dropped network's stream count over at
  once, an even share each, never past their limit (the most, their share of the network, a server's ceiling, the
  disk's cap), and no more than the waiting work can keep busy. A count the user picked is left alone. **No decay
  timer** (the plan proposed one at 30 s): inside the limit this is only growing sooner than doubling would, so the
  controller's own rules carry on from there unchanged; when the dropped network returns, it rejoins with its starting
  streams as any joining network does.
- **Catch quiet networks sooner** (`HANDOVER_SILENCE_MS` = 1.5 s, test knob `MERGELANE_E2E_HANDOVER_SILENCE_MS`): a
  network that was delivering and has received nothing for 1.5 s, while another network is delivering, is marked
  `unreachable` and its requests called off, so its blocks are handed over. It must also have a request that has been
  waiting all that time, or a request that just failed to connect. Quiet that something else explains doesn't count: a
  full disk writer, or a speed limit holding reads back (each attempt records until when `Limits.take` holds it).
- **Measure** (`shared/handover.ts` `HandoverTracker`, pure): from when the drop is seen, the first byte of each
  released block on another network. `chunks` = released blocks that arrived elsewhere, `to` = the networks that took
  them, `ms` = the slowest of them. It closes when every block has arrived elsewhere, or after 5 s with what it has.
  Nothing is recorded when nothing was in flight or no network was left.
- **Record:**
  - the download's state carries its latest `handover`;
  - `NetworkActivityLog` adds it to that network's latest drop in `network-activity.json` if that drop is within
    10 s of it (`attachHandover`). Several downloads' handovers from one drop become one: chunks added, networks joined,
    the slower time. A network caught only by going quiet has no drop event, so its handover shows on the download
    and the diagram but not in the dropouts log.
- **Show:**
  - the merge diagram (`Confluence`, `handover` prop): for 7 s after the drop, "{from} dropped: {n} chunks handed over
    in {s} s, no pause." in accent ink, in place of the gain line, as one atomic `role="status"` message; narrow, "{from}
    dropped. {n} chunks moved to {A} and {B} in {s} s, no pause.". Dashed paths run from the dropped lane to each lane
    that took chunks, with three capsules moving along them; under Reduce Motion, a still dot where they land. On
    Downloads and the Dashboard it shows the latest drop across downloads; in a download's details, that download's;
  - the dropouts lines on Networks and the Dashboard end ". {n} chunks moved to {A} and {B} in {s} s, no pause";
  - a download's "By network" row for the network that dropped reads "Dropped, its streams moved to the others", in
    danger ink.
- **Not in this change:** treating the system-merge helper's `down` link state as a drop (plan step 4, second half),
  and a fast-check property over drop and return sequences. Both are follow-ups; the existing chaos and block-progress
  suites cover writing every byte once.

### Verification

- Unit: `handover.test.ts` (100% of `shared/handover.ts`): the tracker (blocks counted once, the dropped network and
  unknown blocks ignored, closing at 5 s, a clock reading before the drop), merging, how long it shows, the words, the
  latest across downloads. `networkActivity.test.ts`: attaching to the right drop, two downloads as one, no drop near
  it, reading it back from the file. `Confluence.test.tsx`, `inspector.test.tsx`, `NetworksScreen.test.tsx`,
  `downloadGlyphs.test.tsx`: the note, the paths, Reduce Motion, the narrow sentence, expiry, the inspector row, the
  dropouts line.
- Pure engine logic (`e2e/scheduler.spec.ts`, `e2e/concurrency.spec.ts`): released blocks first, oldest first, passed
  over unless waiting, kept from the network that dropped them; `absorb` shares, caps, spare work, a picked count,
  and the next look carrying on from it.
- e2e (`handover.spec.ts`, two networks, run 5 times over):
  - an interface that goes away: a handover from it to the other network within 1 s, bytes every second from the drop
    on, the diagram's note, the same handover on the finished download and with the drop in the log;
  - a network that goes quiet without going away (the test server stops answering it): handed over within 4 s of
    going quiet, `unreachable`, and nothing in the log;
  - a network the user switches off: no handover.

### Follow-up (2026-12-04, branch `handover-followups`): the helper's `down` state, and a drop/return property

- **The system-merge helper's `down` link state is a drop for downloads.** While System merge is on, the helper probes
  each link and reports `down` when one can't reach the internet. Once a second, and only while something is
  downloading, the app asks the helper for its links (`status`, then `links`, 900 ms timeout each) and hands every
  link that has newly turned `down` to the running HTTP downloads. Each download that has that network `on` marks it
  `unreachable`, calls off its requests there, and reconciles at once, so its blocks are handed over as for a quiet
  network. Only the change to `down` counts: a link that stays down is not handed over again, and one that comes back
  and drops again is.
  - Nothing is read while System merge is off, turning on, or not installed, and a failed read changes nothing; what
    was known is forgotten then, so a link found down afterwards counts as new.
  - It is not logged as a drop: the interface is still there, as with a network that goes quiet.
  - Torrent, Usenet and stream downloads keep their own failover; only HTTP downloads have `linkDown`.
  - Considered: pushing link changes from the helper. Rejected for now: it needs a new protocol method on both sides,
    and a one-second poll while downloading costs two local socket calls.
- **A fast-check property over drop and return sequences** (`e2e/scheduler.spec.ts`, 1000 runs): three networks, with
  drops, returns, asks, finishes and failed requests in random order. Released blocks go first, oldest first, and are
  kept from the network that dropped them unless no other network is up; every block is finished at the end. Breaking
  either rule in `scheduler.ts` fails it (checked by hand).
- Verification: `handover.test.ts` (`linksNewlyDown`, `HelperLinkWatch`: once per change, not while idle, forgotten
  while merging is off, a failed or pending read; `shared/handover.ts` 100% of lines); `daemonApi.spec.ts`
  (`readLinkStates` on, off, refused, without a helper); `handover.spec.ts` new e2e test with the fake helper: a
  link reported `down` mid-download is handed over within 2.5 s, marked `unreachable`, and not logged as a drop.
  Removing the manager's call to `linkDown` fails it.

## ADR-0084: Reports: 7 days, 30 days and 12 weeks on the Dashboard, a CSV export, and a Monday summary

**Status:** Owner, 2026-12-03: approved Phase 3 of `docs/plans/2026-11-new-features-plan.md` (feature 8) and its
recommendations.

### Context

- ADR-0082 records, in `mergelane.db`, each local day's bytes per network, the seconds with traffic, the time merging
  saved (worked out minute by minute, plan D11) and the fastest merged speed, and `usage:report` reads it back. Nothing
  showed it.
- The approved prototype (`design-system/mergelane/redesign/prototype-features.html`, `ReportsSection` and
  `ReportChart`) puts Reports on the Dashboard, before "Mergelane on this Mac", with every range open (plan conflict 1).

### Decision

- **What a report says** (`shared/reports.ts`, pure): for a range ending today, a bar per day (7 and 30 days) or per
  week starting on Monday (12 weeks: this week and the 11 before it), each split by network; days with nothing are
  bars of nothing, so the chart keeps the range's shape. Totals: time saved, downloaded, the busiest **day** (in the
  12-week range too, where the prototype showed the busiest bar: a week is not a day), the fastest merged speed held,
  each network's share. A network keeps the name and kind its latest row has, so one that is gone still shows. Days
  are local dates, and day arithmetic goes through local noon, so a 23- or 25-hour day is still one day.
- **Network colours:** a network no longer connected would get the fallback colour, so two gone networks looked
  alike. `useNetworkVisuals` now takes extra networks (Reports passes every network in its 12 weeks), so each gets a
  colour of its own among the rest, and keeps it whichever range shows.
- **Chart:** stacked bars in network colours, the largest network at the bottom, a byte scale of 1, 2 or 5 of a unit in
  at most three steps. Pointing at a bar, or focusing the chart and using the arrow keys, shows each network, the total
  and the time saved; Escape puts it away; what the keys reach is also read out through a polite live region. Under
  Reduce Motion the dimming of the other bars doesn't fade.
- **CSV export:** the window builds the CSV (`reportCsv`) with the names the user gave networks; `usage:save-csv`
  (`main/reportExport.ts`) checks it starts with the header and is under 4 MB, asks where to save it
  (`dialog.showSaveDialog`, starting in Downloads as `mergelane-report.csv`), and writes it. Columns
  `date,network,interface,bytes,saved_seconds`: a row per day and network, the most first, the day's time saved on its
  first row; CRLF line ends (RFC 4180). A name starting `=`, `+`, `-` or `@` is written with a leading `'`, so a
  spreadsheet never runs it as a formula. Tests set `MERGELANE_E2E_REPORT_CSV` and never see the dialog.
- **Monday summary** (`main/weeklyReport.ts`, settings `weeklyReport`, `weeklyReportSent`): off until turned on. Checked
  at launch and once a minute: from Monday 09:00 local, if this week's has not been sent, the week before is summed and
  a notification says "Last week: {total} downloaded" and "{network} {share}%, … Merging saved you {time}." (one
  network: "All of it over {network}."; no time saved: no second sentence). A week with nothing downloaded sends
  nothing. A Monday the app wasn't running is caught at the next launch that week. The week is marked sent before the
  notification shows, so a crash loses one rather than sending two. Turned on after this Monday's 09:00, the first
  summary is next Monday's rather than one at once about a week the user never asked about. Clicking it opens the
  Dashboard (`ShowPlace` `dashboard`). Tests set the clock with `MERGELANE_E2E_REPORT_NOW` and read the notification
  through `testRecord`.
- **A finished download's details** show "Saved by merging" {time} in place of the network count, once it is over
  30 s: worked out as `downloads.saved_ms` is (its active time against the network that carried the most,
  ADR-0082). The By network list below still names every network. The prototype swapped out Received, which the
  finished view doesn't have.
- **Not in this change:** clearing reports (plan D12: "Clear history" leaves them; no row for it in the prototype).

### Verification

- Unit: `reports.test.ts` (100% of statements of `shared/reports.ts`), in Europe/London so both daylight saving changes
  fall inside the ranges: days and weeks, the three ranges, totals, busiest, shares, names, the CSV (quoting and
  formulas), the Monday rule, the summary's words, the scale. `ReportsSection.test.tsx` (99%): the stats, the ranges,
  the arrow keys, Escape, pointing, nothing yet, a failed read, the export (done, cancelled, failed), the switch, a
  colour per gone network. `inspector.test.tsx`: the 30 s threshold. `useTrayStatus.test.tsx`: the Dashboard place.
- e2e (`reports.spec.ts`): a download with two networks shows in Reports with its total and each network's share, a
  bar reads out with the keys, 12 weeks shows 12 bars, and Export CSV writes the rows to a test folder; the Monday
  summary turned on on a Thursday is not sent that week, is sent at a Tuesday launch the week after with last week's
  seeded usage in it, and is not sent again that week.


## ADR-0085: The promotional video is made with Remotion, in its own folder

**Status:** accepted by the owner, 2026-11-14 (plan approved in chat: text-led cut with no voice, an original
score generated in code, video shown in general terms with no third-party logos, and the GitHub repository as the
link).

### Context

The owner asked for a premium promotional video for Mergelane, built from the real app and never showing a feature
that isn't built. The video needs exact timing, several shapes (16:9, 9:16, 1:1) and a 4K master, and it must not
change the app, its dependencies or its configuration.

### Decision

- **Where:** everything lives in `promo/`, on the `promo-video` branch, with its own `package.json`. Nothing in
  `app/`, `daemon/`, `shared/` or `extension/` changes.
- **Tool:** Remotion 4.0.543 (React compositions rendered to H.264), pinned exactly. Remotion is source-available,
  not open source. Its licence is free for individuals and for organisations of up to three people, and for
  commercial use by them (remotion.dev/license and its FAQ, read 2026-11-14). Anyone re-rendering the video must
  qualify for that free licence or buy a company licence. The rendered video is ours.
- **Real screens:** `promo/capture/` drives the development build of the app with Playwright, using only the e2e
  test switches (`app/src/main/testKnobs.ts`):
  - three demo networks (`MERGELANE_E2E_INTERFACES`);
  - a demo helper on a socket in `/tmp`, removed after the run;
  - a home folder and user data in a scratch folder.

  Download states are sent to the window on the channel the main process uses, so the real components draw them.
  There is no root, no route change, no internet traffic, and nothing is written to `~/Downloads`. The video labels
  these shots "Demo with simulated networks".
- **Honest limits on screen:**
  - combined speed needs separate internet connections;
  - one connection always uses one network;
  - Windows is a preview.

  Planned features (Safari, signing, the App Store) are not shown. No third-party logos appear; YouTube is named
  only as "YouTube via yt-dlp".
- **Sound:** an original score and sound effects synthesised in `promo/audio/` (MIT, no samples), normalised to
  −14 LUFS. There is no voice-over; the narration script and SRT files are ready for one.

### Consequences

- Rendered videos are build output (`promo/out/`, ignored by git) and attach to a release or the README by hand.
- Re-capturing needs the main checkout's development build (`app/out`, `app/node_modules`).

## ADR-0086: System merge is on by default whenever the helper is installed; the Dashboard no longer shows it

- Status: Accepted (2026-12-04). The owner asked for System merge to be enabled by default and for the Dashboard's
  "Other apps" and "About combined speed" sections to go, and chose "on whenever the helper is there" over asking to
  install the helper at first launch or only starting on at first install.

### Context

Until now the helper started with merging off after a restart, a logout or an update (ADR-0024). The app turned it
back on only after an update, and only if it had been on before. A user who installed the helper had to switch System
merge on again after every restart. The Dashboard also repeated the Networks screen's System merge controls, with a
merged-traffic chart and the honest limits.

### Decision

- **On by default.** With the helper installed and answering, the app turns merging on when it starts and after
  installing the helper (a first install too), unless the user switched System merge off.
  - The user's choice is saved in `app-settings.json` as `systemMergeOff: true` when they switch it off, from the
    window or the menu bar, and removed when they switch it on. Nothing else saves it.
  - One try, never a retry loop. A refusal, such as another VPN being on, leaves merging off and the helper's own state
    says why (CLAUDE.md, coexisting with VPNs). It is not saved as the user's choice.
  - A helper that is not this app's version is left alone: the sidebar offers its update first.
  - No password prompt is added. The helper is still installed only when the user asks.
  - The helper itself is unchanged: after a restart it still starts with merging off, so crash safety (ADR-0007,
    ADR-0024) holds. The app turns it on once it runs.
- **The Dashboard no longer shows "Other apps" (System merge's controls and its merged-traffic chart) or "About
  combined speed".** System merge stays in Networks › Other apps. The honest limits move to the Networks screen, all
  four, where only the first was before, so the UI still states them (CLAUDE.md). The Dashboard's merged-traffic
  chart had no other home and is dropped with its helper; Networks lists each network's merged traffic as text.
- Considered: asking to install the helper at first launch. Rejected by the owner for now: it adds an administrator
  prompt before the user has asked for System merge.

### Verification

- `daemonApi.spec.ts`: `turnOnByDefault` turns on only an installed helper that is off, of this version, when the user
  didn't switch it off, and gives up on a refusal.
- `systemMerge.spec.ts`: on at launch; switched off, it stays off at the next launch and the setting is saved; switched
  on, the next launch turns it on; a VPN refusal at launch leaves it off with one try and saves nothing; without the
  helper nothing is asked. Tests that start from merging off save the user's choice first.
- `dashboard.spec.ts`: no "Other apps" or "About combined speed" on the Dashboard; Failover still says when a link
  has no internet. `NetworksScreen.test.tsx`: the four limits on Networks.

