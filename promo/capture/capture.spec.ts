import { dirname as __dn } from 'node:path'
import { fileURLToPath as __f2p } from 'node:url'
const __dirname = __dn(__f2p(import.meta.url))
import { test } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { httpDownload, MB, streamDownload, torrentDownload } from './demo'
import { startDemoDaemon } from './demoDaemon'
import { inject, launch, send, shot, type Rig } from './rig'
import type { Page } from '@playwright/test'

/** A newer copy of an update: the window ignores one that isn't newer than what it has. */
function bump<T extends { seq: number; state: { seq?: number } }>(update: T, seq: number): T {
  return { ...update, seq, state: { ...update.state, seq } }
}

const SCRATCH = process.env.PROMO_SCRATCH ?? join(__dirname, '../.capture-scratch')

function demoDownloads(dest: string, now: number, dropped = false) {
  return [
    httpDownload(
      {
        id: 'd-main',
        fileName: 'Final Cut Library – Studio Session.zip',
        url: 'https://media.example.org/archive/studio-session.zip',
        totalBytes: 24_800 * MB,
        fraction: 0.58,
        speeds: { en0: 16.9 * MB, en7: 6.8 * MB, en5: 29.4 * MB },
        dropped: dropped ? ['en7'] : [],
        startedSecondsAgo: 262,
        seed: 7,
        destinationDir: dest,
        fromBrowser: 'chrome'
      },
      now
    ),
    torrentDownload(
      {
        id: 'd-torrent',
        fileName: 'debian-13.2.0-arm64-DVD-1.iso',
        totalBytes: 3_900 * MB,
        fraction: 0.41,
        speeds: { en0: 1.1 * MB, en7: 0.4 * MB, en5: 1.4 * MB },
        seed: 11,
        destinationDir: dest,
        startedSecondsAgo: 190
      },
      now
    ),
    streamDownload(
      {
        id: 'd-video',
        fileName: 'Keynote replay (1080p).mp4',
        url: 'https://video.example.org/keynote/master.m3u8',
        segments: 180,
        fraction: 0.72,
        speeds: { en0: 0.6 * MB, en5: 0.9 * MB },
        seed: 21,
        destinationDir: dest,
        startedSecondsAgo: 80,
        fromBrowser: 'firefox'
      },
      now
    ),
    httpDownload(
      {
        id: 'd-queued',
        fileName: 'Pixel-Pro-factory-image.zip',
        url: 'https://dl.example.org/images/pixel-pro.zip',
        totalBytes: 2_700 * MB,
        fraction: 0,
        speeds: { en0: 1, en7: 1, en5: 1 },
        status: 'queued',
        startedSecondsAgo: 30,
        seed: 31,
        destinationDir: dest
      },
      now
    )
  ]
}


async function place(page: Page, name: 'Dashboard' | 'Downloads' | 'Networks' | 'Settings') {
  if (name === 'Settings') await page.keyboard.press('Meta+Comma')
  else await page.getByRole('button', { name: new RegExp(`^${name}`) }).first().click()
  await page.waitForTimeout(900)
}

async function select(page: Page, text: string) {
  await page.getByText(text, { exact: true }).first().click()
  await page.waitForTimeout(1200)
}

const ONLY = process.env.PROMO_ONLY?.split(',')
const want = (name: string) => !ONLY || ONLY.some((o) => name.startsWith(o))

async function session(
  options: { theme?: string; mode?: 'dark' | 'light'; width?: number; height?: number },
  body: (rig: Rig, now: number) => Promise<void>
) {
  mkdirSync(SCRATCH, { recursive: true })
  const daemon = await startDemoDaemon()
  let rig: Rig | undefined
  try {
    rig = await launch({ scratch: SCRATCH, daemon, ...options })
    await rig.page.emulateMedia({ colorScheme: options.mode ?? 'dark', reducedMotion: 'no-preference' })
    await rig.page.waitForTimeout(500)
    await body(rig, Date.now())
  } finally {
    await rig?.close()
    await daemon.close()
  }
}

for (const mode of ['dark', 'light'] as const) {
  test(`main screens, ${mode}`, async () => {
    await session({ mode }, async (rig, now) => {
      const { page } = rig
      const tag = (n: string) => `${n}-${mode}`
      await inject(rig, demoDownloads(rig.dest, now))
      await page.waitForTimeout(1500)
      if (want('downloads')) await shot(rig, tag('downloads'))
      if (want('detail')) {
        await select(page, 'Final Cut Library – Studio Session.zip')
        await shot(rig, tag('detail'))
        await page.mouse.move(1220, 700)
        await page.mouse.wheel(0, 900)
        await page.waitForTimeout(700)
        await shot(rig, tag('detail-chunks'))
        await page.mouse.wheel(0, -2000)
        await page.waitForTimeout(500)
        await inject(rig, [bump(demoDownloads(rig.dest, now, true)[0], 2)])
        await page.waitForTimeout(1500)
        await shot(rig, tag('detail-dropped'))
        await inject(rig, [bump(demoDownloads(rig.dest, now)[0], 3)])
        await page.waitForTimeout(1500)
        await select(page, 'debian-13.2.0-arm64-DVD-1.iso')
        await shot(rig, tag('detail-torrent'))
        await select(page, 'Keynote replay (1080p).mp4')
        await shot(rig, tag('detail-video'))
        await page.keyboard.press('Escape')
      }
      if (want('dashboard')) {
        await place(page, 'Dashboard')
        await shot(rig, tag('dashboard'))
      }
      if (want('networks')) {
        await place(page, 'Networks')
        await shot(rig, tag('networks'))
        await page.getByText('Which network carries what').first().scrollIntoViewIfNeeded()
        await page.waitForTimeout(500)
        await shot(rig, tag('routing'))
        await page.getByRole('button', { name: /Speed & data limits/ }).first().click()
        await page.waitForTimeout(1000)
        await shot(rig, tag('limits'))
        await page.keyboard.press('Escape')
        await page.waitForTimeout(600)
        const other = page.getByText('Other apps', { exact: true }).first()
        await other.scrollIntoViewIfNeeded()
        await page.mouse.wheel(0, 650)
        await page.waitForTimeout(400)
        await shot(rig, tag('system-merge-off'))
        await page.getByRole('switch', { name: /System merge/ }).first().click()
        await page.waitForTimeout(2500)
        await shot(rig, tag('system-merge-on'))
      }
      if (want('speedtest')) {
        await place(page, 'Networks')
        await page.getByRole('button', { name: /Test speed/ }).first().click()
        await page.waitForTimeout(1200)
        await shot(rig, tag('speedtest-results'))
        const runs = (await import('./demo')).speedTests(now).runs
        await send(rig, 'speedtest:live-changed', {
          runId: 'live1',
          scope: 'link',
          startedAt: now - 30_000,
          networkIds: ['en0', 'en7', 'en5'],
          networkId: 'en5',
          phase: 'download',
          fraction: 0.62,
          bytesPerSec: Math.round(31.6 * MB),
          peakBytesPerSec: Math.round(33.1 * MB),
          results: runs[0].links.slice(0, 2),
          share: {},
          pausedDownloads: 3
        })
        await page.waitForTimeout(2500)
        await shot(rig, tag('speedtest-live'))
        await send(rig, 'speedtest:live-changed', null)
        await page.waitForTimeout(600)
      }
      if (want('settings')) {
        await place(page, 'Settings')
        await shot(rig, tag('settings'))
        for (const section of ['Downloads', 'Browser extensions', 'Appearance']) {
          const item = page.getByRole('button', { name: new RegExp(`^${section}$`) }).last()
          if (await item.count()) {
            await item.click().catch(() => {})
            await page.waitForTimeout(800)
            await shot(rig, tag(`settings-${section.toLowerCase().replace(/ /g, '-')}`))
          }
        }
      }
    })
  })
}

const THEMES = [
  ['sandstone', 'light'],
  ['graphite', 'dark'],
  ['sage', 'light'],
  ['dusk', 'dark'],
  ['contrast', 'light'],
  ['porcelain', 'light'],
  ['sandstone', 'dark'],
  ['sage', 'dark']
] as const

test('themes', async () => {
  test.skip(!want('theme'))
  for (const [theme, mode] of THEMES) {
    await session({ theme, mode }, async (rig, now) => {
      await inject(rig, demoDownloads(rig.dest, now))
      await rig.page.waitForTimeout(1500)
      await shot(rig, `theme-${theme}-${mode}`)
    })
  }
})

for (const mode of ['dark', 'light'] as const) {
  test(`one lane, ${mode}`, async () => {
    test.skip(!want('one-lane'))
    await session({ mode }, async (rig, now) => {
      const { page } = rig
      const tag = (n: string) => `${n}-${mode}`
      // The problem: one network carries the download, two sit unused.

        await inject(rig, [
          httpDownload(
            {
              id: 'd-one',
              fileName: 'Final Cut Library – Studio Session.zip',
              url: 'https://media.example.org/archive/studio-session.zip',
              totalBytes: 24_800 * MB,
              fraction: 0.08,
              speeds: { en0: 16.9 * MB },
              startedSecondsAgo: 120,
              seed: 3,
              destinationDir: rig.dest
            },
            now
          )
        ])
        await page.waitForTimeout(1500)
        await shot(rig, tag('one-lane'))
        await select(page, 'Final Cut Library – Studio Session.zip')
        await shot(rig, tag('one-lane-detail'))
        await page.keyboard.press('Escape')
          })
  })
}
