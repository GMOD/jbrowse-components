import { createCanvas, loadImage } from '@napi-rs/canvas'

import {
  paintRingsSvg,
  renderRingBodies,
  undrawnRingTracks,
} from './ringSvg.tsx'

import type { RingDisplay } from './ringHost.ts'
import type { ReactElement } from 'react'

const createNodeCanvas = createCanvas as unknown as (
  width: number,
  height: number,
) => HTMLCanvasElement
const decodeSvg = async (markup: string) =>
  (await loadImage(Buffer.from(markup))) as unknown as CanvasImageSource

const display: RingDisplay = {
  id: 'ring',
  height: 50,
  configuredHeight: 50,
  canvasDrawn: true,
  paintCount: 1,
  painted: true,
  renderNow() {},
  setHostHeight() {},
  RenderingComponent: () => null,
}

// A gated display's export is its "Region too large" box, which the warp bent
// into an opaque grey annulus where the screen shows the status line alone.
test('a ring that settled too large exports no body, and one whose on-screen paint failed still does', async () => {
  const phased = (displayPhase: string) => ({
    ...display,
    id: displayPhase,
    displayPhase,
    renderSvg: async () => <rect data-phase={displayPhase} />,
  })
  const bodies = await renderRingBodies(
    ['ready', 'tooLarge', 'renderError', 'loading'].map(phased),
    {},
    undefined,
  )
  expect(bodies.map(b => b.display.id)).toEqual([
    'ready',
    'renderError',
    'loading',
  ])
})

test('of the rings without a strip, only a too-large one is named', () => {
  const track = (displayPhase: string) => ({
    name: displayPhase,
    displays: [{ ...display, id: displayPhase, displayPhase }],
  })
  const [drawn, ...rest] = ['renderError', 'tooLarge', 'unexported'].map(track)
  const { undrawn, tooLarge } = undrawnRingTracks(
    [drawn!, ...rest],
    [{ display: drawn!.displays[0]!, body: null }],
  )
  expect(undrawn.map(t => t.name)).toEqual(['tooLarge', 'unexported'])
  expect(tooLarge.map(t => t.name)).toEqual(['tooLarge'])
})

test('an exported ring draws a translucent strip at its own alpha, inside its annulus only', async () => {
  const width = 2 * Math.PI * 200
  const image = (await paintRingsSvg(
    { rings: [{ display, innerPx: 150, outerPx: 200 }], width },
    [
      {
        display,
        body: (
          <rect width={width} height={50} fill="#0000ff" fillOpacity={0.5} />
        ),
      },
    ],
    { createCanvas: createNodeCanvas, decodeSvg },
    undefined,
    {
      width: 500,
      height: 500,
      centerX: 250,
      centerY: 250,
      offsetRadians: 0.3,
    },
  )) as ReactElement<{ xlinkHref: string }>
  const png = await loadImage(image.props.xlinkHref)
  const ctx = createCanvas(png.width, png.height).getContext('2d')
  ctx.drawImage(png, 0, 0)
  const { data, width: w } = ctx.getImageData(0, 0, png.width, png.height)
  const scale = w / 500
  const alphas = { inside: new Set<number>(), outside: new Set<number>() }
  for (let y = 0; y < png.height; y += 3) {
    for (let x = 0; x < w; x += 3) {
      const r = Math.hypot(x + 0.5 - 250 * scale, y + 0.5 - 250 * scale) / scale
      const alpha = data[(y * w + x) * 4 + 3]!
      if (r > 151 && r < 199) {
        alphas.inside.add(alpha)
      } else if (r < 149 || r > 201) {
        alphas.outside.add(alpha)
      }
    }
  }
  expect([...alphas.inside].every(a => Math.abs(a - 128) <= 1)).toBe(true)
  expect([...alphas.outside]).toEqual([0])
})
