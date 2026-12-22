import { awaitViewInitialized } from '@jbrowse/core/svg/svgReady'
import { notifySkippedSvgTracks } from '@jbrowse/core/svg/trackNames'
import { getSession } from '@jbrowse/core/util'

import { CytobandOverview } from './SVGHeader.tsx'
import SVGHighlightsOverlay from './SVGHighlightsOverlay.tsx'
import { lgvSvgDocument } from './lgvSvgDocument.tsx'
import { renderViewTracks } from './renderViewTracks.ts'
import { lgvSvgLayoutOptions, sessionTrackRows } from './util.ts'

import type { LinearGenomeViewModel } from '../index.ts'
import type { ExportSvgOptions } from '../types.ts'

type LGV = LinearGenomeViewModel

export async function renderToSvg(model: LGV, opts: ExportSvgOptions) {
  await awaitViewInitialized(model)
  if (!model.hasDisplayedRegions) {
    throw new Error('Cannot export: no regions are displayed')
  }
  const { fontSize, textHeight, trackLabels } = lgvSvgLayoutOptions(opts)
  const session = getSession(model)
  const theme = session.getActiveThemeOptions?.(opts.themeName)

  const { displayResults, tracksHeight, legendWidth, skippedTracks } =
    await renderViewTracks({
      view: model,
      opts: { ...opts, fontSize },
      theme,
      textHeight,
      trackLabels,
    })
  if (opts.announceSkipped !== false) {
    notifySkippedSvgTracks(session, skippedTracks)
  }

  // read after the displays' waits, so reserved and drawn header agree
  return lgvSvgDocument({
    view: model,
    rows: sessionTrackRows(displayResults, session),
    tracksHeight,
    legendWidth,
    theme,
    opts,
    cytobands: model.effectiveShowCytobands
      ? y => <CytobandOverview model={model} y={y} />
      : undefined,
    highlights: gaps => (
      <SVGHighlightsOverlay
        model={model}
        tracksHeight={tracksHeight}
        gaps={gaps}
      />
    ),
  })
}
