# Mergelane promotional video

The source of Mergelane's promotional video, made with [Remotion](https://www.remotion.dev).

- The analysis, storyboard and narration are in `docs/PLAN.md`.
- The decision record is ADR-0085 in `../docs/DECISIONS.md`.

## What it makes

| File (in `out/`) | Shape | Length |
|---|---|---|
| `mergelane-promo-4k.mp4` | 3840 × 2160, 16:9, 30 fps, H.264 + AAC 48 kHz | 98 s |
| `mergelane-promo-1080p.mp4` | 1920 × 1080, 16:9 | 98 s |
| `mergelane-promo-9x16.mp4` | 1080 × 1920: Reels, Shorts, TikTok | 30 s |
| `mergelane-promo-1x1.mp4` | 1080 × 1080: square posts | 30 s |
| `mergelane-teaser-15s-1080p.mp4` | 1920 × 1080 | 15 s |

`subtitles/` holds two kinds of SubRip file:
- `on-screen-<cut>.en.srt`: the on-screen words of each cut, for captions;
- `narration-main.en.srt`: the narration written for a future voice-over.

## Layout

```
promo/
├─ capture/     Playwright: drives the real app and saves screenshots to public/captures
├─ audio/       the synthesiser (dsp.ts), the score (score.ts) and the build script (build.ts)
├─ scripts/     subtitles (srt.ts, subtitles.ts)
├─ src/
│  ├─ lib/        timeline.ts (scenes, words, cues), the Confluence geometry, camera, motion, layout, brand
│  ├─ components/ AppWindow, Lanes, Title, Showcase, Stage
│  ├─ scenes/     each scene of the film
│  ├─ Promo.tsx   the scenes in order, cross-faded, over the soundtrack
│  └─ Root.tsx    the four compositions
├─ public/      captures, fonts (OFL) and brand marks copied from the app, and the soundtracks
├─ tests/       unit tests (Vitest)
└─ out/         rendered videos (ignored by git)
```

## Editing

- **Words, timing and narration:** edit `src/lib/timeline.ts`.
  - The video, the soundtrack's cues and the subtitles all read this file.
  - After a change, run `npm run audio` and `npm run subtitles`.
- **Camera moves:** edit the `REGION` entries in `src/lib/camera.ts` and the camera keys in `src/scenes/Scenes.tsx`.
  - Regions are measured in the app window's 1440 × 900 CSS pixels.
- **Layouts per shape:** edit `src/lib/layout.ts`.
- **Live preview:** run `npm run studio`.

## Re-rendering

```sh
cd promo
npm ci
npm test                 # unit tests
npm run audio            # soundtracks → public/audio
npm run subtitles        # subtitles/*.srt
npm run render:all       # every video → out/
```

`npm run render:4k` renders only the master. Render times on an Apple silicon Mac:
- the 1080p draft: about 2 minutes;
- the 4K master: a few times longer.

## Re-capturing the app

The screens are the real app, captured by `npm run capture`.

**Requirements:**
- the main checkout next to this worktree, at `../mergelane/app`;
- that checkout must have `node_modules` installed and a fresh `npx electron-vite build`;
- to use another checkout, set `MERGELANE_APP_DIR`.

**How it works.** It launches the development build with the e2e switches (`app/src/main/testKnobs.ts`):
- three demo networks;
- a demo helper on a temporary socket;
- a scratch home and user-data folder.

It then hands the window demo download states (`capture/demo.ts`) on the same channel the main process uses.

**What it never touches:**
- root, routes or the internet;
- your real `~/Downloads`.

**Captures:**
- They are saved at 3× pixel density (`PROMO_DPR`).
- `PROMO_ONLY=detail,networks` re-captures a subset.
- `PROMO_SCRATCH` sets the scratch folder. It is safe to delete after a run.

## Honesty rules (from the owner and CLAUDE.md)

- Show only what is built.
- Label the demo data: "Demo with simulated networks".
- Keep the limits on screen:
  - combined speed needs separate internet connections;
  - one connection always uses one network;
  - Windows is a preview.
- No third-party logos and no speed-up multipliers.

## Licences

- **The video's code and the generated score** are MIT, like the rest of Mergelane.
- **Fonts:** Archivo and Fragment Mono are SIL OFL 1.1. Their licences are in `public/fonts`.
- **Remotion** is source-available, not open source. Its licence is free for individuals and for teams of up to
  three people, commercial use included (remotion.dev/license). A larger company re-rendering this needs a
  Remotion company licence.
