import { SvgThemeProviders } from '@jbrowse/core/svg/SvgThemeProviders'
import { exportFontFamily } from '@jbrowse/core/svg/constants'
import { serializeSvg } from '@jbrowse/core/svg/serializeSvg'
import { awaitSvgRenders } from '@jbrowse/core/svg/svgReady'
import {
  createSvgRasterCanvas,
  svgRasterDataUrl,
} from '@jbrowse/core/util/createSvgRasterCanvas'

import { ringTooLarge } from './RingStatus.tsx'
import { warpRing } from './warpRing.ts'

import type { ExportSvgOptions } from '../CircularView/model.ts'
import type { RingDisplay, RingHostModel } from './ringHost.ts'
import type { SvgRasterCanvasOpts } from '@jbrowse/core/util/createSvgRasterCanvas'
import type { ThemeOptions } from '@mui/material'
import type { ReactNode } from 'react'

// The rings' raster holds an ImageData of the same size beside its canvas, so
// it takes a smaller budget than other export layers. A fully zoomed view's
// 10,000 CSS px figure costs 512 MiB under it; the default would cost 2 GiB.
const RING_RASTER_AREA_PX = 8192 * 8192

interface RingSvgDisplay extends RingDisplay {
  renderSvg: (
    opts: ExportSvgOptions & {
      theme?: ThemeOptions
      rasterizeLayers?: boolean
      plotOnly?: boolean
    },
  ) => Promise<ReactNode>
}

function exportsSvg(display: RingDisplay): display is RingSvgDisplay {
  return 'renderSvg' in display
}

export interface RingBody {
  display: RingDisplay
  body: ReactNode
}

/**
 * Whether an SVG strip can be decoded into pixels to warp: through the
 * export's own `decodeSvg`, or the environment's `Image`. Node has no `Image`,
 * and jsdom's has no `decode`.
 */
export function canRasterizeRings(opts: SvgRasterCanvasOpts) {
  return (
    opts.decodeSvg !== undefined ||
    (typeof Image !== 'undefined' && 'decode' in Image.prototype)
  )
}

async function decodeSvg(markup: string, opts: SvgRasterCanvasOpts) {
  if (opts.decodeSvg) {
    return opts.decodeSvg(markup)
  }
  const img = new Image()
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`
  await img.decode()
  return img
}

async function rasterize(
  markup: string,
  width: number,
  height: number,
  opts: SvgRasterCanvasOpts,
) {
  const img = await decodeSvg(markup, opts)
  const { canvas, ctx } = createSvgRasterCanvas(width, height, opts)
  ctx.drawImage(img, 0, 0, width, height)
  return ctx.getImageData(0, 0, canvas.width, canvas.height)
}

/**
 * Every ring display's own SVG export, plot only. The first half of a ring
 * export, and the only half that waits on data, so the view fans it out beside
 * its chord renders and reads the figure geometry after both. A display that
 * settled too large is left out, since its export is a message box the warp
 * would bend into an opaque annulus; the view names it to the user. One whose
 * on-screen paint failed still exports, through its own Canvas2D path.
 */
export async function renderRingBodies(
  ringDisplays: readonly RingDisplay[],
  opts: ExportSvgOptions,
  theme: ThemeOptions | undefined,
) {
  const bodies = await awaitSvgRenders(
    ringDisplays.filter(exportsSvg).map(async display => ({
      display,
      body: await display.renderSvg({
        ...opts,
        theme,
        rasterizeLayers: opts.decodeSvg === undefined,
        plotOnly: true,
      }),
    })),
  )
  return bodies.filter(({ display }) => !ringTooLarge(display))
}

export const RING_TOO_LARGE_REASON =
  'Too much data to draw as a ring: force load the track or show fewer chromosomes, then export again.'

/**
 * The ring tracks an export has no strip for: their axes and key rows go with
 * them, and the too-large ones are named to the user, so the figure has no
 * unexplained empty annulus.
 */
export function undrawnRingTracks<T extends { displays: readonly object[] }>(
  ringTracks: readonly T[],
  bodies: readonly RingBody[],
) {
  const drawn = new Set<object | undefined>(bodies.map(b => b.display))
  const undrawn = ringTracks.filter(t => !drawn.has(t.displays[0]))
  return {
    undrawn,
    tooLarge: undrawn.filter(t => t.displays.some(ringTooLarge)),
  }
}

/**
 * The rings of an export, as one raster: each body is rendered for its strip,
 * rasterized, and warped into its annulus by `warpRing` — the resampling the
 * screen's ring pass runs per fragment. An SVG has no polar transform, so the
 * alternative was re-tessellating every path of every display; the raster is
 * what the screen drew, and costs no display a line.
 *
 * The annuli and strip sizes are read here, after the bodies' waits, since a
 * display that grows to its data only reaches its height once they resolve.
 */
export async function paintRingsSvg(
  host: Pick<RingHostModel, 'rings' | 'width'>,
  bodies: RingBody[],
  opts: ExportSvgOptions & SvgRasterCanvasOpts,
  theme: ThemeOptions | undefined,
  figure: {
    width: number
    height: number
    centerX: number
    centerY: number
    offsetRadians: number
  },
) {
  const { rings, width } = host
  const drawn = rings.flatMap(ring => {
    const found = bodies.find(b => b.display === ring.display)
    return found ? [{ ring, body: found.body }] : []
  })
  if (drawn.length === 0) {
    return null
  }
  const { canvas, ctx } = createSvgRasterCanvas(
    figure.width,
    figure.height,
    opts,
    RING_RASTER_AREA_PX,
  )
  const scale = canvas.width / figure.width
  const pixels = ctx.createImageData(canvas.width, canvas.height)
  for (const { ring, body } of drawn) {
    const { height } = ring.display
    const markup = serializeSvg(
      <SvgThemeProviders theme={theme}>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          xmlnsXlink="http://www.w3.org/1999/xlink"
          width={width}
          height={height}
          fontFamily={exportFontFamily(opts.fontFamily)}
        >
          {body}
        </svg>
      </SvgThemeProviders>,
    )
    warpRing(pixels, await rasterize(markup, width, height, opts), {
      centerX: figure.centerX * scale,
      centerY: figure.centerY * scale,
      innerPx: ring.innerPx * scale,
      outerPx: ring.outerPx * scale,
      offsetRadians: figure.offsetRadians,
    })
  }
  ctx.putImageData(pixels, 0, 0)
  return (
    <image
      width={figure.width}
      height={figure.height}
      xlinkHref={svgRasterDataUrl(canvas)}
    />
  )
}
