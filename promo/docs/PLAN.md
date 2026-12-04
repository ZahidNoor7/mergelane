# Mergelane promotional video: analysis, strategy and storyboard

Approved by the owner on 2026-11-14. The decision record is ADR-0065 in `docs/DECISIONS.md`.

## 1. What the video may show

Everything below is built and released in 0.5.0 (beta), and was checked in the code before it was used.

| Area | What it does | Where in the code |
|---|---|---|
| Multi-network downloads | Splits each file into chunks. Each network fetches its share over its own connections. | `app/src/main/download`, `deviceBinding.ts` |
| Confluence | Each network is a lane as thick as its speed. The lanes merge into one road. | `components/Confluence.tsx` |
| Chunk map and split bar | Each chunk is coloured by the network that fetched it. | `BlockGrid.tsx`, `SplitBar.tsx` |
| Losing a network | A dropped network is drawn dashed and red, and the download continues. A network that comes back joins the running download (0.3.5). | Confluence `down`, ADR-0052 |
| Which network carries what | Sends downloads or uploads over chosen networks, with speed and data limits for each. | `RoutingPanel.tsx`, `LimitsDialog.tsx` |
| Download types | Links, torrents and magnet links, HLS and DASH video, YouTube through yt-dlp, and Usenet with your own news server. | `app/src/main/media`, torrent, nzb |
| Queue and schedule | How many downloads run at once, a schedule, pause and resume. | `ScheduleFields.tsx`, `scheduler.ts` |
| Browser extension | Works in Chrome, Edge and Firefox. Ad blocking with uBO Lite is built in. | `extension/`, ADR-0063 |
| System merge | Lets other apps use every network. It refuses to turn on while a VPN is active. | `daemon/`, `SystemMergeSection.tsx` |
| Speed test | Tests each network alone and all together, with a live dial and a history. | `components/speedTest`, ADR-0064 |
| Polish | Seven themes in light and dark, the speed in the menu bar, and the Dashboard. | `shared/themes.ts` |

**Never shown:**
- the Safari extension;
- Developer ID signing;
- the App Store;
- per-app routing;
- any speed-up claim such as "2× faster".

**Windows** is shown only as "in preview".

**Not part of this product:** AI features, accounts, servers and telemetry. The video makes "no account, no
servers, no telemetry" a selling point instead.

## 2. Positioning

- **Audience:** Mac users who download a lot, and anyone with a second connection sitting unused: Ethernet and
  Wi-Fi, or a phone hotspot.
- **Problem:** the Mac has several ways online, but each download uses only one of them.
- **Promise:** "Every connection. One lane."
- **What sets it apart:**
  - it merges networks visibly;
  - a download keeps going when a network drops;
  - you choose which network carries what;
  - it is free, MIT, runs only on your Mac, and steps aside for a VPN.
- **Tone:** calm, exact and understated. Plain verbs, sentence case and no hype.

## 3. Look

Everything comes from the app's own design system (`design-system/mergelane/MASTER.md`):

- **Colours:**
  - Porcelain dark: the desk `#070B0E` and the window `#151D22`;
  - the icon's blue `#1A8CFF`;
  - the accent `#86A8FF`;
  - the network colours: Wi-Fi `#C98CF0`, iPhone `#8CC43A` and Ethernet `#2EC2B2`.
- **Type:** Archivo (variable) for words, Fragment Mono for the link. Both are the app's own bundled OFL fonts.
  Tracking tightens and leading closes up as type grows.
- **Motion:**
  - critically damped springs, so nothing overshoots;
  - the app's sheet curve, cubic-bezier(0.2, 0.9, 0.25, 1);
  - one reveal per scene;
  - cross-fades of 0.4 s between scenes.
- **The motif:** the Confluence. It opens the video, closes it, and appears in every app shot.

## 4. Storyboard (16:9, 98 s, 30 fps)

| # | Time | Picture | On screen | Narration (for a future voice-over) |
|---|---|---|---|---|
| 1 | 0–7 | Three lanes draw in and merge, then the mark appears. | Every connection. One lane. | Your Mac has more internet than it uses. |
| 2 | 7–16 | The real window: Wi-Fi carries the download while iPhone and Ethernet sit idle. The camera pushes into the Confluence. | Three ways online. Your downloads use one. | Wi-Fi. Ethernet. Your phone. But every download takes just one road. |
| 3 | 16–28 | The icon and the name, then the window rises and the one lane becomes three. | Mergelane: the download manager that uses all of them, at once. | Mergelane uses every connection, at the same time. |
| 4 | 28–36 | The download's details, then a close-up of the chunk map. | Every network fetches its share. | Each file is split into pieces, and every network brings back its share. |
| 5 | 36–44 | The iPhone lane drops (dashed, red) and the download continues. Then it comes back. | Lose a network. Keep the download. | Lose a network, and the rest carry on. Bring it back, and it joins in. |
| 6 | 44–51 | Which network carries what, then Speed & data limits. | Your phone's data, on your terms. | Choose which network carries what, and set limits for each. |
| 7 | 51–59 | A torrent, an HLS video and the queue, then Settings › Downloads. | Links, torrents, video. | Links, torrents, video. Queued, scheduled, resumed. |
| 8 | 59–65 | Settings › Browser extensions. | One click in your browser. | One click in your browser, with ads and trackers blocked. |
| 9 | 65–73 | System merge switches on. | Other apps, too. | Turn on System merge, and other apps use every network too. |
| 10 | 73–81 | The speed test's live dial, then its results. | Measure what you really get. | Test each network, and all of them together. |
| 11 | 81–89 | Six real windows, one per theme. | Quiet. Native. Yours. | It feels at home on your Mac. |
| 12 | 89–98 | The icon, the name and the link. | Free and open source. No account. No servers. No telemetry. | Mergelane. Free, and open source. |

**Fine print:**
- scene 3: "Demo with simulated networks. Combined speed needs separate internet connections."
- scene 9: "Apps gain speed when they open several connections. One connection always uses one network."
- scene 12: "For macOS 27 on Apple silicon. Windows 10 and 11 in preview."

**Social cut (9:16 and 1:1, 30 s):** scenes 1, 3, 5 and 12, with layouts made for each shape: words above the
window instead of beside it.

**Teaser (16:9, 15 s):** scenes 1 and 12.

## 5. Sound

There is no voice-over. The owner chose a text-led cut because the Mac's system voices don't sound like an advert.
The narration above is timed in `subtitles/narration-main.en.srt`, ready for a recorded voice.

The score is generated in code (`audio/`):
- D major at 100 BPM;
- a pad under the opening and the problem;
- from the reveal on, a soft groove: kick, bass and a plucked arpeggio;
- hi-hats join at System merge;
- the close holds the home chord, with a bell.

Sound effects land on the timeline's cues:
- whooshes at the cuts;
- a falling tone when the network drops;
- clicks on switches;
- a chime on the mark.

The mix is normalised to −14 LUFS with a −1 dBTP ceiling.
