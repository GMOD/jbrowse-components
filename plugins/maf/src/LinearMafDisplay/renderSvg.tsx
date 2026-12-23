/* eslint-disable react-refresh/only-export-components */
import React from 'react'

import { SvgClipRect } from '@jbrowse/core/svg/SvgExport'
import { svgNodeId } from '@jbrowse/core/svg/svgId'
import { usePalette } from '@jbrowse/core/ui/PaletteContext'
import MarkSvgLayer from '@jbrowse/display-kit/MarkSvgLayer'
import {
  exportedY,
  renderDisplaySvg,
} from '@jbrowse/display-kit/renderDisplaySvg'
import { SvgTreeSidebar } from '@jbrowse/tree-sidebar'

import { mafCoverageBandColors } from '../LinearMafRenderer/coverageBandColors.ts'
import {
  MAF_CONSERVATION_MARK,
  MAF_COVERAGE_MARKS,
  MAF_ROWS_MARKS,
  mafInsertionParams,
} from '../LinearMafRenderer/mafMarks.ts'
import {
  getMafOverlayTheme,
  paintMafRowOverlays,
} from '../LinearMafRenderer/rendering/rowOverlays.ts'
import { SvgMafBandLabels } from './components/MafBandLabels.tsx'
import { cullMafRows, encodeMafRows } from './encodeMafRows.ts'

import type {
  MafGPURenderState,
  MafRegionData,
} from '../LinearMafRenderer/mafRenderingBackendTypes.ts'
import type { MafRowOverlays } from '../LinearMafRenderer/rendering/rowOverlays.ts'
import type { MafColorPalette } from '../LinearMafRenderer/util.ts'
import type { MafRowsEncodeProps, MafRowsSource } from './encodeMafRows.ts'
import type { MafTopBands } from './mafTopBands.ts'
import type { CoverageBandState } from '@jbrowse/alignments-core'
import type {
  LgvSvgBodyProps,
  LgvSvgExportable,
} from '@jbrowse/display-kit/renderDisplaySvg'
import type { ExportSvgDisplayOptions } from '@jbrowse/display-kit/types'
import type { SvgSidebarProps } from '@jbrowse/tree-sidebar'

interface MafSvgModel extends LgvSvgExportable {
  topBands: Pick<MafTopBands, 'rects'>
  rowsTopOffset: number
  rowsHeight: number
  renderState: MafGPURenderState
  rowsEncodePropsIn: (colorPalette: MafColorPalette) => MafRowsEncodeProps
  rowsSources: ReadonlyMap<number, MafRowsSource>
  detailOnScreen: ReadonlyMap<number, MafRegionData>
  coverageBandState: CoverageBandState

  // read by paintMafRowOverlays
  visibleEmptyLines: MafRowOverlays['emptyLines']
  visibleFrames: MafRowOverlays['frames']
  visibleDeletions: MafRowOverlays['deletions']
  visibleLabels: MafRowOverlays['labels']
  visibleCodonGlyphs: MafRowOverlays['codonGlyphs']
  visibleInversions: MafRowOverlays['inversions']

  svgSidebar: SvgSidebarProps
  bandLabels: { text: string; top: number }[]
}

export async function renderSvg(
  model: MafSvgModel,
  opts: ExportSvgDisplayOptions,
): Promise<React.ReactNode> {
  return renderDisplaySvg(model, opts, MafSvgBody)
}

function MafSvgBody({
  model,
  view,
  canvasWidth: width,
  renderBlocks,
  overlays,
  opts,
}: LgvSvgBodyProps<MafSvgModel>) {
  const palette = usePalette()
  const { rowsHeight, topBands, rowsTopOffset } = model
  const { coverage, conservation } = topBands.rects
  const theme = getMafOverlayTheme(palette)
  const colorPalette = theme.colors
  // Each band paints into its own layer translated to its origin, so the rows
  // painter sees offset 0.
  const svgState = {
    ...model.renderState,
    rowsTop: 0,
    rowsHeight,
  }
  const encodeProps = model.rowsEncodePropsIn(colorPalette)
  const svgRows = new Map(
    [...model.rowsSources].map(([idx, source]) => [
      idx,
      cullMafRows(
        encodeMafRows(source, encodeProps),
        renderBlocks.filter(b => b.displayedRegionIndex === idx),
        width,
      ),
    ]),
  )
  return (
    <>
      {coverage.height > 0 ? (
        <g transform={`translate(0, ${coverage.top})`}>
          <MarkSvgLayer
            marks={MAF_COVERAGE_MARKS}
            regions={model.detailOnScreen}
            blocks={renderBlocks}
            state={{
              ...svgState,
              coverage: {
                ...model.coverageBandState,
                top: 0,
                colors: mafCoverageBandColors(palette),
              },
            }}
            width={width}
            height={coverage.height}
            opts={opts}
          />
        </g>
      ) : null}
      {conservation.height > 0 ? (
        <g transform={`translate(0, ${conservation.top})`}>
          <MarkSvgLayer
            marks={[MAF_CONSERVATION_MARK]}
            regions={svgRows}
            blocks={renderBlocks}
            state={{
              ...svgState,
              conservation: { ...model.renderState.conservation, top: 0 },
            }}
            width={width}
            height={conservation.height}
            opts={opts}
          />
        </g>
      ) : null}
      <g transform={`translate(0, ${exportedY(model, rowsTopOffset)})`}>
        {/* The row painters cull by row, not by pixel, so a band floored past
            its row overhangs the box; on screen its canvas clips it, and a
            vector layer has no canvas edge to do that. */}
        <SvgClipRect
          id={`maf-rows-${svgNodeId(model)}`}
          width={width}
          height={rowsHeight}
        >
          <MarkSvgLayer
            marks={MAF_ROWS_MARKS}
            regions={svgRows}
            blocks={renderBlocks}
            state={svgState}
            width={width}
            height={rowsHeight}
            opts={opts}
            paint={(ctx, framed) => {
              // the overlay canvases the screen stacks over the rows canvas
              if (!overlays) {
                return
              }
              paintMafRowOverlays(
                ctx,
                {
                  emptyLines: model.visibleEmptyLines,
                  frames: model.visibleFrames,
                  insertions: {
                    blocks: renderBlocks,
                    channelsOf: block =>
                      svgRows.get(block.displayedRegionIndex)?.insertions,
                    frame: framed,
                    params: mafInsertionParams(framed),
                  },
                  deletions: model.visibleDeletions,
                  labels: model.visibleLabels,
                  codonGlyphs: model.visibleCodonGlyphs,
                  inversions: model.visibleInversions,
                },
                theme,
              )
            }}
          />
        </SvgClipRect>
        {overlays ? (
          <SvgTreeSidebar
            sidebar={model.svgSidebar}
            text={opts}
            availableHeight={rowsHeight}
            clipId={svgNodeId(model)}
          />
        ) : null}
      </g>
      {/* The same titles the display shows on screen (`MafBandLabels`), and for
        the same reason: with both bands drawn they are told apart only by
        their Y-axis units, and an exported figure can't be hovered. */}
      {overlays ? (
        <SvgMafBandLabels
          labels={model.bandLabels}
          contentLeft={Math.max(-view.offsetPx, 0)}
        />
      ) : null}
    </>
  )
}
