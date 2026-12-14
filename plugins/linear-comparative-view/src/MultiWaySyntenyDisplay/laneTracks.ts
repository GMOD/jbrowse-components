import { withHitIndex } from '@jbrowse/core/util/markEncoding'
import { toTrackConfigEntry } from '@jbrowse/core/util/tracks'
import {
  baselineReached,
  buildMarkList,
  highestRow,
  layerRequestsOf,
  markChannelsOf,
  markDrawsAt,
  markEntryOf,
  visibleLayersDomain,
  withMarkColor,
} from '@jbrowse/plugin-marks'
import { getNiceDomain, resolveSymlogConstant } from '@jbrowse/wiggle-core'

import { regionKey } from './laneFetch.ts'
import { frameSegments } from './layoutMultiWay.ts'

import type { HeldLane, LaneFetchSpec, LaneWindow } from './laneFetch.ts'
import type { Lane } from './laneStack.ts'
import type { FetchRegion, Span } from './layoutMultiWay.ts'
import type { LaneTrackLayer, MultiWayCell } from './multiwayRenderTypes.ts'
import type { AnyTrackConfig } from '@jbrowse/core/configuration'
import type {
  CoreGetEncodedLayersArgs,
  EncodedChannels,
  LayerRequest,
} from '@jbrowse/core/util/markEncoding'
import type {
  ColorSource,
  MarkConfig,
  MarkEntry,
  MarkRegionData,
  StoredLayer,
  VisibleLayer,
} from '@jbrowse/plugin-marks'
import type { MarkValueScaleType } from '@jbrowse/render-core/marks'

export const LANE_TRACK_GAP_PX = 2

// 1.25 MB of 2bit, about what a nine-lane star's gc5Base bigWigs read at TP53
export const LANE_TEMPLATE_MAX_BP = 5_000_000

export interface LaneTrackSource {
  source: string
  adapterConfig: Record<string, unknown>
  template: boolean
}

export interface LaneTrackFetchSpec extends LaneFetchSpec {
  layer: number
  adapterConfig: Record<string, unknown>
  region: FetchRegion
  bpPerPx: number
  requests: LayerRequest[]
}

export interface HeldLaneTrack extends HeldLane {
  assemblyName: string
  layer: number
  region: FetchRegion
  channels: EncodedChannels[]
  /**
   * The request the channels came back under, which `CoreGetEncodedFeature`
   * takes again to name the feature behind an instance; absent on a payload
   * no fetch produced.
   */
  request?: Omit<CoreGetEncodedLayersArgs, 'byteLimit'>
}

export function laneTracksPx(heights: readonly number[]) {
  return heights.reduce((sum, height) => sum + height + LANE_TRACK_GAP_PX, 0)
}

export function layerBandTops(layerTop: number, heights: readonly number[]) {
  const tops: number[] = []
  let y = layerTop
  for (const height of heights) {
    tops.push(y)
    y += height + LANE_TRACK_GAP_PX
  }
  return tops
}

export function laneTrackBpPerPx(bpPerPx: number) {
  return 2 ** Math.round(Math.log2(Math.max(bpPerPx, 1e-3)))
}

export function laneTrackSpecLane(
  assemblyName: string,
  layer: number,
  region: number,
) {
  return `${assemblyName}\u0000${layer}\u0000${region}`
}

export interface LaneTrackSourcesInputs {
  lanes: readonly string[]
  trackFor: (layer: number, lane: string) => AnyTrackConfig | undefined
  templates: readonly (Record<string, unknown> | undefined)[]
}

/**
 * Per lane track, the adapter each lane reads: its named track, else the
 * entry's `fromSequence`, read through the lane's own genome.
 */
export function laneTrackSourcesOf({
  lanes,
  trackFor,
  templates,
}: LaneTrackSourcesInputs) {
  return templates.map((template, layer) => {
    const out = new Map<string, LaneTrackSource>()
    for (const lane of lanes) {
      const track = trackFor(layer, lane)
      if (track) {
        out.set(lane, {
          source: track.trackId,
          adapterConfig: toTrackConfigEntry(track).adapter as Record<
            string,
            unknown
          >,
          template: false,
        })
      }
    }
    if (template) {
      const source = `adapter:${JSON.stringify(template)}`
      for (const lane of lanes) {
        if (!out.has(lane)) {
          out.set(lane, { source, adapterConfig: template, template: true })
        }
      }
    }
    return out
  })
}

/** Every lane track's marks, in entry order. */
export function laneTrackMarks(
  layers: readonly { marks: readonly MarkConfig[] }[],
) {
  return layers.flatMap(layer => layer.marks)
}

export interface LaneTrackReadsInputs {
  layers: readonly { marks: readonly MarkConfig[] }[]
  sources: readonly Map<string, LaneTrackSource>[]
  windows: ReadonlyMap<string, LaneWindow>
}

/**
 * `pastCap` flags an entry that skipped a lane past `LANE_TEMPLATE_MAX_BP`. A
 * lane track's marks share no steps and inherit no color: the entry declares
 * neither, and the display's `encoding.color` paints the genes (ADR-248).
 */
export function laneTrackReadsOf({
  layers,
  sources,
  windows,
}: LaneTrackReadsInputs) {
  const specs: LaneTrackFetchSpec[] = []
  const pastCap = layers.map(() => false)
  layers.forEach(({ marks }, layer) => {
    const channels = markChannelsOf(marks)
    for (const [assemblyName, window] of windows) {
      const from = sources[layer]?.get(assemblyName)
      if (!from) {
        continue
      }
      const regions = from.template ? window.templateRegions : window.regions
      if (
        !regions ||
        (from.template &&
          regions.some(r => r.end - r.start > LANE_TEMPLATE_MAX_BP))
      ) {
        pastCap[layer] = true
        continue
      }
      const bpPerPx = laneTrackBpPerPx(window.bpPerPx)
      const requests = layerRequestsOf(marks, channels, bpPerPx)
      const signature = JSON.stringify(requests)
      regions.forEach((region, i) => {
        specs.push({
          lane: laneTrackSpecLane(assemblyName, layer, i),
          key: `${from.source}@${regionKey(region)}@${bpPerPx}@${signature}`,
          assemblyName,
          layer,
          adapterConfig: from.adapterConfig,
          region,
          bpPerPx,
          requests,
        })
      })
    }
  })
  return { specs, pastCap }
}

const coloredLayers = new WeakMap<
  EncodedChannels,
  { color: ColorSource; colored: EncodedChannels }
>()

/**
 * A lane track's payload colored as its mark declares, as the mark display
 * colors its regions, so a color edit recolors what is held and fetches
 * nothing. Kept per payload and color, so the bar cell built on it is reused
 * and uploads nothing new.
 */
export function coloredLaneTrack(
  channels: EncodedChannels,
  color: ColorSource,
) {
  const held = coloredLayers.get(channels)
  if (held?.color === color) {
    return held.colored
  }
  const colored = withMarkColor(channels, color)
  coloredLayers.set(channels, { color, colored })
  return colored
}

export interface LaneTrackPlacement {
  specLane: string
  held: HeldLaneTrack
  row: number
  top: number
  height: number
  segments: { start: number; end: number; px: Span }[]
}

export interface LaneTrackPlacementInputs {
  lanes: readonly Lane[]
  heights: readonly number[]
  held: ReadonlyMap<string, HeldLaneTrack>
  axisSpanOf: (refName: string, start: number, end: number) => Span | undefined
  canvasWidth: number
}

/**
 * Each payload's region placed in its lane's own frame; a payload whose lane
 * or contig no longer draws is left out.
 */
export function laneTrackPlacementsOf({
  lanes,
  heights,
  held: heldByLane,
  axisSpanOf,
  canvasWidth,
}: LaneTrackPlacementInputs) {
  const rowOf = new Map(lanes.map((lane, row) => [lane.assemblyName, row]))
  const out: LaneTrackPlacement[] = []
  for (const [specLane, held] of heldByLane) {
    const row = rowOf.get(held.assemblyName)
    const lane = row === undefined ? undefined : lanes[row]
    const height = heights[held.layer]
    if (!lane || row === undefined || height === undefined) {
      continue
    }
    const { refName, start, end } = held.region
    const anchorPx =
      lane.isAnchor && axisSpanOf(lane.canon(refName), start, end)
    const segments = anchorPx
      ? [{ start, end, px: anchorPx }]
      : !lane.isAnchor &&
          lane.frame &&
          lane.canon(lane.frame.refName) === lane.canon(refName)
        ? frameSegments(lane.frame, start, end, canvasWidth)
        : []
    if (segments.length) {
      out.push({
        specLane,
        held,
        row,
        top: layerBandTops(lane.layerTop, heights)[held.layer]!,
        height,
        segments,
      })
    }
  }
  return out
}

/** Every entry's marks end to end, and where each entry's begin. */
export function laneMarkEntriesOf(
  layers: readonly { marks: readonly MarkConfig[] }[],
) {
  const entries: MarkEntry[] = []
  const offsets: number[] = []
  for (const { marks } of layers) {
    offsets.push(entries.length)
    const channels = markChannelsOf(marks)
    marks.forEach((mark, i) => {
      entries.push(markEntryOf(mark, channels[i]!))
    })
  }
  return { entries, offsets }
}

export type LaneMarkEntries = ReturnType<typeof laneMarkEntriesOf>

/** The `encoding.y` members a lane track writes that a strip draws nothing for. */
export function unreadYMembers(y: {
  scale: { share: string | undefined }
  axis: { title: string | undefined; grid: boolean }
  rules: readonly unknown[]
}) {
  return [
    ...(y.scale.share === undefined ? [] : ['scale.share']),
    ...(y.axis.title ? ['axis.title'] : []),
    ...(y.axis.grid ? ['axis.grid'] : []),
    ...(y.rules.length > 0 ? ['rules'] : []),
  ]
}

/**
 * What a lane track asks for that a strip cannot draw, said in its band's
 * title: a text or link mark, an `encoding.y` member no strip draws, and a
 * `fromSequence` adapter that reads a file rather than the lane's sequence.
 */
export function laneTrackProblems(layer: {
  marks: readonly MarkConfig[]
  unreadY: readonly string[]
  refusedSource?: string
}) {
  const types = new Set(layer.marks.map(mark => mark.mark.type))
  return [
    ...(layer.refusedSource === undefined
      ? []
      : [
          `fromSequence: ${layer.refusedSource} computes nothing from a sequence`,
        ]),
    ...(types.has('text') ? ['text marks are not drawn in a lane'] : []),
    ...(types.has('link') ? ['link marks are not drawn in a lane'] : []),
    ...layer.unreadY.map(
      member => `encoding.y.${member} is not read in a lane`,
    ),
  ]
}

const laneCells = new WeakMap<
  HeldLaneTrack,
  {
    offset: number
    colored: readonly EncodedChannels[]
    drawn: readonly boolean[]
    cell: MultiWayCell
  }
>()

function sameItems<T>(
  a: readonly T[],
  b: readonly T[],
  same: (x: T, y: T) => boolean = (x, y) => x === y,
) {
  return a.length === b.length && a.every((item, i) => same(item, b[i]!))
}

// What a pass packs or a painter reads off a layer, beside the color scale's
// table, which rides the render state: an edit to a threshold's cuts
// recolors a layer without moving any of these.
function samePaint(a: StoredLayer, b: StoredLayer) {
  return (
    a.x === b.x &&
    a.y === b.y &&
    a.row === b.row &&
    a.color === b.color &&
    a.colorValue === b.colorValue &&
    a.colorKey === b.colorKey &&
    a.glyph === b.glyph &&
    a.heldColor === b.heldColor
  )
}

/**
 * One payload's cell: its colored layers at their flat mark indices, each
 * left out where its mark's zoom range closes at the lane's zoom. Kept per
 * payload while what it holds is the same, so a settle uploads nothing.
 */
export function laneTrackCellOf(
  held: HeldLaneTrack,
  offset: number,
  colored: readonly EncodedChannels[],
  drawn: readonly boolean[],
) {
  const last = laneCells.get(held)
  if (
    last?.offset === offset &&
    sameItems(last.colored, colored, samePaint) &&
    sameItems(last.drawn, drawn)
  ) {
    return last.cell
  }
  const layers: StoredLayer[] = []
  colored.forEach((layer, i) => {
    if (drawn[i]) {
      layers[offset + i] = layer
    }
  })
  const cell: MultiWayCell = {
    kind: 'laneTrack',
    data: { layers, request: held.request },
  }
  laneCells.set(held, { offset, colored, drawn, cell })
  return cell
}

export interface LaneTrackDrawInputs {
  placements: readonly LaneTrackPlacement[]
  marks: LaneMarkEntries
  coloredLayersOf: (held: HeldLaneTrack) => EncodedChannels[]
  /** a lane's own zoom, which its marks' zoom ranges gate on */
  bpPerPxOf: (assemblyName: string) => number
}

/** Which of an entry's marks draw on a payload's lane, by its zoom. */
function drawnMarksOf(
  { marks, bpPerPxOf }: Omit<LaneTrackDrawInputs, 'placements'>,
  held: HeldLaneTrack,
  count: number,
) {
  const offset = marks.offsets[held.layer] ?? 0
  const bpPerPx = bpPerPxOf(held.assemblyName)
  return Array.from({ length: count }, (_, i) => {
    const entry = marks.entries[offset + i]
    return !!entry && markDrawsAt(entry, bpPerPx)
  })
}

/**
 * One cell and one layer per (lane, entry, piece): each piece between a
 * lane's holes is a block of its own over the payload's one cell.
 */
export function laneTrackCellsOf(inputs: LaneTrackDrawInputs) {
  const { placements, marks, coloredLayersOf } = inputs
  const cells = new Map<string, MultiWayCell>()
  const layers: LaneTrackLayer[] = []
  for (const { specLane, held, row, top, height, segments } of placements) {
    const colored = coloredLayersOf(held)
    const cell = laneTrackCellOf(
      held,
      marks.offsets[held.layer] ?? 0,
      colored,
      drawnMarksOf(inputs, held, colored.length),
    )
    segments.forEach(({ start, end, px }, piece) => {
      const key = `laneTrack:${specLane}${piece ? `:${piece}` : ''}`
      cells.set(key, cell)
      layers.push({
        kind: 'laneTrack',
        key,
        row,
        top,
        height,
        entry: held.layer,
        start,
        end,
        px,
      })
    })
  }
  return { cells, layers }
}

/** The bp of a piece that lies inside `[lo, hi]` stack px, if any does. */
export function visibleBpOf(
  { start, end, px }: LaneTrackPlacement['segments'][number],
  [lo, hi]: readonly [number, number],
) {
  const [a, b] = px
  const from = Math.max(lo, Math.min(a, b))
  const to = Math.min(hi, Math.max(a, b))
  const bpAt = (x: number) =>
    a === b ? start : start + ((x - a) / (b - a)) * (end - start)
  return to > from
    ? ([
        Math.floor(Math.min(bpAt(from), bpAt(to))),
        Math.ceil(Math.max(bpAt(from), bpAt(to))),
      ] as const)
    : undefined
}

/** An entry's `encoding.y.scale` and `origin`, as written. */
export interface LaneTrackScaleSetting {
  type: MarkValueScaleType
  domainMin: number | undefined
  domainMax: number | undefined
  zero: boolean
  fenceQuantile: number
  constant: number
  origin: number
}

export interface LaneTrackScaleInputs extends LaneTrackDrawInputs {
  settings: readonly LaneTrackScaleSetting[]
  /** the stack px the view shows, once it settles */
  visiblePx: readonly [number, number]
}

/**
 * Each entry's y scale and row count, one per entry shared by every lane: the
 * `y` of its drawing marks over the bp each lane shows, unioned across the
 * lanes, fenced and nice-rounded inside the pinned ends as the mark display
 * resolves its own scale, widened to `origin` where a bar grows from it. The
 * rows a rect stacks in are the most any lane packs.
 */
export function laneTrackScalesOf(inputs: LaneTrackScaleInputs) {
  const { placements, marks, coloredLayersOf, settings, visiblePx } = inputs
  const layerCount = settings.length
  const spans = Array.from({ length: layerCount }, (): VisibleLayer[] => [])
  const highest = Array.from({ length: layerCount }, () => 0)
  const drawing = Array.from({ length: layerCount }, () => new Set<number>())
  for (const { held, segments } of placements) {
    const colored = coloredLayersOf(held)
    const drawn = drawnMarksOf(inputs, held, colored.length)
    const offset = marks.offsets[held.layer] ?? 0
    const entrySpans = spans[held.layer]
    if (entrySpans) {
      highest[held.layer] = Math.max(
        highest[held.layer]!,
        highestRow(colored, drawn),
      )
      colored.forEach((layer, i) => {
        if (drawn[i]) {
          drawing[held.layer]!.add(offset + i)
        }
        if (drawn[i] && marks.entries[offset + i]?.valued && layer.count > 0) {
          for (const segment of segments) {
            const visible = visibleBpOf(segment, visiblePx)
            if (visible) {
              entrySpans.push({
                visStart: visible[0],
                visEnd: visible[1],
                data: { index: 0, layer },
              })
            }
          }
        }
      })
    }
  }
  return settings.map((setting, layer) => {
    const types = [...drawing[layer]!].map(i => marks.entries[i]!.type)
    const { type, origin, zero } = setting
    const range = visibleLayersDomain(spans[layer]!, {
      quantile: setting.fenceQuantile,
      zero,
      reached:
        types.includes('bar') && baselineReached(origin, type) ? [origin] : [],
    })
    const domain =
      range &&
      getNiceDomain({
        domain: range,
        bounds: [setting.domainMin, setting.domainMax],
        scaleType: type,
        zero,
      })
    return {
      domain,
      scaleType: type,
      symlogConstant: domain
        ? resolveSymlogConstant(domain[0], domain[1], setting.constant)
        : 1,
      origin,
      rowCount: highest[layer]! + 1,
      drawing: [...drawing[layer]!],
    }
  })
}

export type LaneTrackScale = ReturnType<typeof laneTrackScalesOf>[number]

/**
 * Stack px through the lane's screen map, sorted since a mirrored lane hands
 * the ends crossed.
 */
export function laneTrackBlockSpan(
  px: readonly [number, number],
  map: { scale: number; offset: number },
) {
  const a = map.scale * px[0] + map.offset
  const b = map.scale * px[1] + map.offset
  return {
    screenStartPx: Math.min(a, b),
    screenEndPx: Math.max(a, b),
    reversed: a > b,
  }
}

const hitMarks = new WeakMap<
  readonly MarkEntry[],
  ReturnType<typeof buildMarkList>
>()

/**
 * The lane tracks' marks as the mark display's hit test reads them, over a
 * strip's own payload and render state; one list per entry list.
 */
export function laneHitMarksOf(entries: readonly MarkEntry[]) {
  const held = hitMarks.get(entries)
  const marks = held ?? buildMarkList(entries).filter(m => !m.spansView)
  if (!held) {
    hitMarks.set(entries, marks)
  }
  return marks
}

const hitIndexed = new WeakMap<StoredLayer, StoredLayer>()

/**
 * A strip's payload with each layer's Flatbush built, on the first hover
 * that reaches it rather than for every lane as it lands.
 */
export function hitIndexedRegion(data: MarkRegionData): MarkRegionData {
  const layers: StoredLayer[] = []
  data.layers.forEach((layer, i) => {
    const indexed = hitIndexed.get(layer) ?? withHitIndex(layer)
    hitIndexed.set(layer, indexed)
    layers[i] = indexed
  })
  return { ...data, layers }
}
