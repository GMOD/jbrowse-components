import { adapterConfigCacheKey } from '@jbrowse/core/data_adapters/dataAdapterCache'
import { abgrToCssRgba, cssColorToABGR } from '@jbrowse/core/util/colorBits'
import { withHitIndex } from '@jbrowse/core/util/markEncoding'
import { sameItems } from '@jbrowse/core/util/sameStrings'
import { toTrackConfigEntry } from '@jbrowse/core/util/tracks'
import {
  allSkippedReason,
  skippedFeatures,
} from '@jbrowse/display-kit/SkippedFeaturesIndicator'
import {
  AUTO_FORCE_LOAD_BP,
  bytesTooLargeReason,
  resolveByteLimit,
} from '@jbrowse/display-kit/regionTooLargeUtils'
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
import { GENE_LABEL_FONT_PX } from './laneLabels.ts'
import { isSpacer } from './laneTrackRules.ts'

import type { HeldLane, LaneFetchSpec, LaneWindow } from './laneFetch.ts'
import type { Lane } from './laneStack.ts'
import type { LaneTrackRuleEntry } from './laneTrackRules.ts'
import type { FetchRegion, LaneSegment } from './layoutMultiWay.ts'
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

// a hover's first line under the strip's name; a bin has none
const HOVER_NAME_FIELD = 'name'

export interface LaneTrackSource {
  source: string
  adapterConfig: Record<string, unknown>
}

/** An entry's `fetchSizeLimit` and `forceLoad`, as the byte gate reads them. */
export interface LaneTrackGate {
  configForceLoad: boolean
  configuredFetchSizeLimit: number | undefined
  writtenFetchSizeLimit: number | undefined
}

export interface LaneTrackFetchSpec extends LaneFetchSpec {
  layer: number
  adapterConfig: Record<string, unknown>
  region: FetchRegion
  bpPerPx: number
  requests: LayerRequest[]
  /** absent under `forceLoad` */
  byteLimit: number | undefined
}

export interface HeldLaneTrack extends HeldLane {
  assemblyName: string
  layer: number
  region: FetchRegion
  channels: EncodedChannels[]
  /** the bytes the region would have read, where the byte gate refused it */
  refusedBytes?: number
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
        })
      }
    }
    if (template) {
      for (const lane of lanes) {
        if (!out.has(lane)) {
          out.set(lane, {
            source: 'fromSequence',
            adapterConfig: template,
          })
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

/**
 * The bytes a strip may fetch for one region, resolved as a gated display
 * resolves its own; `undefined` where nothing may refuse it.
 */
function stripByteLimit(
  {
    configForceLoad,
    configuredFetchSizeLimit,
    writtenFetchSizeLimit,
  }: LaneTrackGate,
  adapterConfig: Record<string, unknown>,
  spanBp: number,
) {
  const { fetchSizeLimit } = adapterConfig
  return configForceLoad
    ? undefined
    : resolveByteLimit({
        writtenFetchSizeLimit,
        adapterFetchSizeLimit:
          typeof fetchSizeLimit === 'number' ? fetchSizeLimit : undefined,
        configFetchSizeLimit: configuredFetchSizeLimit,
        belowForceLoadFloor: spanBp < AUTO_FORCE_LOAD_BP,
      })
}

export interface LaneTrackFetchInputs {
  layers: readonly { marks: readonly MarkConfig[] }[]
  gates: readonly LaneTrackGate[]
  sources: readonly Map<string, LaneTrackSource>[]
  windows: ReadonlyMap<string, LaneWindow>
}

/**
 * A lane track's marks share no steps and inherit no color: the entry declares
 * neither, and the display's `encoding.color` paints the genes (ADR-248). The
 * limit is in the key, so raising `fetchSizeLimit` reads a refused strip.
 */
export function laneTrackFetchSpecsOf({
  layers,
  gates,
  sources,
  windows,
}: LaneTrackFetchInputs) {
  const specs: LaneTrackFetchSpec[] = []
  layers.forEach(({ marks }, layer) => {
    const channels = markChannelsOf(marks)
    for (const [assemblyName, window] of windows) {
      const from = sources[layer]?.get(assemblyName)
      if (!from) {
        continue
      }
      const { spanBp, stripRegions } = window
      const byteLimit = stripByteLimit(
        gates[layer]!,
        from.adapterConfig,
        spanBp,
      )
      const bpPerPx = laneTrackBpPerPx(window.bpPerPx)
      const requests = layerRequestsOf(
        marks,
        channels,
        bpPerPx,
        [],
        undefined,
        undefined,
        HOVER_NAME_FIELD,
      )
      const signature = JSON.stringify(requests)
      const adapterKey = adapterConfigCacheKey(from.adapterConfig)
      stripRegions.forEach((region, i) => {
        specs.push({
          lane: laneTrackSpecLane(assemblyName, layer, i),
          key: `${from.source}|${adapterKey}@${regionKey(region)}@${bpPerPx}@${signature}@${byteLimit}`,
          assemblyName,
          layer,
          adapterConfig: from.adapterConfig,
          region,
          bpPerPx,
          requests,
          byteLimit,
        })
      })
    }
  })
  return specs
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
  segments: LaneSegment[]
}

export interface LaneTrackPlacementInputs {
  lanes: readonly Lane[]
  heights: readonly number[]
  held: ReadonlyMap<string, HeldLaneTrack>
}

/**
 * Each payload's region placed on its lane; a payload whose lane or contig no
 * longer draws is left out.
 */
export function laneTrackPlacementsOf({
  lanes,
  heights,
  held: heldByLane,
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
    const segments = lane.segmentsOf(refName, start, end)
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

/** What a mark naming no color paints in a strip: the ribbons own the blues. */
export const UNSET_STRIP_COLOR: ColorSource = {
  kind: 'constant',
  color: cssColorToABGR('#757575'),
}

/** The color an entry's strip is known by: its first mark painting just one. */
export function constantStripColor(colors: readonly ColorSource[] = []) {
  const constant = colors.find(color => color.kind === 'constant')
  return constant && abgrToCssRgba(constant.color)
}

/** What keeps a strip from drawing all it was asked to in a lane. */
export interface LaneStripTrouble {
  layer: number
  lane: string
  /** what the band prints, where nothing at all draws in it */
  text?: string
  /**
   * what the display's notices add; none for a genome the entry has no track
   * for, which a track of a few genomes means, or the session does not hold
   */
  notices: string[]
}

export interface LaneStripTroublesInputs {
  layers: readonly Pick<
    LaneTrackRuleEntry,
    'name' | 'tracks' | 'fromSequence'
  >[]
  lanes: readonly Pick<Lane, 'assemblyName'>[]
  sources: readonly Map<string, LaneTrackSource>[]
  specs: readonly LaneTrackFetchSpec[]
  held: ReadonlyMap<string, HeldLaneTrack>
  /** a placed lane whose genome the session does not hold, which reads nothing */
  isMissing: (lane: string) => boolean
}

/** Each mark whose every feature was skipped, and what the features lack. */
function skippedMarks(answers: readonly HeldLaneTrack[]) {
  const marks = Math.max(0, ...answers.map(({ channels }) => channels.length))
  return Array.from({ length: marks }, (_, mark) =>
    allSkippedReason(
      skippedFeatures(
        answers.map(({ channels, request }) =>
          channels.slice(mark, mark + 1).map(channel => ({
            ...channel,
            field: request?.layers[mark]?.encoding.y,
          })),
        ),
      ),
    ),
  ).flatMap((reason, mark) => (reason === undefined ? [] : [{ mark, reason }]))
}

function answerTroubles(
  answers: readonly HeldLaneTrack[],
  complete: boolean,
): Omit<LaneStripTrouble, 'layer' | 'lane'> | undefined {
  const refused = answers.flatMap(({ refusedBytes }) => refusedBytes ?? [])
  const failed = answers.find(({ error }) => error !== undefined)
  const skipped = skippedMarks(answers)
  const draws = answers.some(({ channels }) =>
    channels.some(({ count }) => count > 0),
  )
  const notices = [
    ...(refused.length > 0
      ? [
          'asks for more data than its fetchSizeLimit: zoom in, or set forceLoad on the entry',
        ]
      : []),
    ...(failed ? [`failed to load: ${failed.error}`] : []),
    ...skipped.map(
      ({ mark, reason }) => `marks.${mark} skipped every feature: ${reason}`,
    ),
  ]
  const text =
    refused.length > 0
      ? bytesTooLargeReason(Math.max(...refused))
      : failed
        ? 'Failed to load'
        : skipped[0] && `Every feature skipped: ${skipped[0].reason}`
  return notices.length > 0
    ? { notices, ...(complete && !draws ? { text } : {}) }
    : undefined
}

/**
 * Every strip that draws less than it was asked to for a reason its reader can
 * act on: no track for the genome, no such genome in the session, or a read that
 * was refused, failed or held no feature a mark could place. A strip still loading, or read and empty, has
 * none. An answer counts until the next one lands, as what it holds stays drawn.
 */
export function laneStripTroublesOf({
  layers,
  lanes,
  sources,
  specs,
  held,
  isMissing,
}: LaneStripTroublesInputs) {
  const answersOf = new Map<string, (HeldLaneTrack | undefined)[]>()
  for (const { lane, layer, assemblyName } of specs) {
    const strip = `${layer}\u0000${assemblyName}`
    answersOf.set(strip, [...(answersOf.get(strip) ?? []), held.get(lane)])
  }
  return sources.flatMap((source, layer) =>
    isSpacer(layers[layer]!)
      ? []
      : lanes.flatMap(({ assemblyName: lane }): LaneStripTrouble[] => {
          if (!source.has(lane)) {
            return [
              { layer, lane, text: 'No track for this genome', notices: [] },
            ]
          }
          if (isMissing(lane)) {
            // a genome let go keeps the strip it had until the next fetch
            const draws = [...held.values()].some(
              answer =>
                answer.layer === layer &&
                answer.assemblyName === lane &&
                answer.channels.some(({ count }) => count > 0),
            )
            return draws
              ? []
              : [
                  {
                    layer,
                    lane,
                    text: 'Add this genome as an assembly to draw this strip',
                    notices: [],
                  },
                ]
          }
          const asked = answersOf.get(`${layer}\u0000${lane}`) ?? []
          const answers = asked.filter(answer => answer !== undefined)
          const trouble = answerTroubles(
            answers,
            answers.length === asked.length,
          )
          return trouble ? [{ layer, lane, ...trouble }] : []
        }),
  )
}

// past this a notice counts the lanes it is about
const NAMED_LANES = 3

/** The troubles the display's notices say, lanes in the same one together. */
export function laneStripNotices(
  troubles: readonly LaneStripTrouble[],
  labelOf: (lane: string) => string,
) {
  const lanesOf = new Map<string, string[]>()
  for (const { layer, lane, notices } of troubles) {
    for (const notice of notices) {
      const line = `laneTracks.${layer} ${notice}`
      lanesOf.set(line, [...(lanesOf.get(line) ?? []), labelOf(lane)])
    }
  }
  return [...lanesOf].map(([line, lanes]) => {
    const rest = lanes.length - NAMED_LANES
    return `${line} (${lanes.slice(0, NAMED_LANES).join(', ')}${rest > 0 ? ` and ${rest} more` : ''})`
  })
}

export interface LaneStripNote {
  key: string
  text: string
  top: number
  fontSize: number
}

// under this a note is not read
const MIN_NOTE_FONT_PX = 7

/** Each trouble's words, centred in the band it leaves blank, in stack px. */
export function laneStripNotesOf(
  troubles: readonly LaneStripTrouble[],
  lanes: readonly Pick<Lane, 'assemblyName' | 'layerTop'>[],
  heights: readonly number[],
) {
  const topsOf = new Map(
    lanes.map(({ assemblyName, layerTop }) => [
      assemblyName,
      layerBandTops(layerTop, heights),
    ]),
  )
  return troubles.flatMap(({ layer, lane, text }): LaneStripNote[] => {
    const top = topsOf.get(lane)?.[layer]
    const height = heights[layer] ?? 0
    const fontSize = Math.min(GENE_LABEL_FONT_PX, height)
    return text === undefined ||
      top === undefined ||
      fontSize < MIN_NOTE_FONT_PX
      ? []
      : [
          {
            key: `${layer}:${lane}`,
            text,
            top: top + (height - fontSize) / 2,
            fontSize,
          },
        ]
  })
}

// three figures, and a power of ten where the digits alone run past eight
// characters
function rangeEnd(n: number) {
  const size = Math.abs(n)
  return size !== 0 && (size >= 1e5 || size < 1e-3)
    ? n
        .toExponential(size >= 1e10 || size < 1e-9 ? 1 : 2)
        .replace('+', '')
        .replace(/\.?0*e/, 'e')
    : `${Number(n.toPrecision(3))}`
}

/** As wide as a strip's range prints, which the key row keeps room for. */
export const WIDEST_RANGE_TEXT = '-0.00123–-0.00123'

export function laneTrackRangeText(
  domain: readonly [number, number] | undefined,
) {
  return domain ? domain.map(rangeEnd).join('–') : ''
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
  { start, end, px }: LaneSegment,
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
      scaleType: type,
      symlogConstant: setting.constant,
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

const hitIndexed = new WeakMap<MarkRegionData, MarkRegionData>()

/**
 * A strip's payload with each layer's Flatbush built, on the first hover
 * that reaches it rather than for every lane as it lands, and kept for the
 * pointer moves after it.
 */
export function hitIndexedRegion(data: MarkRegionData) {
  const held = hitIndexed.get(data)
  const layers: StoredLayer[] = []
  if (!held) {
    data.layers.forEach((layer, i) => {
      layers[i] = withHitIndex(layer)
    })
  }
  const indexed = held ?? { ...data, layers }
  hitIndexed.set(data, indexed)
  return indexed
}
