/* eslint-disable react-refresh/only-export-components */
import { useExportFontFamily } from '@jbrowse/core/svg/constants'
import { usePalette } from '@jbrowse/core/ui/PaletteContext'
import { PaintLayer } from '@jbrowse/core/util/paintLayer'
import { GroupLabelBoxes } from '@jbrowse/display-kit/GroupLabelBox'
import MarkSvgLayer from '@jbrowse/display-kit/MarkSvgLayer'
import { renderDisplaySvg } from '@jbrowse/display-kit/renderDisplaySvg'

import { GENE_BAR_COLOR } from '../RenderFeatureDataRPC/constants.ts'
import { shouldRenderPeptideText } from '../RenderFeatureDataRPC/zoomThresholds.ts'
import { labelColors } from './components/labelColors.ts'
import {
  exactCullBand,
  forEachFittedLabel,
  placeGeneBars,
  viewportBand,
} from './components/labelPositioning.ts'
import { paintLabels } from './components/paintLabels.ts'
import { drawPeptidesForRegions } from './components/peptidePositioning.ts'
import { resolveMapColors } from './components/resolveRegionColors.ts'
import { BASIC_FEATURE_MARKS } from './marks/basicFeatureMarks.ts'

import type { FieldPalette } from '../RenderFeatureDataRPC/colorClasses.ts'
import type { FeatureDataResult } from '../RenderFeatureDataRPC/rpcTypes.ts'
import type { RenderState } from './components/featureRenderingBackendTypes.ts'
import type { LabelPlacementContext } from './components/labelPositioning.ts'
import type { FeatureGroupSection } from './facet.ts'
import type { HighlightRect } from '@jbrowse/display-kit/highlightHost'
import type {
  LgvSvgBodyProps,
  LgvSvgExportable,
} from '@jbrowse/display-kit/renderDisplaySvg'
import type { ExportSvgDisplayOptions } from '@jbrowse/display-kit/types'

export interface RenderSvgModel extends LgvSvgExportable {
  laidOutDataMap: ReadonlyMap<number, FeatureDataResult>
  fieldPalette: FieldPalette | undefined
  renderState: RenderState
  // Drawn by the shell, over this body — not here. Declared so the export's
  // model still names every guide the figure carries.
  pinnedInk: HighlightRect[]
  renderedLabels: LabelPlacementContext
  showsGroupLabels: boolean
  groupSections: FeatureGroupSection[]
}

export async function renderSvg(
  model: RenderSvgModel,
  opts?: ExportSvgDisplayOptions,
): Promise<React.ReactNode> {
  return renderDisplaySvg(model, opts, FeaturesSvgBody)
}

function FeaturesSvgBody({
  model,
  view,
  height,
  canvasWidth,
  renderBlocks,
  overlays,
  opts,
}: LgvSvgBodyProps<RenderSvgModel>) {
  const palette = usePalette()
  const fontFamily = useExportFontFamily()
  const visibleBlocks = view.visibleBlocks
  // Anchors the chips to the content edge; non-zero only when scrolled
  // before the genome start.
  const contentLeft = Math.max(-view.offsetPx, 0)
  const renderPeptidesFlag = shouldRenderPeptideText(view.bpPerPx)
  // The screen's render state, scroll included, so a scrolled track exports
  // what is on screen.
  const { renderState } = model
  const { scrollY } = renderState
  const { fontSize } = model.renderedLabels
  const labelContext = { ...model.renderedLabels, colors: labelColors(palette) }
  const dataMap = resolveMapColors(
    model.laidOutDataMap,
    palette,
    model.fieldPalette,
  )
  const labelBand = exactCullBand(scrollY, height, fontSize)
  const peptideBand = viewportBand(scrollY, height)
  const labelEdges = { right: canvasWidth, bottom: scrollY + height }

  return (
    <>
      <MarkSvgLayer
        marks={BASIC_FEATURE_MARKS}
        regions={dataMap}
        blocks={renderBlocks}
        state={renderState}
        width={canvasWidth}
        height={height}
        opts={opts}
      />
      {/* The two overlays the app canvas never paints — the floating labels (a
        DOM layer on screen) and the peptide letters (their own canvas) — baked
        in here in the on-screen stacking order, peptides over labels. One layer
        rather than two because the order within a layer already gives that, and
        because `opts` is deliberately withheld: both stay vector even when
        `rasterizeLayers` is on, so exported text stays crisp. The pinned
        highlight is no longer here: `renderDisplaySvg` draws it off `pinnedInk`,
        over this layer, as the chrome draws it over the labels on screen. */}
      {overlays ? (
        <PaintLayer
          width={canvasWidth}
          height={height}
          paint={ctx => {
            // Labels and peptides are laid out in absolute track px, so the
            // layer shifts up by scrollY.
            ctx.translate(0, -scrollY)
            ctx.fillStyle = GENE_BAR_COLOR
            for (const bar of placeGeneBars(
              visibleBlocks,
              model.laidOutDataMap,
              model.renderedLabels,
              labelBand,
            )) {
              ctx.fillRect(bar.left, bar.top, bar.width, bar.height)
            }
            forEachFittedLabel(
              visibleBlocks,
              model.laidOutDataMap,
              labelContext,
              labelEdges,
              fontFamily,
              labels => {
                paintLabels(ctx, labels, fontSize, fontFamily)
              },
              labelBand,
            )
            // Peptides need no cross-region dedup, unlike labels: codons
            // straddling a boundary overstrike identically.
            if (renderPeptidesFlag) {
              drawPeptidesForRegions(
                ctx,
                model.laidOutDataMap,
                visibleBlocks,
                peptideBand,
              )
            }
          }}
        />
      ) : null}
      {/* Last, so a section's name sits over the rows it labels, the twin of
        the on-screen GroupLabelsLayer. */}
      {overlays && model.showsGroupLabels ? (
        <GroupLabelBoxes
          sections={model.groupSections.map(section => ({
            ...section,
            top: section.top - scrollY,
          }))}
          left={contentLeft}
          width={canvasWidth}
          canvasHeight={height}
        />
      ) : null}
    </>
  )
}
