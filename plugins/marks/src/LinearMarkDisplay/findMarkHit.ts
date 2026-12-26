import { assembleLocString } from '@jbrowse/core/util'
import {
  NO_ROOT,
  colorAt,
  featureIndexAt,
} from '@jbrowse/core/util/markEncoding'
import { clamp } from '@jbrowse/core/util/numericUtils'
import { bpAtPx } from '@jbrowse/render-core/canvas2dUtils'
import {
  HIDDEN_ROW,
  RAMP_NO_VALUE_BITS,
  backToFront,
  nearestMarkHit,
  pointInsetPx,
  rampValueBits,
  segmentsIntoRow,
  spansInRow,
} from '@jbrowse/render-core/marks'

import { featureSpan } from './featureInstances.ts'
import { predecessorReachOf, rowSpanIndexOf } from './rowSpanIndexes.ts'

import type {
  DisplayMark,
  MarkRegionData,
  MarkRenderState,
  StoredLayer,
} from './markList.ts'
import type { HitWindow } from '@jbrowse/render-core/marks'
import type { RenderBlock } from '@jbrowse/render-core/renderBlock'

export interface MarkHitInfo {
  markIndex: number
  regionIndex: number
  instance: number
  /** Which feature of the layer's list the worker encoded this instance from. */
  featureIndex: number
  /** The request of the payload `instance` and `featureIndex` index. */
  request?: MarkRegionData['request']
  /**
   * The fetched feature the instance draws whole or one block of, which
   * every instance of that feature shares, where the plot fans features out.
   */
  root?: number
  refName: string
  /**
   * The span of the instance's whole feature, every block of it; a link's
   * two feet where they lie on two sequences.
   */
  start: number
  end: number
  /**
   * The sequence `end` lies on, where a link's far foot is on another one
   * than `refName`.
   */
  x2RefName?: string
  /** The assembly `x2RefName` is on, where that is another than the hit's. */
  x2AssemblyName?: string
  /** The base under the cursor, inside the instance's span. */
  bp: number
  /** The plotted value, or undefined for a mark with no `y`. */
  y: number | undefined
  /** The packed color the worker resolved for this instance, if its mark reads one. */
  color: number | undefined
  /** The raw value of a ramp color channel, where the display resolves it. */
  colorValue: number | undefined
  /** Whether that value is the no-value marker rather than text that is no number. */
  colorMissing?: boolean
  /**
   * Whether the instance's region still holds an earlier `color`
   * declaration's data (`HeldColor`), whose color no key names.
   */
  heldColor?: boolean
  /** The point painter's code for the instance's shape, if its mark reads one. */
  glyph: number | undefined
  /**
   * The raw value a link's `strokeWidth` field reads, NaN where it holds no
   * number; undefined where the mark reads none.
   */
  size?: number
  /**
   * The line naming the instance's feature, `tooltip.field` read off it in
   * the worker; absent where the field is empty or read nothing.
   */
  tooltip?: string
  /**
   * The `row` this instance carries, if its mark reads one: its band, or
   * under `rows` or a facet its key, which the row table places.
   */
  row: number | undefined
  screenX: number
  screenY: number
}

const HIT_RADIUS_PX = 8

interface ViewRegion {
  refName: string
  assemblyName: string
}

// The sequence a link's far foot lies on, where that is another than `own`'s:
// the displayed region it draws to, else the file's name for it read through
// the assembly's aliases; undefined for a mark whose `x2` is its own.
function farFootOf(
  layer: StoredLayer,
  i: number,
  displayedRegions: readonly ViewRegion[],
  own: ViewRegion,
  sameAssembly: (a: string, b: string) => boolean,
) {
  const region = layer.x2Region?.[i]
  const shown = region === undefined ? undefined : displayedRegions[region]
  const ref = layer.x2Ref?.[i]
  const x2RefName =
    shown?.refName ??
    (ref === undefined ? undefined : layer.x2CanonicalRefNames?.[ref])
  const x2AssemblyName =
    shown && !sameAssembly(shown.assemblyName, own.assemblyName)
      ? shown.assemblyName
      : undefined
  return x2RefName === undefined ||
    (x2RefName === own.refName && x2AssemblyName === undefined)
    ? undefined
    : { x2RefName, ...(x2AssemblyName === undefined ? {} : { x2AssemblyName }) }
}

/**
 * The hovered instance's locus: its span, or a link's two feet where the far
 * one lies on another sequence.
 */
export function hitLocString({
  refName,
  start,
  end,
  x2RefName,
  x2AssemblyName,
}: MarkHitInfo) {
  return x2RefName === undefined ||
    (x2RefName === refName && x2AssemblyName === undefined)
    ? assembleLocString({
        refName,
        start: Math.min(start, end),
        end: Math.max(start, end),
      })
    : `${assembleLocString({ refName, start, end: start + 1 })} → ${assembleLocString({ assemblyName: x2AssemblyName, refName: x2RefName, start: end, end: end + 1 })}`
}

// The `row` keys whose bands lie within the hit radius of `yPx`: the slots
// the radius reaches, read back through the row table where one binds keys to
// slots.
function rowKeysNear(yPx: number, state: MarkRenderState, radiusPx: number) {
  const { rowHeight, scrollTop, rowTable } = state
  const first = Math.max(
    0,
    Math.floor((yPx - radiusPx + scrollTop) / rowHeight) - 1,
  )
  const last = Math.floor((yPx + radiusPx + scrollTop) / rowHeight) + 1
  if (!rowTable) {
    return Array.from({ length: last - first + 1 }, (_, k) => first + k)
  }
  const keys: number[] = []
  for (let key = 0; key < rowTable.keys; key++) {
    const slot = rowTable.slot[key]!
    if (slot !== HIDDEN_ROW && slot >= first && slot <= last) {
      keys.push(key)
    }
  }
  return keys
}

// The window's bp, widened by the most a point's glyph or a line's square cap
// stands past its instance's bp.
function paddedBp(
  state: MarkRenderState,
  sizePx: number,
  { bpMin, bpMax }: HitWindow,
) {
  const padBp = pointInsetPx(sizePx) * state.bpPerPx
  return { bpMin: bpMin - padBp, bpMax: bpMax + padBp }
}

// What a Flatbush over every instance's (x..x2, y) answers for the window,
// less the rows out of reach; the reach widens by the mark's size, the most a
// rule or line's stroke stands past its band. By `segments`, each instance
// past the window whose segment back to the one before may cross it too.
function rowCandidates(
  layer: StoredLayer,
  yPx: number,
  state: MarkRenderState,
  sizePx: number,
  hitBy: 'rows' | 'segments',
  reach: HitWindow,
) {
  const { valueMin, valueMax } = reach
  const { bpMin, bpMax } = paddedBp(state, sizePx, reach)
  const index = rowSpanIndexOf(layer)
  const back = hitBy === 'segments' ? predecessorReachOf(layer) : undefined
  const out: number[] = []
  for (const key of rowKeysNear(yPx, state, HIT_RADIUS_PX + sizePx)) {
    spansInRow(index, layer.x, layer.x2, key, bpMin, bpMax, out)
    if (back) {
      segmentsIntoRow(
        index,
        back,
        layer.x,
        layer.x2,
        layer.row,
        key,
        bpMax,
        out,
      )
    }
  }
  const { y } = layer
  return y ? out.filter(i => y[i]! >= valueMin && y[i]! <= valueMax) : out
}

// What the layer's Flatbush answers for the window.
function indexCandidates(
  layer: StoredLayer,
  state: MarkRenderState,
  sizePx: number,
  reach: HitWindow,
) {
  const { bpMin, bpMax } = paddedBp(state, sizePx, reach)
  return layer.flatbush?.search(bpMin, reach.valueMin, bpMax, reach.valueMax)
}

const drawnLastFirst = (a: number, b: number) => b - a

/**
 * The mark instance nearest the cursor, marks on top asked first: each
 * mark's own hit test runs over the candidates its layer answers — a bar,
 * line, rule or span's from the rows near the cursor, a point's from the
 * Flatbush the worker built, a link's every instance — and only a strictly
 * nearer instance from a mark underneath replaces one from a mark above.
 * Candidates go back to front, so of two equally near the one drawn over the
 * other answers.
 */
export function findMarkHit(
  mouseX: number,
  mouseY: number,
  blocks: RenderBlock[],
  regionData: ReadonlyMap<number, MarkRegionData>,
  marks: readonly DisplayMark[],
  state: MarkRenderState,
  displayedRegions: readonly ViewRegion[],
  sameAssembly: (a: string, b: string) => boolean,
): MarkHitInfo | undefined {
  const hit = nearestMarkHit(
    marks,
    blocks,
    index => regionData.get(index),
    state,
    mouseX,
    mouseY,
    {
      radiusPx: HIT_RADIUS_PX,
      regionKeys: regionData.keys(),
      candidates: (data, m, reach) => {
        const mark = marks[m]!
        const layer = data.layers[mark.markIndex]
        if (!layer) {
          return undefined
        }
        const { hitBy } = mark
        if (hitBy === 'every') {
          return backToFront(0, layer.count)
        }
        const sizePx = state.markSizes[mark.markIndex] ?? 0
        const found =
          hitBy === 'rows' || hitBy === 'segments'
            ? rowCandidates(layer, mouseY, state, sizePx, hitBy, reach)
            : indexCandidates(layer, state, sizePx, reach)
        return found?.sort(drawnLastFirst)
      },
    },
  )
  if (!hit) {
    return undefined
  }
  const { markIndex, spansView } = marks[hit.mark]!
  const layer = hit.region.layers[markIndex]!
  const regionIndex = hit.block.displayedRegionIndex
  const raw = layer.root?.[hit.index]
  const root = raw === undefined || raw === NO_ROOT ? undefined : raw
  const x = layer.x[hit.index]!
  const x2 = layer.x2[hit.index]!
  const own = displayedRegions[regionIndex]!
  const farOf = (l: StoredLayer, i: number) =>
    farFootOf(l, i, displayedRegions, own, sameAssembly)
  const far = farOf(layer, hit.index)
  const { start, end } =
    root === undefined || far
      ? { start: x, end: x2 }
      : featureSpan(hit.region, root, (l, i) => farOf(l, i) !== undefined)
  const lo = Math.min(x, x2)
  const hi = Math.max(x, x2)
  const tooltip = layer.tooltip?.[hit.index]
  return {
    markIndex,
    regionIndex,
    instance: hit.index,
    featureIndex: featureIndexAt(layer, hit.index),
    request: hit.region.request,
    ...(root === undefined ? {} : { root }),
    refName: own.refName,
    start,
    end,
    ...far,
    bp:
      spansView || far
        ? x
        : clamp(bpAtPx(mouseX, hit.block), lo, Math.max(lo, hi - 1)),
    y: layer.y?.[hit.index],
    color: colorAt(layer, hit.index),
    colorValue: layer.colorValue?.[hit.index],
    colorMissing:
      layer.colorValue &&
      rampValueBits(layer.colorValue)[hit.index] === RAMP_NO_VALUE_BITS,
    heldColor: layer.heldColor,
    glyph: layer.glyph?.[hit.index],
    size: layer.size?.[hit.index],
    ...(tooltip ? { tooltip } : {}),
    row: layer.row?.[hit.index],
    screenX: hit.x,
    screenY: hit.y,
  }
}

/** The hit, until its region holds another payload than the one it indexes. */
export function currentMarkHit(
  hit: MarkHitInfo | undefined,
  regionData: ReadonlyMap<number, MarkRegionData>,
) {
  return hit && regionData.get(hit.regionIndex)?.request === hit.request
    ? hit
    : undefined
}

/** Whether two hits are one instance, whose values the hover box prints. */
export function sameMarkHit(a: MarkHitInfo, b: MarkHitInfo) {
  return (
    a.regionIndex === b.regionIndex &&
    a.request === b.request &&
    a.markIndex === b.markIndex &&
    a.instance === b.instance
  )
}
