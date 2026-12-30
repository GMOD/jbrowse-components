import { abgrToCssRgba } from '@jbrowse/core/util/colorBits'
import { measureText } from '@jbrowse/core/util/measureText'
import { TEXT_BASELINE_RATIO, cullOverlappingLabels } from '@jbrowse/display-ui'
import { makeBpMapper } from '@jbrowse/render-core/canvas2dUtils'
import {
  LINK_ELSEWHERE,
  linkApexes,
  paintColors,
  pointInsetPx,
  rowColor,
  rowSlot,
} from '@jbrowse/render-core/marks'
import { canvasWideBlock } from '@jbrowse/render-core/renderBlock'
import { scaleTypeCode } from '@jbrowse/render-core/scoreScale'
import { pointYPx } from '@jbrowse/render-core/shaders/pointMark'

import {
  linkChannelsOf,
  linkParamsOf,
  markDrawsAt,
  regionColorScale,
} from './markList.ts'

import type {
  MarkRegionData,
  MarkRenderState,
  StoredLayer,
  TextMarkEntry,
} from './markList.ts'
import type { LinkApex } from '@jbrowse/render-core/marks'
import type { RenderBlock } from '@jbrowse/render-core/renderBlock'

/** The size a text mark prints at, the feature labels' own. */
export const TEXT_MARK_FONT_PX = 11

/** The halo's reach on each side of a glyph, in px, on screen and in the export alike. */
export const TEXT_HALO_PX = 1

const ABOVE_VALUE_GAP_PX = 2

export interface TextFont {
  size: number
  family?: string
}

/** One label the text layer draws, in the plot's CSS px. */
export interface PlacedText {
  markIndex: number
  regionIndex: number
  instance: number
  text: string
  /** The label's horizontal centre. */
  x: number
  /** The glyphs' baseline, from the plot's top. */
  baseline: number
  width: number
  color: string
}

// The box the glyphs fill, as the DOM line box and the exported `<text>` both
// draw it: the halo reaches `TEXT_HALO_PX` beyond it on every side.
interface Candidate extends PlacedText {
  left: number
  right: number
  top: number
  bottom: number
}

// The px a value's label stands off it: the gap, past the largest glyph drawing
// at this zoom, which may stand on that same value.
function valueClearPx(
  entries: readonly TextMarkEntry[],
  state: MarkRenderState,
) {
  const reach = entries.map((entry, i) =>
    entry.type === 'point' && markDrawsAt(entry, state.bpPerPx)
      ? pointInsetPx(state.markSizes[i]!)
      : 0,
  )
  return ABOVE_VALUE_GAP_PX + Math.max(0, ...reach)
}

// A label sits `clearPx` above its value. One that would leave its band over
// the top goes under the value instead, where the band has room for it. A band
// too short for either keeps the bare gap, over the glyph rather than outside
// the band.
function baselineAt(
  valuePx: number,
  clearPx: number,
  bandTop: number,
  bandHeight: number,
  fontSize: number,
): number {
  for (const gap of [clearPx, ABOVE_VALUE_GAP_PX]) {
    const above = valuePx - gap
    const below = valuePx + gap + fontSize
    if (above - fontSize >= bandTop) {
      return above
    }
    if (below <= bandTop + bandHeight) {
      return below
    }
  }
  return valuePx - ABOVE_VALUE_GAP_PX
}

// The top of a label centred in its band. One taller than its band hangs past
// both edges, so in the plot's first or last row it moves inside the plot
// rather than being left out there alone.
function centredTop(
  bandTop: number,
  bandHeight: number,
  fontSize: number,
  plotHeight: number,
) {
  const top = bandTop + (bandHeight - fontSize) / 2
  return bandTop >= 0 && bandTop + bandHeight <= plotHeight
    ? Math.max(0, Math.min(top, plotHeight - fontSize))
    : top
}

/**
 * The top of a label's glyph box at the apex of the curve it counts: just
 * inside the apex, clear of the stroke, where the curve encloses room for the
 * whole box, and just outside it otherwise.
 */
export function labelTopAtApex(
  apex: LinkApex,
  width: number,
  fontSize: number,
) {
  const clear = apex.strokePx / 2 + ABOVE_VALUE_GAP_PX
  const side = fitsUnderApex(apex, clear, width, fontSize)
    ? apex.inward
    : -apex.inward
  return side > 0 ? apex.y + clear : apex.y - clear - fontSize
}

// The box's near edge stands `rise - clear` off the baseline, where a
// half-ellipse of radii (halfWidth, rise) is narrowest across the box.
function fitsUnderApex(
  { rise, halfWidth, strokePx }: LinkApex,
  clear: number,
  width: number,
  fontSize: number,
) {
  const near = rise - clear
  if (halfWidth <= 0 || near < fontSize) {
    return false
  }
  const t = near / rise
  return halfWidth * Math.sqrt(1 - t * t) - strokePx / 2 >= width / 2
}

function footKey(x: number, x2: number, row: number) {
  return `${x}:${x2}:${row}`
}

const NO_CURVE = -1

const curvesByLabels = new WeakMap<
  StoredLayer,
  WeakMap<StoredLayer, Int32Array>
>()

// For each label, the instance of `link` on the same two feet in the same row,
// the one this payload draws where a copy is drawn elsewhere, or NO_CURVE. A
// link may hold its feet the other way round (`withMateRegions`). Kept per pair
// of layers, which a fetch replaces, so a pan builds nothing.
function curvesUnder(labels: StoredLayer, link: StoredLayer) {
  const byLink =
    curvesByLabels.get(labels) ?? new WeakMap<StoredLayer, Int32Array>()
  curvesByLabels.set(labels, byLink)
  let curves = byLink.get(link)
  if (!curves) {
    const byFeet = new Map<string, number>()
    for (let i = 0; i < link.count; i++) {
      const key = footKey(link.x[i]!, link.x2[i]!, link.row?.[i] ?? 0)
      const had = byFeet.get(key)
      if (had === undefined || link.x2Region?.[had] === LINK_ELSEWHERE) {
        byFeet.set(key, i)
      }
    }
    curves = Int32Array.from({ length: labels.count }, (_, i) => {
      const x = labels.x[i]!
      const x2 = labels.x2[i]!
      const row = labels.row?.[i] ?? 0
      return (
        byFeet.get(footKey(x, x2, row)) ??
        byFeet.get(footKey(x2, x, row)) ??
        NO_CURVE
      )
    })
    byLink.set(link, curves)
  }
  return curves
}

/** A link mark's apexes in one region, and which of its curves each label counts. */
interface LabelledLink {
  apexAt: (i: number) => LinkApex | undefined
  curves: Int32Array
}

// The link marks drawing at this zoom that a mark's labels, naming no `y`, may
// stand on.
function linksUnder(
  entries: readonly TextMarkEntry[],
  region: MarkRegionData,
  regionIndex: number,
  state: MarkRenderState,
  labels: StoredLayer,
): LabelledLink[] {
  // a region the view stopped showing draws no curve, its payload not yet gone
  if (!state.linkRegions[regionIndex]) {
    return []
  }
  const canvas = canvasWideBlock(regionIndex, state.canvasWidth)
  return entries.flatMap((entry, markIndex) => {
    const channels =
      entry.type === 'link' && markDrawsAt(entry, state.bpPerPx)
        ? linkChannelsOf(region, markIndex)
        : undefined
    return channels
      ? [
          {
            apexAt: linkApexes(
              channels,
              canvas,
              state,
              linkParamsOf(entry, markIndex, state, region),
            ),
            curves: curvesUnder(labels, channels),
          },
        ]
      : []
  })
}

/**
 * The apex of the curve label `i` counts; null where a link draws the curve but
 * no apex on the band, and undefined where none draws one.
 */
function apexOver(
  links: readonly LabelledLink[],
  i: number,
): LinkApex | null | undefined {
  const link = links.find(({ curves }) => curves[i] !== NO_CURVE)
  return link && (link.apexAt(link.curves[i]!) ?? null)
}

/**
 * Every label the text marks drawing at this zoom place over the loaded
 * regions, culled. An instance's label stands over the middle of its span,
 * just above its `y` where the mark names one, clear of a point drawn there;
 * where it names none, at the apex of the curve a link mark draws on the same
 * two feet in the same row (`labelTopAtApex`), held inside the stretch the
 * canvas shows where that curve is an arch wider than the view (`linkApexes`),
 * left out where the curve has no apex on the band, and in the middle of its
 * row band where no link draws one. It prints in the mark's color, or in `defaultColor` where the config
 * leaves it at the mark default.
 *
 * A curve draws over the whole canvas from any loaded region, so its label
 * stands wherever the apex lands, a region's edge or another region between
 * the feet included; every other label stands in its region's own block.
 *
 * Labels are kept left to right, and one whose glyphs would meet a kept label's
 * halo or leave the plot is left out, so the labels read as ggplot2's
 * `check_overlap` leaves them for data in screen order. One rule for
 * the screen and the export, which differ only in how they emit its answer.
 */
export function placeTextMarks(
  entries: readonly TextMarkEntry[],
  regions: ReadonlyMap<number, MarkRegionData>,
  blocks: readonly RenderBlock[],
  state: MarkRenderState,
  font: TextFont,
  defaultColor: string,
): PlacedText[] {
  const candidates: Candidate[] = []
  const band = state.rowHeight
  const [domainMin, domainMax] = state.domainY
  const scaleType = scaleTypeCode(state.scaleTypeY)
  const ascent = font.size * TEXT_BASELINE_RATIO
  const descent = font.size - ascent
  const clearPx = valueClearPx(entries, state)
  for (const [regionIndex, region] of regions) {
    const shown = blocks
      .filter(block => block.displayedRegionIndex === regionIndex)
      .map(block => ({ block, bpToPx: makeBpMapper(block) }))
    for (const [markIndex, entry] of entries.entries()) {
      const layer = region.layers[markIndex]
      const text = layer?.text
      if (
        entry.type !== 'text' ||
        !markDrawsAt(entry, state.bpPerPx) ||
        !layer ||
        !text
      ) {
        continue
      }
      const { x, x2, y, row, count } = layer
      const values = entry.valued ? y : undefined
      const links = entry.valued
        ? []
        : linksUnder(entries, region, regionIndex, state, layer)
      if (shown.length === 0 && links.length === 0) {
        continue
      }
      const colors = entry.ownColor
        ? paintColors(layer, count, regionColorScale(state, region, markIndex))
        : undefined
      for (let i = 0; i < count; i++) {
        const label = text[i]
        if (!label) {
          continue
        }
        const apex = apexOver(links, i)
        if (apex === null) {
          continue
        }
        const mid = (x[i]! + x2[i]!) / 2
        const centre = apex
          ? apex.x
          : shown
              .find(({ block }) => mid >= block.start && mid < block.end)
              ?.bpToPx(mid)
        if (centre === undefined || centre < 0 || centre > state.canvasWidth) {
          continue
        }
        const slot = rowSlot(row, i, state.rowTable)
        if (slot === undefined) {
          continue
        }
        const width = measureText(label, font.size, font.family)
        const value = values?.[i]
        const bandTop = band * slot - state.scrollTop
        const baseline = apex
          ? labelTopAtApex(apex, width, font.size) + ascent
          : value !== undefined && Number.isFinite(value)
            ? baselineAt(
                bandTop +
                  pointYPx(
                    value,
                    domainMin,
                    domainMax,
                    band,
                    scaleType,
                    state.valueInsetPx,
                    state.symlogConstantY,
                  ),
                clearPx,
                bandTop,
                band,
                font.size,
              )
            : centredTop(bandTop, band, font.size, state.canvasHeight) + ascent
        const own = colors?.[i]
        candidates.push({
          markIndex,
          regionIndex,
          instance: i,
          text: label,
          x: centre,
          baseline,
          width,
          color:
            own === undefined
              ? defaultColor
              : abgrToCssRgba(rowColor(own, row, i, state.rowTable)),
          left: centre - width / 2,
          right: centre + width / 2,
          top: baseline - ascent,
          bottom: baseline + descent,
        })
      }
    }
  }
  return cullOverlappingLabels(
    candidates,
    state.canvasWidth,
    state.canvasHeight,
    TEXT_HALO_PX,
    (a, b) =>
      a.markIndex - b.markIndex ||
      a.regionIndex - b.regionIndex ||
      a.instance - b.instance,
  ).map(({ left, right, top, bottom, ...placed }) => placed)
}
