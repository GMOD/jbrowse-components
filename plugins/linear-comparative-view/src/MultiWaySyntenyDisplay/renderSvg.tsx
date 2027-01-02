import { svgNodeId } from '@jbrowse/core/svg/svgId'
import { usePalette } from '@jbrowse/core/ui/PaletteContext'
/* eslint-disable react-refresh/only-export-components */
import { abgrAlpha, abgrToHex } from '@jbrowse/core/util/colorBits'
import MarkSvgLayer from '@jbrowse/display-kit/MarkSvgLayer'
import { renderDisplaySvg } from '@jbrowse/display-kit/renderDisplaySvg'
import { SvgHaloText, TEXT_BASELINE_RATIO } from '@jbrowse/display-ui'
import { sharedBackendKey } from '@jbrowse/render-core/sharedBackendKey'
import { bandGroundColor, bandInk, bandPalette } from '@jbrowse/synteny-core'
import { SvgTreeSidebar } from '@jbrowse/tree-sidebar'

import { offscreenMateColors } from '../LinearSyntenyDisplay/drawOffscreenMates.ts'
import { SvgLaneHeaders } from './components/SvgLaneHeaders.tsx'
import { LABEL_FONT_SIZE } from './laneHeader.ts'
import { GENE_LABEL_FONT_PX, GENE_LABEL_HALO_PX } from './laneLabels.ts'
import {
  failedLoadText,
  moreLanesCount,
  unheldGutterText,
} from './laneSelection.ts'
import { MORE_LANES_NOTICE_PX } from './laneStack.ts'
import { KEY_FONT_PX, KEY_LINE_PX } from './legend.ts'
import { BANDS_KEY } from './multiwayGeometry.ts'
import { multiwayBlockBand, multiwayBlocks } from './multiwayMarks.ts'
import { unelectedMarkPaths } from './unelectedMatches.ts'

import type { MultiWaySyntenyDisplayModel } from './model.ts'
import type { LgvSvgBodyProps } from '@jbrowse/display-kit/renderDisplaySvg'
import type { ExportSvgDisplayOptions } from '@jbrowse/display-kit/types'

// @mui/icons-material WarningAmber, on its 24 px grid
const WARNING_AMBER_PATH =
  'M12 5.99 19.53 19H4.47zM12 2 1 21h22zM13 16h-2v2h2zm0-6h-2v5h2z'
const NOTICE_ICON_PX = KEY_FONT_PX + 2

// the export path's lazy boundary: the model reaches this through one import()
export async function renderMultiWaySvg(
  model: MultiWaySyntenyDisplayModel,
  opts?: ExportSvgDisplayOptions,
) {
  if (model.viewScale !== 1) {
    model.restampOrigin()
  }
  return renderDisplaySvg(model, opts, MultiWaySvgBody)
}

/**
 * The screen's cells with the bands at the export's width, the view's rather
 * than the track's, on the export theme's page, which need not be the
 * session's. `namedCells` holds no outline, which marks a click.
 */
export function exportCells(
  model: MultiWaySyntenyDisplayModel,
  width: number,
  page: string,
) {
  const cells = new Map(model.namedCells)
  cells.set(BANDS_KEY, model.bandCellOn(page, width))
  return new Map(
    [...cells].map(([key, cell]) => [sharedBackendKey(key), cell] as const),
  )
}

function MultiWaySvgBody({
  model,
  canvasWidth,
  opts,
}: LgvSvgBodyProps<MultiWaySyntenyDisplayModel>) {
  const palette = usePalette()
  const fontFamily = opts?.fontFamily || undefined
  // canvasWidth here too: the lane blocks span it
  const state = {
    ...model.renderState,
    canvasWidth,
    hoveredFeatureId: 0,
    clickedFeatureId: 0,
    laneMaps: new Map(),
  }
  const { viewMap } = state
  const ink = bandInk().text
  const halo = bandGroundColor()
  // drawn as the screen lays it out, less the key row's band above
  return (
    <g transform={`translate(0 ${-model.svgControlsStrip.height})`}>
      <MarkSvgLayer
        marks={model.markList}
        regions={exportCells(model, canvasWidth, palette.background.paper)}
        blocks={multiwayBlocks(state)}
        state={state}
        width={canvasWidth}
        height={model.height}
        opts={opts}
        blockBand={multiwayBlockBand}
      />
      {model.treeGutterPx > 0 ? (
        <SvgTreeSidebar
          sidebar={model.svgSidebar}
          text={opts}
          scrollTop={model.scrollTop}
          availableHeight={model.height}
          clipId={svgNodeId(model)}
        />
      ) : null}
      <g transform={`translate(0 ${-model.scrollTop})`}>
        {model.repeatNotice !== undefined && model.keyBandPx > 0 ? (
          <>
            <path
              data-testid="multiway-repeat-notice-icon"
              d={WARNING_AMBER_PATH}
              fill={bandPalette.warning.main}
              transform={`translate(4 ${(KEY_LINE_PX - NOTICE_ICON_PX) / 2}) scale(${NOTICE_ICON_PX / 24})`}
            />
            <SvgHaloText
              x={4 + NOTICE_ICON_PX + 3}
              y={
                (KEY_LINE_PX - KEY_FONT_PX) / 2 +
                KEY_FONT_PX * TEXT_BASELINE_RATIO
              }
              fontSize={KEY_FONT_PX}
              fill={ink}
              halo={halo}
              haloWidth={GENE_LABEL_HALO_PX * 2}
            >
              {model.repeatNotice}
            </SvgHaloText>
          </>
        ) : null}
        {unelectedMarkPaths(
          model.shownUnelectedLanes,
          canvasWidth,
          viewMap,
        ).map(({ assemblyName, top, d }) => (
          <path
            key={`unelected-${assemblyName}`}
            data-testid="multiway-unelected-marks"
            transform={`translate(0 ${top})`}
            fill={offscreenMateColors(halo).markColor}
            d={d}
          />
        ))}
        {model
          .offscreenEndBoxesOn(state, canvasWidth)
          .map(({ x, y, width, height, color, key }) => (
            <rect
              key={key}
              data-testid="multiway-offscreen-end"
              x={x}
              y={y}
              width={width}
              height={height}
              fill={abgrToHex(color)}
              fillOpacity={abgrAlpha(color) / 255}
            />
          ))}
        {[
          ...(model.noLanesNote ? [model.noLanesNote] : []),
          ...model.unheldGutters.map(({ y, labels }) => ({
            y,
            text: unheldGutterText(labels),
          })),
          ...model.failedGutters.map(({ y }) => ({
            y,
            text: failedLoadText('alignments'),
          })),
        ].map(({ y, text }) => (
          <SvgHaloText
            key={`note-${y}`}
            x={canvasWidth / 2}
            y={y - LABEL_FONT_SIZE / 2 + LABEL_FONT_SIZE * TEXT_BASELINE_RATIO}
            anchor="middle"
            fontSize={LABEL_FONT_SIZE}
            fontFamily={fontFamily}
            fill={bandPalette.text.secondary}
            halo={halo}
            haloWidth={GENE_LABEL_HALO_PX * 2}
          >
            {text}
          </SvgHaloText>
        ))}
        <SvgLaneHeaders
          rows={model.laneHeaderRows}
          failed={model.laneFetchErrors}
          width={canvasWidth}
          fontFamily={fontFamily}
        />
        {model.laneGeneLabels(fontFamily).map(label => (
          <SvgHaloText
            key={label.key}
            x={label.left + viewMap.offset}
            y={label.top + GENE_LABEL_FONT_PX * TEXT_BASELINE_RATIO}
            fontSize={GENE_LABEL_FONT_PX}
            fill={ink}
            halo={halo}
            haloWidth={GENE_LABEL_HALO_PX * 2}
          >
            {label.text}
          </SvgHaloText>
        ))}
        {model.laneStripNotes.map(({ key, text, top, fontSize }) => (
          <SvgHaloText
            key={`strip-${key}`}
            x={model.treeGutterPx + 4}
            y={top + fontSize * TEXT_BASELINE_RATIO}
            fontSize={fontSize}
            fill={bandPalette.text.secondary}
            halo={halo}
            haloWidth={GENE_LABEL_HALO_PX * 2}
          >
            {text}
          </SvgHaloText>
        ))}
      </g>
      {model.lanesPastCapacity > 0 ? (
        <g data-testid="multiway-more-lanes">
          <SvgHaloText
            x={canvasWidth - 4}
            y={
              model.height -
              (MORE_LANES_NOTICE_PX - GENE_LABEL_FONT_PX) / 2 -
              GENE_LABEL_FONT_PX * (1 - TEXT_BASELINE_RATIO)
            }
            anchor="end"
            fontSize={GENE_LABEL_FONT_PX}
            fontFamily={fontFamily}
            fill={ink}
            halo={halo}
            haloWidth={GENE_LABEL_HALO_PX * 2}
          >
            {moreLanesCount(model.lanesPastCapacity)}
          </SvgHaloText>
        </g>
      ) : null}
    </g>
  )
}
