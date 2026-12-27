import { Fragment } from 'react'

import { SvgClipRect } from '@jbrowse/core/svg/SvgExport'
import { exportFontFamily } from '@jbrowse/core/svg/constants'
import { svgNodeId } from '@jbrowse/core/svg/svgId'
import {
  awaitSvgRenders,
  awaitViewInitialized,
} from '@jbrowse/core/svg/svgReady'
import { notifySkippedSvgTracks } from '@jbrowse/core/svg/trackNames'
import { wrapSvgExport } from '@jbrowse/core/svg/wrapSvgExport'
import { usePalette } from '@jbrowse/core/ui/PaletteContext'
import SvgColorLegend, {
  svgColorLegendWidth,
} from '@jbrowse/core/ui/SvgColorLegend'
import { legendEntries } from '@jbrowse/core/ui/legendSpec'
import { resolveStyleTheme } from '@jbrowse/core/ui/styleTheme'
import { getSession, radToDeg } from '@jbrowse/core/util'

import { ExportChordRadiusContext } from '../../chords/exportChordRadius.ts'
import { RingAxes } from '../../rings/RingAxes.tsx'
import { RingOverlay } from '../../rings/RingOverlay.tsx'
import { calloutReachPx, ringCallouts } from '../../rings/ringCallouts.ts'
import { chordRadiusInside, layoutRings } from '../../rings/ringHost.ts'
import {
  RING_TOO_LARGE_REASON,
  canRasterizeRings,
  paintRingsSvg,
  renderRingBodies,
  undrawnRingTracks,
} from '../../rings/ringSvg.tsx'
import { Rulers } from '../components/Ruler.tsx'
import { isCutOff } from '../onScreen.ts'
import { figureGutterPx } from '../rulerLabels.ts'

import type { CircularViewModel, ExportSvgOptions } from '../model.ts'
import type { DisplayModel } from '@jbrowse/core/pluggableElementTypes/models'
import type { JBrowsePalette } from '@jbrowse/core/ui/palette'
import type { ExportSvgDisplayOptions } from '@jbrowse/display-kit/types'
import type { ThemeOptions } from '@mui/material'
import type { ReactNode } from 'react'

const KEY_GAP_PX = 10

function keyEntries(
  model: CircularViewModel,
  palette: JBrowsePalette,
  undrawnIds: readonly string[],
) {
  return model.showLegend
    ? legendEntries(model.legendSpecIn(palette, undrawnIds))
    : []
}

/**
 * Px the export widens its figure by for the key beside it: 0 with no
 * key, so a figure without one has no empty strip.
 */
export function circularKeyGutterPx(
  model: CircularViewModel,
  theme: ThemeOptions | undefined,
  undrawnIds: readonly string[],
  figureWidth: number,
  fontFamily: string | undefined,
) {
  const { palette } = resolveStyleTheme({ configTheme: theme })
  const width = svgColorLegendWidth(
    keyEntries(model, palette, undrawnIds),
    figureWidth,
    fontFamily,
  )
  return width > 0 ? width + KEY_GAP_PX : 0
}

/** The key, in the gutter right of the figure. */
export function SvgCircularLegend({
  model,
  width,
  height,
  undrawnIds = [],
}: {
  model: CircularViewModel
  width: number
  height: number
  undrawnIds?: readonly string[]
}) {
  const palette = usePalette()
  return (
    <SvgColorLegend
      entries={keyEntries(model, palette, undrawnIds)}
      canvasWidth={width}
      x={width + KEY_GAP_PX}
      maxHeight={height}
      testid="color-legend"
      idPrefix={`legend-${svgNodeId(model)}`}
    />
  )
}

type Track = CircularViewModel['tracks'][number]

// a chord display and a ring's linear display each may draw itself to SVG
type SvgDisplay = DisplayModel & {
  renderSvg?: (opts: ExportSvgDisplayOptions) => Promise<ReactNode>
}

function drawsSvg(
  display: SvgDisplay | undefined,
): display is SvgDisplay & Required<Pick<SvgDisplay, 'renderSvg'>> {
  return !!display?.renderSvg
}

function svgDisplayOf(track: Track) {
  const display: SvgDisplay | undefined = track.displays[0]
  return drawsSvg(display) ? display : undefined
}

export async function renderToSvg(
  model: CircularViewModel,
  opts: ExportSvgOptions,
) {
  await awaitViewInitialized(model)
  if (!model.displayedRegions.length) {
    throw new Error('Cannot export: no regions are displayed')
  }
  const { themeName, fontFamily, Wrapper } = opts
  const session = getSession(model)
  const theme = session.getActiveThemeOptions(themeName)

  // a display with no renderSvg is skipped and named; a ring's export is
  // warped by paintRingsSvg instead
  const { ringHost } = model
  const isRing = (t: Track) => {
    const display = t.displays[0]
    return !!display && model.isRingDisplay(display)
  }
  const exportable = model.tracks.flatMap(t => {
    const display = svgDisplayOf(t)
    return display && !isRing(t) ? [{ id: t.id, display }] : []
  })
  const ringsDrawable = canRasterizeRings(opts)
  if (opts.announceSkipped !== false) {
    notifySkippedSvgTracks(
      session,
      model.tracks.filter(t => !svgDisplayOf(t)),
    )
    if (!ringsDrawable) {
      notifySkippedSvgTracks(
        session,
        model.tracks.filter(t => svgDisplayOf(t) && isRing(t)),
        'Ring tracks are rasterized, and this environment cannot decode an image.',
      )
    }
  }

  // a track whose data won't load fails the export, named
  const [displayResults, ringBodies] = await awaitSvgRenders([
    awaitSvgRenders(
      exportable.map(async ({ id, display }) => ({
        id,
        result: await display.renderSvg({ ...opts, theme }),
      })),
    ),
    ringsDrawable ? renderRingBodies(model.ringDisplays, opts, theme) : [],
  ])

  const ringRows = undrawnRingTracks(model.tracks.filter(isRing), ringBodies)
  if (ringsDrawable && opts.announceSkipped !== false) {
    notifySkippedSvgTracks(session, ringRows.tooLarge, RING_TOO_LARGE_REASON)
  }
  const undrawnIds = [
    ...model.tracks.filter(t => !svgDisplayOf(t)),
    ...ringRows.undrawn,
  ].flatMap(t => t.displays.map(d => d.id))

  // read after the waits, since a zoom or rotation may land during them
  const {
    radiusPx,
    offsetRadians,
    staticSlices,
    namesFeaturesOutside,
    effectivePaddingPx: paddingPx,
    zoomBox,
  } = model

  // the screen keeps an undrawn ring's band for its status line
  const rings = layoutRings(
    ringBodies.map(b => b.display),
    radiusPx,
  )
  const chordRadiusPx = chordRadiusInside(rings, radiusPx)
  const exportRingHost = {
    rings,
    width: ringHost.width,
    stripRadiusPx: ringHost.stripRadiusPx,
  }

  // a circle a zoom cuts off exports as the screen shows it; a whole one grows
  // to its labels where the screen clips them
  const box =
    zoomBox && isCutOff(zoomBox, model.figureSize / 2 - 1) ? zoomBox : undefined
  const exportFont = exportFontFamily(fontFamily)
  const { stripRadiusPx } = exportRingHost
  const gutterPx = Math.max(
    paddingPx,
    figureGutterPx(model, exportFont),
    namesFeaturesOutside
      ? calloutReachPx(
          ringCallouts({ rings, radiusPx, stripRadiusPx, offsetRadians }),
          exportFont,
        ) - radiusPx
      : 0,
  )
  const wholePx = radiusPx + gutterPx
  const width = box?.canvasWidth ?? 2 * wholePx
  const height = box?.canvasHeight ?? 2 * wholePx
  const centerX = box?.centerX ?? wholePx
  const centerY = box?.centerY ?? wholePx
  const ringRaster = await paintRingsSvg(
    exportRingHost,
    ringBodies,
    opts,
    theme,
    { width, height, centerX, centerY, offsetRadians },
  )

  const figure = (
    <>
      {ringRaster}
      <g
        transform={`translate(${centerX},${centerY}) rotate(${radToDeg(offsetRadians)})`}
      >
        <Rulers model={model} box={box} />
        <RingAxes
          model={{ ringHost: exportRingHost, offsetRadians, staticSlices }}
          box={box}
        />
        <RingOverlay
          model={{
            id: model.id,
            offsetRadians,
            radiusPx,
            namesFeaturesOutside,
            ringHost: exportRingHost,
          }}
          exporting
        />
        <ExportChordRadiusContext value={chordRadiusPx}>
          {displayResults.map(({ id, result }) => (
            <Fragment key={id}>{result}</Fragment>
          ))}
        </ExportChordRadiusContext>
      </g>
    </>
  )

  return wrapSvgExport({
    theme,
    width:
      width + circularKeyGutterPx(model, theme, undrawnIds, width, fontFamily),
    height,
    margin: 0,
    fontFamily,
    Wrapper,
    children: (
      <>
        {box ? (
          <SvgClipRect
            id={`circle-${svgNodeId(model)}`}
            width={width}
            height={height}
          >
            {figure}
          </SvgClipRect>
        ) : (
          figure
        )}
        <SvgCircularLegend
          model={model}
          width={width}
          height={height}
          undrawnIds={undrawnIds}
        />
      </>
    ),
  })
}
