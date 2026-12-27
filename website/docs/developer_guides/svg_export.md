---
title: SVG export
description: How to implement renderSvg on a custom display type
guide_category: Plugins
---

For a plugin author whose display should appear in **Export SVG**. Add a
`renderSvg()` action that returns `renderDisplaySvg(model, opts, YourSvgBody)`,
and draw in the body with the Canvas2D painter the display already has.

It is optional. A display without one is left out of the figure, with no gap
where it was, and a message names the tracks left out and why.

## Implementing renderSvg

### Create `renderSvg.tsx`

`renderDisplaySvg` waits for the data, works out the size and clips your drawing
to it. Your body is a component that draws:

- **A display with a mark list** renders `MarkSvgLayer` over the same list the
  screen draws. The
  [score example's](/docs/developer_guides/plotting_features#svg-export) whole
  body is that.
- **A display with its own draw function** calls it from a
  [`PaintLayer`](#paintlayer).

`LinearReferenceSequenceDisplay` does both, marks for its cells and a function
for its letters:

<!-- include: plugins/sequence/src/LinearReferenceSequenceDisplay/renderSvg.tsx -->

```tsx
/* eslint-disable react-refresh/only-export-components */
import { SVGMessageBox } from '@jbrowse/core/svg/SvgExport'
import { usePalette } from '@jbrowse/core/ui/PaletteContext'
import { PaintLayer } from '@jbrowse/core/util/paintLayer'
import MarkSvgLayer from '@jbrowse/display-kit/MarkSvgLayer'
import { renderDisplaySvg } from '@jbrowse/display-kit/renderDisplaySvg'

import { drawSequenceLetters } from './components/drawSequenceLetters.ts'
import { encodeSequenceCells } from './components/sequenceCells.ts'
import { SEQUENCE_MARKS } from './components/sequenceMarks.ts'

import type {
  ColorPalette,
  SequenceRenderState,
} from './components/sequenceGeometry.ts'
import type { SequenceRegionData } from './model.ts'
import type { JBrowsePalette } from '@jbrowse/core/ui/palette'
import type {
  LgvSvgBodyProps,
  LgvSvgExportable,
} from '@jbrowse/display-kit/renderDisplaySvg'
import type { ExportSvgDisplayOptions } from '@jbrowse/display-kit/types'

interface SequenceDisplayModel extends LgvSvgExportable {
  sequenceData: ReadonlyMap<number, SequenceRegionData>
  renderState: SequenceRenderState
  colorPaletteIn: (palette: JBrowsePalette) => ColorPalette
  placeholderMessage: string | undefined
}

export async function renderSvg(
  model: SequenceDisplayModel,
  opts?: ExportSvgDisplayOptions,
) {
  return renderDisplaySvg(model, opts, SequenceSvgBody)
}

// Where the screen shows its placeholder — zoomed out, or every row off — the
// export says so too, as it says a region is too large.
function SequenceSvgBody({
  model,
  view,
  height,
  canvasWidth,
  renderBlocks,
  opts,
}: LgvSvgBodyProps<SequenceDisplayModel>) {
  const palette = usePalette()
  const { sequenceData, placeholderMessage } = model
  if (placeholderMessage) {
    return (
      <SVGMessageBox
        message={placeholderMessage}
        width={canvasWidth}
        height={height}
      />
    )
  }
  const state = { ...model.renderState, palette: model.colorPaletteIn(palette) }
  const cells = new Map(
    [...sequenceData].map(([key, data]) => [
      key,
      encodeSequenceCells(data, state, !!view.displayedRegions[key]?.reversed),
    ]),
  )
  // The letters are a layer of their own without `opts`, so they stay text
  // over rasterized cells.
  return (
    <>
      <MarkSvgLayer
        marks={SEQUENCE_MARKS}
        regions={cells}
        blocks={renderBlocks}
        state={state}
        width={canvasWidth}
        height={height}
        opts={opts}
      />
      <PaintLayer
        width={canvasWidth}
        height={height}
        paint={ctx => {
          drawSequenceLetters(ctx, sequenceData, renderBlocks, {
            ...state,
            canvasWidth,
            canvasHeight: height,
          })
        }}
      />
    </>
  )
}
```

Do not wait for the data, or draw an error, yourself. If a track failed to load,
the export stops and the dialog shows its error. A track that is too large to
load is drawn with that message.

### Add the action to your display model

<!-- include: plugins/maf/src/LinearMafDisplay/stateModel.ts#renderSvgAction -->

```ts
/**
 * #action
 * Dynamic import so the export path — and everything it pulls in — stays
 * out of the bundle until someone actually exports.
 */
async renderSvg(opts: ExportSvgDisplayOptions) {
  const { renderSvg } = await import('./renderSvg.tsx')
  return renderSvg(self, opts)
},
```

## Coordinate system

- **Width: use the `canvasWidth` your body is given**, not
  `model.renderState.canvasWidth`, which is 2px narrower and would cut off the
  right edge. `MarkSvgLayer` sets it for you. A body calling `PaintLayer` passes
  it in the state it draws with, as above.
- **Horizontal position comes from the `renderBlocks` prop**, which gives
  `screenStartPx` and `screenEndPx` for each visible piece of a region.
- **The y axis** runs from 0 at the top to `height` at the bottom.
- **Clip with `SvgClipRect`** from `@jbrowse/core/svg/SvgExport`, its id built
  from `svgNodeId(model)`. SVG ids are shared by the whole page, and a duplicate
  clips the second group by the first one's box. `SvgClipRect` also keeps the
  ids of two live figures apart.

## Colors, fonts and live figures

The export dialog picks a theme and a font, which may differ from the session's.

- **Colors**: read `usePalette()`, never the session. If a getter builds colors
  from the theme, add a version that takes the palette and call it from the
  body, as `colorPaletteIn` does above. A legend that follows the theme
  overrides `LegendMixin`'s `colorScalesIn(palette)`.
- **Text**: leave `font-family` off a `<text>`, so it inherits the dialog's
  choice, and measure labels in `opts.fontFamily`.
- **Hover and selection** are left out of a figure, and a pinned highlight is
  kept. If your painter reads the screen's render state, clear the hovered and
  selected ids first.
- **No `observer` in the body.** `useViewSvgFigure` shows an export live in a
  page, drawn from one snapshot of the model. An observer inside it would follow
  the view, and its labels would slide over the rest.

## PaintLayer

`PaintLayer` from `@jbrowse/core/util/paintLayer` runs one drawing callback and
returns either vector SVG or an embedded PNG:

- By default it draws to `SvgCanvas`, which has the methods of a canvas context
  and writes `<rect>`, `<text>` and `<path>`.
- With `opts.rasterizeLayers`, set in the dialog, it draws to a canvas at 2x and
  embeds the PNG. A very large layer gets a smaller scale. Either way, `paint`
  draws in CSS px.
- Leave `opts` off for text and labels, so they stay vector.

<!-- include: packages/core/src/util/paintLayer.tsx -->

```tsx
import { SvgCanvas } from './SvgCanvas.ts'
import {
  createSvgRasterCanvas,
  svgRasterDataUrl,
} from './createSvgRasterCanvas.ts'

import type { SvgRasterCanvasOpts } from './createSvgRasterCanvas.ts'
import type React from 'react'

// Shared 2D-context type for the SVG-export draw pipeline. Real
// CanvasRenderingContext2D when rasterizing to PNG; SvgCanvas when emitting
// vector. Most plugin draw functions duck-type against this union.
export type Ctx2D = CanvasRenderingContext2D | SvgCanvas

export type PaintLayerOpts = SvgRasterCanvasOpts & {
  rasterizeLayers?: boolean
}

/**
 * Paint into either a rasterize canvas (PNG-embedded as <image>) or an
 * SvgCanvas (serialized into a <g>). Renders one element — callers don't
 * branch on which mode was picked.
 *
 * Used by every renderSvg.tsx that has a heavy draw path: the same `paint`
 * callback runs on both surfaces, with `paint(ctx)` doing whatever drawing
 * the plugin needs in logical coordinates (the raster canvas is pre-scaled, so
 * callbacks never deal with devicePixelRatio). Width 0 or height 0 falls
 * through to the vector branch (canvas creation rejects 0×0).
 *
 * A vector layer whose `paint` drew nothing renders nothing — not an empty
 * `<g>`. Layers are routinely conditional on data (a highlight pass with no
 * highlighted feature, a legend-less track, a band that is switched off), and
 * every such layer was leaving a stray group in the file for a reader to open
 * and find empty. The raster branch has no cheap equivalent — asking whether a
 * canvas is blank means reading its pixels back — and it does not need one: a
 * fully transparent PNG is a couple of hundred bytes.
 */
// eslint-disable-next-line no-restricted-syntax -- drawn inside a frozen SVG figure
export function PaintLayer({
  width,
  height,
  opts,
  paint,
}: {
  width: number
  height: number
  opts?: PaintLayerOpts
  paint: (ctx: Ctx2D) => void
}): React.ReactNode {
  if (opts?.rasterizeLayers && width > 0 && height > 0) {
    const { canvas, ctx } = createSvgRasterCanvas(width, height, opts)
    paint(ctx)
    return (
      <image
        width={width}
        height={height}
        xlinkHref={svgRasterDataUrl(canvas)}
      />
    )
  }
  const svg = new SvgCanvas()
  paint(svg)
  const markup = svg.getSerializedSvg()
  return markup ? (
    // eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml
    <g dangerouslySetInnerHTML={{ __html: markup }} />
  ) : null
}
```

Type your draw function's context as `Ctx2D`, which accepts both. Write `<rect>`
or `<path>` by hand only for small extras such as tree labels.

`MarkSvgLayer`, the default export of `@jbrowse/display-kit/MarkSvgLayer`, is a
`PaintLayer` that runs a mark list. Its optional `paint` callback draws what the
screen stacks over the canvas.

The export runs the Canvas2D painter, never the shader, so a change made only in
a shader does not reach the figure.

## Reference examples

Simplest to most complex:

- `plugins/sequence/src/LinearReferenceSequenceDisplay/renderSvg.tsx` - marks
  and a letters layer
- `plugins/wiggle/src/LinearWiggleDisplay/renderSvg.tsx` - score plot with scale
  bar
- `plugins/features/src/LinearBasicDisplay/renderSvg.tsx` - features + labels
  layers
- `plugins/alignments/src/LinearAlignmentsDisplay/renderSvg.tsx` - coverage,
  pileup, arcs

## See also

- [](/docs/developer_guides/creating_display)
- [](/docs/developer_guides/creating_gpu_display)
- [SVG_EXPORT.md](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/SVG_EXPORT.md)
  — what this page leaves out: the `svgReady` gate an export waits on, the
  resting states that must be terminal, and the export's own layout
