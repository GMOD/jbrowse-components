/* eslint-disable react-refresh/only-export-components -- the shell and the key it appends are one module */
import { Fragment } from 'react'

import { SvgChrome, SvgClipRect } from '@jbrowse/core/svg/SvgExport'
import { svgNodeId } from '@jbrowse/core/svg/svgId'
import { awaitSvgReady } from '@jbrowse/core/svg/svgReady'
import { usePalette } from '@jbrowse/core/ui/PaletteContext'
import SvgColorLegend, {
  svgColorLegendWidth,
} from '@jbrowse/core/ui/SvgColorLegend'
import { highlightBoxColors } from '@jbrowse/core/ui/hoverBoxStyle'
import { legendEntries } from '@jbrowse/core/ui/legendSpec'
import { resolveStyleTheme } from '@jbrowse/core/ui/styleTheme'
import { splitPaintAlpha } from '@jbrowse/core/util/svgColorProps'
import {
  AXIS_RIGHT_INSET_PX,
  AxisCaption,
  AxisGutter,
  CrossHatchLines,
  SCORE_CAPTION_HEIGHT,
  ScoreDomainCaption,
  ScoreRuleLines,
  axisDrawn,
  axisGutterLeft,
  plotTextRight,
  rightAxisStackInsets,
} from '@jbrowse/display-ui'
import { buildRenderBlocks } from '@jbrowse/render-core/renderBlock'

import { bandsOnScreen, captionedAxes, isAxisHost } from './axisHost.ts'
import { containingHost } from './foundationView.ts'
import { isPinnedInkHost } from './highlightHost.ts'
import { isLegendHost } from './legendHost.ts'

import type { AxisHost } from './axisHost.ts'
import type { HighlightRect } from './highlightHost.ts'
import type { RegionHost } from './regionHost.ts'
import type { ExportSvgDisplayOptions, ExportTextStyle } from './types.ts'
import type { SvgExportable } from '@jbrowse/core/svg/svgReady'
import type { JBrowsePalette } from '@jbrowse/core/ui/palette'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'
import type { RenderBlock } from '@jbrowse/render-core/renderBlock'
import type { ThemeOptions } from '@mui/material'
import type React from 'react'

/**
 * What the shell reads off a display: the box it occupies and whether it drew
 * the too-large note.
 */
interface SvgDisplayBox {
  id: string
  height: number
  regionTooLarge: boolean
  /**
   * Px the export reserves left of the display for its tree and row labels,
   * measured in the export's text. Absent for a display with no sidebar.
   */
  svgSidebarWidth?: (text?: ExportTextStyle) => number
  /**
   * The lines holding only controls the export leaves out, for a display
   * spending part of `height` on them. Absent for a display with none.
   */
  svgControlsStrip?: SvgControlsStrip
  /**
   * Words the export appends to the track's label, standing in for a line
   * the screen draws in a control the export leaves out: empty for none.
   */
  svgTrackLabelNote?: string
}

/**
 * A horizontal strip of a display's box, `top` and `height` in the screen's
 * px, holding only controls: the export draws everything under it `height`
 * higher, and is that much shorter.
 */
export interface SvgControlsStrip {
  top: number
  height: number
}

type ControlsBox = Pick<SvgDisplayBox, 'svgControlsStrip'>

/** The height a display's export occupies: `height` less its controls. */
export function exportedHeight(box: ControlsBox & { height: number }) {
  return box.height - (box.svgControlsStrip?.height ?? 0)
}

/**
 * Where the export draws what the screen draws at `y`: at or under the
 * controls strip's top, that much higher.
 */
export function exportedY(box: ControlsBox, y: number) {
  const strip = box.svgControlsStrip
  return strip && y >= strip.top ? y - strip.height : y
}

/**
 * The minimum a display must expose to be exported through {@link
 * renderDisplaySvg}: the terminal-state trio from `SvgExportable` plus the
 * height its box occupies.
 */
export interface LgvSvgExportable
  extends SvgExportable, IStateTreeNode, SvgDisplayBox {}

/**
 * What the shell resolves for the body. `canvasWidth` is the load-bearing one:
 * see {@link renderDisplaySvg}.
 */
export interface LgvSvgBodyProps<M> {
  model: M
  view: RegionHost
  height: number
  /**
   * The width the export paints at — `view.width`, deliberately NOT the
   * `view.trackWidthPx` a display's on-screen `renderState` carries.
   * `trackWidthPx` subtracts the 2px track outline, which the export doesn't
   * draw, and it is also the block scissor bound handed to `forEachClippedBlock`
   * — so painting an export at it clips the rightmost 2px column of content
   * inside a `view.width`-wide frame. `LinearMultiRowFeatureDisplay` shipped
   * exactly that bug. A body that reuses `model.renderState` must override
   * `canvasWidth` with this value.
   */
  canvasWidth: number
  /**
   * The view's visible regions as render blocks. Resolved here because every
   * body wanted the identical `buildRenderBlocks(view.visibleBlocks)` and each
   * wrote its own — the same reason `canvasWidth` is resolved here rather than
   * re-derived per display.
   */
  renderBlocks: RenderBlock[]
  /**
   * Whether to draw what the screen draws over the display's canvas — labels,
   * trees, arcs, chips, the overlay canvases. False under `plotOnly`, whose
   * reader samples the canvas alone.
   */
  overlays: boolean
  opts: ExportSvgDisplayOptions | undefined
}

// Gap between the plot's right edge and the legend beside it.
const GUTTER_INSET = 10

function exportedLegendEntries(model: object, palette: JBrowsePalette) {
  return isLegendHost(model) && (model.showLegendInExport ?? model.showLegend)
    ? legendEntries(model.legendSpecIn?.(palette) ?? model.legendSpec)
    : []
}

/**
 * Px an export widens its canvas by for `model`'s key beside a `width`-wide
 * plot, as {@link SvgLegend} draws it under `maxHeight` in the export's
 * `fontFamily`: 0 for a model with no key to draw, so a figure with no legend
 * gets no empty strip. Measured after the model's data has landed, since most
 * keys list what was loaded.
 */
export function svgLegendGutterWidth(
  model: object,
  theme: ThemeOptions | undefined,
  maxHeight: number,
  fontFamily: string | undefined,
) {
  const { palette } = resolveStyleTheme({ configTheme: theme })
  const width = svgColorLegendWidth(
    exportedLegendEntries(model, palette),
    maxHeight,
    fontFamily,
  )
  return width > 0 ? width + GUTTER_INSET : 0
}

/**
 * The exported key of a display or view composing `LegendMixin`'s members,
 * drawn beside a `width`-wide plot from its top, in the gutter the export
 * reserved with {@link svgLegendGutterWidth}: the key the chrome draws on
 * screen, in the export's palette, cut to `height` with a "+N more" row. No
 * `onDismiss`: an exported legend cannot be clicked.
 */
export function SvgLegend({
  model,
  width,
  height,
}: {
  model: object
  width: number
  height: number
}) {
  const palette = usePalette()
  return isLegendHost(model) ? (
    <SvgColorLegend
      entries={exportedLegendEntries(model, palette)}
      canvasWidth={width}
      x={width + GUTTER_INSET}
      maxHeight={height}
      testid="color-legend"
      idPrefix={`legend-${svgNodeId(model)}`}
    />
  ) : null
}

/**
 * The exported pinned highlight of a display answering `pinnedInk`, in the same
 * colors `ChromeHighlight` draws on screen. The third exported guide, after the
 * legend and the axis, and the only one of the three highlight lists a figure
 * carries: a hover and a selection say where the reader's pointer was.
 */
export function SvgPinnedHighlight({ rects }: { rects: HighlightRect[] }) {
  const { border, fill } = highlightBoxColors(usePalette().highlight.main)
  // Split into color plus opacity: Illustrator drops an element whose fill is
  // an `rgba()`.
  const box = splitPaintAlpha(fill)
  const edge = splitPaintAlpha(border)
  return rects.map((r, i) => (
    <rect
      // eslint-disable-next-line @eslint-react/no-array-index-key -- geometry with no identity
      key={i}
      x={r.left}
      y={r.top}
      width={r.width}
      height={r.height}
      rx={3}
      fill={box?.color ?? fill}
      fillOpacity={box?.opacity}
      stroke={edge?.color ?? border}
      strokeOpacity={edge?.opacity}
      strokeWidth={1}
    />
  ))
}

/**
 * The exported guide lines of the scales that show them, drawn by the shell
 * with the plot, under the region separators as on screen.
 */
function SvgAxisGrid({
  model,
  width,
}: {
  model: AxisHost & ControlsBox
  width: number
}) {
  return model.axes.flatMap((axis, i) =>
    axis.grid && axisDrawn(axis)
      ? bandsOnScreen(axis, model.height).map(top => (
          <CrossHatchLines
            // eslint-disable-next-line @eslint-react/no-array-index-key -- the scales are declared in a fixed order
            key={`${i}-${top}`}
            ticks={axis.ticks}
            width={width}
            offsetY={exportedY(model, top)}
          />
        ))
      : [],
  )
}

/**
 * The exported y axes of a display declaring value scales, off the same ticks
 * the chrome draws on screen: for each scale, once per band it rules, its
 * reference lines and the axis in its gutter; once per scale, its caption
 * beside the bands. The exporting view draws it over its region separators, as
 * it does the legend. A left-side axis
 * sits in the export margin, so the numbers land outside the plot. A scale
 * whose bands are too short for an axis is captioned `[min, max]` once at
 * the top-right, as on screen. Tick y-positions carry the plot box's inset,
 * so a band's `top` is the only translate. Nothing for a display with no axes.
 */
export function SvgYAxis({
  model,
  view,
  width,
}: {
  model: object
  view: { offsetPx: number }
  width: number
}) {
  if (!isAxisHost(model)) {
    return null
  }
  const host: AxisHost & ControlsBox = model
  const { axes } = host
  const height = exportedHeight(host)
  const contentLeft = Math.max(-view.offsetPx, 0)
  const stackInsets = rightAxisStackInsets(axes)
  const labelRight = plotTextRight(axes, width, AXIS_RIGHT_INSET_PX)
  return (
    <>
      {axes.map((axis, i) => {
        const fits = axisDrawn(axis)
        const { ruleMarks = [] } = axis
        const bandTops = bandsOnScreen(axis, host.height).map(top =>
          exportedY(host, top),
        )
        const gutterLeft = axisGutterLeft(
          axis,
          width,
          AXIS_RIGHT_INSET_PX + stackInsets[i]!,
          contentLeft,
        )
        return (
          // eslint-disable-next-line @eslint-react/no-array-index-key -- the scales are declared in a fixed order
          <Fragment key={i}>
            {bandTops.map(top => (
              <Fragment key={top}>
                {ruleMarks.length > 0 ? (
                  <ScoreRuleLines
                    marks={ruleMarks}
                    width={width}
                    labelRight={labelRight}
                    offsetY={top}
                  />
                ) : null}
                {fits ? (
                  <g transform={`translate(${gutterLeft} ${top})`}>
                    <AxisGutter axis={axis} exported />
                  </g>
                ) : null}
              </Fragment>
            ))}
            {fits && axis.caption && bandTops.length > 0 ? (
              <g transform={`translate(${gutterLeft} 0)`}>
                <AxisCaption
                  axis={axis}
                  bandTops={bandTops}
                  height={height}
                  exported
                />
              </g>
            ) : null}
          </Fragment>
        )
      })}
      {captionedAxes(host).map((axis, i) => (
        <g
          // eslint-disable-next-line @eslint-react/no-array-index-key -- stacked in declaration order
          key={i}
          transform={`translate(0 ${i * SCORE_CAPTION_HEIGHT})`}
        >
          <ScoreDomainCaption
            domain={axis.domain}
            scaleType={axis.scaleType}
            canvasWidth={width}
            caption={axis.caption}
          />
        </g>
      ))}
    </>
  )
}

/**
 * The async shell every LGV display's `renderSvg` opens with: await readiness,
 * resolve the view geometry once, mount the single terminal-state gate around
 * the display's own body, clip the body to its box under a model-scoped id,
 * and draw the pinned highlight of a display that has one over the body inside
 * that clip. The axes and the legend are the exporting view's to place, over its
 * region separators and beside the plot (`SvgYAxis`, `SvgLegend`).
 *
 * A display that failed to load fails the whole export, in `awaitSvgReady`
 * itself. `regionTooLarge` is the other terminal and stays drawn: see
 * `SvgChrome` for why the two are not symmetric.
 *
 * `Body` is a **component**, not a callback, and that is load-bearing:
 * `SvgChrome` renders `SVGMessageBox` *instead of* its children in a terminal
 * state, so a body expressed as a component never runs there and no `renderSvg`
 * has to re-detect a terminal from empty or absent data. The contract is
 * documented in `website/docs/developer_guides/svg_export.md`; this function is where it
 * is enforced rather than restated per display.
 *
 * ```tsx
 * export async function renderSvg(model: RenderSvgModel, opts?: ExportSvgDisplayOptions) {
 *   return renderDisplaySvg(model, opts, XxxSvgBody)
 * }
 *
 * function XxxSvgBody({ model, view, height, canvasWidth, opts }: LgvSvgBodyProps<RenderSvgModel>) {
 *   ...
 * }
 * ```
 */
export async function renderDisplaySvg<M extends LgvSvgExportable>(
  model: M,
  opts: ExportSvgDisplayOptions | undefined,
  Body: React.ComponentType<LgvSvgBodyProps<M>>,
): Promise<React.ReactNode> {
  await awaitSvgReady(model)
  const view = containingHost(model)
  const height = exportedHeight(model)
  const overlays = !opts?.plotOnly
  const sidebarWidth = overlays ? (model.svgSidebarWidth?.(opts) ?? 0) : 0
  return (
    <SvgChrome
      regionTooLarge={!!model.regionTooLarge}
      width={view.width}
      height={height}
    >
      <SvgClipRect
        id={`display-clip-${svgNodeId(model)}`}
        x={-sidebarWidth}
        width={view.width + sidebarWidth}
        height={height}
      >
        <Body
          model={model}
          view={view}
          height={height}
          canvasWidth={view.width}
          renderBlocks={buildRenderBlocks(view.visibleBlocks)}
          overlays={overlays}
          opts={opts}
        />
        {/* Inside the body's clip and after it, so a pinned box is bounded by
            the display's box and sits over everything the body drew — the order
            `ChromeHighlight` gets on screen by being mounted after the body. */}
        {isPinnedInkHost(model) && overlays ? (
          <SvgPinnedHighlight rects={model.pinnedInk} />
        ) : null}
      </SvgClipRect>
      {isAxisHost(model) && overlays ? (
        <SvgAxisGrid model={model} width={view.width} />
      ) : null}
    </SvgChrome>
  )
}
