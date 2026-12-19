/* eslint-disable no-console */
// Frame pacing of the T2T apes multi-way tour's session under a pan and a
// ctrl+wheel zoom, measured in the page with rAF.
//   node website/scripts/probe-apes-fps.ts [--headless]
import { delay } from '@jbrowse/browser-test-utils'

import { specUrl, withHarness } from './dev-harness.ts'
import { trustCapturePlugins } from './screenshot-page.ts'
import { pinRenderer, waitForReady } from './screenshot-ready.ts'
import { syntenyVideoFixtures } from './specs/synteny.ts'

const headless = process.argv.includes('--headless')
const url = specUrl(
  { mode: 'url', name: 'apes', url: syntenyVideoFixtures.apesPan },
  3555,
)

await withHarness(
  {
    port: 3555,
    headless,
    viewport: { width: 1920, height: 870 },
    protocolTimeout: 300000,
  },
  async ({ page }) => {
    await trustCapturePlugins(page)
    await page.goto(pinRenderer(url), {
      waitUntil: 'networkidle0',
      timeout: 240000,
    })
    await waitForReady(page, {
      mode: 'url',
      name: 'apes',
      url: syntenyVideoFixtures.apesPan,
      readyTimeout: 240000,
    })
    await delay(5000)
    const renderer = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2')
      const ext = gl?.getExtension('WEBGL_debug_renderer_info')
      return ext ? gl!.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'none'
    })
    console.log('renderer', renderer)
    const box = (await (
      await page.$('[data-testid="multiway-synteny-display"]')
    )?.boundingBox()) ?? { x: 0, y: 200, width: 1900, height: 500 }
    const start = () =>
      page.evaluate(() => {
        const w = window as unknown as { __f: number[]; __on: boolean }
        w.__f = []
        w.__on = true
        const tick = (t: number) => {
          if (w.__on) {
            w.__f.push(t)
            requestAnimationFrame(tick)
          }
        }
        requestAnimationFrame(tick)
      })
    const stop = async (label: string) => {
      const f = await page.evaluate(() => {
        const w = window as unknown as { __f: number[]; __on: boolean }
        w.__on = false
        return w.__f
      })
      const gaps = f
        .slice(1)
        .map((t, i) => t - f[i]!)
        .sort((a, b) => a - b)
      const q = (p: number) =>
        gaps[Math.floor(p * (gaps.length - 1))]!.toFixed(1)
      const span = f.at(-1)! - f[0]!
      console.log(
        `${label}: ${gaps.length} frames in ${span.toFixed(0)} ms = ${((gaps.length * 1000) / span).toFixed(1)} fps; gap p50 ${q(0.5)} p90 ${q(0.9)} max ${q(1)}; >50ms: ${gaps.filter(g => g > 50).length}`,
      )
    }
    const client = await page.createCDPSession()
    let frames: number[] = []
    client.on('Page.screencastFrame', e => {
      frames.push(e.metadata.timestamp ?? 0)
      void client.send('Page.screencastFrameAck', { sessionId: e.sessionId })
    })
    const fmt = (process.env.FMT ?? 'jpeg') as 'jpeg' | 'png'
    await client.send('Page.startScreencast', { format: fmt, quality: 90 })
    const report = (label: string) => {
      const f = frames.filter(Boolean)
      const span = f.at(-1)! - f[0]!
      console.log(
        `  screencast ${fmt} ${label}: ${f.length} frames in ${span.toFixed(2)} s = ${(f.length / span).toFixed(1)} fps`,
      )
      frames = []
    }
    const y = box.y + 20
    const x0 = box.x + box.width * 0.7
    // pan: 60 steps of 10px at 16ms
    await start()
    await page.mouse.move(x0, y)
    await page.mouse.down()
    for (let i = 0; i < 60; i++) {
      await page.mouse.move(x0 - i * 10, y)
      await delay(16)
    }
    await page.mouse.up()
    await stop('pan')
    report('pan')
    await delay(8000)
    frames = []
    await start()
    await page.mouse.move(box.x + box.width / 2, y)
    await page.keyboard.down('Control')
    for (let i = 0; i < 40; i++) {
      await page.mouse.wheel({ deltaY: -10 })
      await delay(16)
    }
    await page.keyboard.up('Control')
    await stop('zoom in')
    report('zoom in')
    await delay(8000)
    frames = []
    await start()
    await page.keyboard.down('Control')
    for (let i = 0; i < 40; i++) {
      await page.mouse.wheel({ deltaY: 10 })
      await delay(16)
    }
    await page.keyboard.up('Control')
    await stop('zoom out')
    report('zoom out')
  },
)
