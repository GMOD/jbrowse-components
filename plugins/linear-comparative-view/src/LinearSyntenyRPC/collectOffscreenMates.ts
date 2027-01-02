import {
  comparativeFilter,
  createAttributeChannels,
  cumBpInEntry,
  findRegionEntries,
  makeStringDict,
  renameDictLane,
  wholePicks,
  writeFeatureChannels,
} from '@jbrowse/synteny-core'

import type { Feature } from '@jbrowse/core/util'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'
import type {
  AttributeRange,
  BpRegionIndex,
  FilterExtras,
  PickLane,
  PlacedBlock,
} from '@jbrowse/synteny-core'

// The alignments anchored in a fetch whose mate lands outside every region the
// facing view displays: counted per contig, and placed on the axis they do
// have so something can be drawn where they are. `counts` includes the
// alignments the placed lanes have no entry for, since a block can fall
// outside every displayed region of its own refName and still go somewhere.
export interface OffscreenMateData {
  mateRefNameDict: string[]
  // per dict id
  counts: Uint32Array
  // per dict id: the sequence those alignments cover, which is what the hover
  // leads with and what the strip ranks a stretch by
  alignedBp: Float64Array
  // per placed alignment: its span on this axis in cumBp, clamped to the
  // displayed region
  starts: Float64Array
  ends: Float64Array
  mateRefNameIds: Uint32Array
  // the block's own bp length before the clamp, which is what a `length`
  // filter reads
  lengths: Float32Array
  // where it lands on the contig it names, in that contig's own bp: there is
  // no ruler on this side to make a cumBp against. ArrayLike because the
  // culled lane hands the feature table's own uint32 lanes here.
  mateStarts: ArrayLike<number>
  mateEnds: ArrayLike<number>
}

// The worker's marks, with what a `filter` reads of each placed alignment
// beyond its length: the orientation, the contig it is anchored on (this
// axis's), and the track's channels, as the ribbons carry them
export interface FetchedOffscreenMates extends OffscreenMateData {
  // 1 on the entry an alignment is tallied under in `counts` and `alignedBp`,
  // and 0 on its marks in further displayed regions
  tallied: Uint8Array
  // the feature row whose ribbon draws the rest of the alignment, or -1 where
  // nothing of it draws. The alignment is tallied here and not by its ribbon.
  ribbonFeatureIdx: Int32Array
  strands: Int8Array
  refNameDict: string[]
  refNameIds: Uint32Array
  attributes: Record<string, Float32Array>
  attributeRanges: Record<string, AttributeRange>
}

export function emptyOffscreenMates(): FetchedOffscreenMates {
  return {
    mateRefNameDict: [],
    counts: new Uint32Array(0),
    alignedBp: new Float64Array(0),
    starts: new Float64Array(0),
    ends: new Float64Array(0),
    mateRefNameIds: new Uint32Array(0),
    lengths: new Float32Array(0),
    mateStarts: new Float64Array(0),
    mateEnds: new Float64Array(0),
    tallied: new Uint8Array(0),
    ribbonFeatureIdx: new Int32Array(0),
    strands: new Int8Array(0),
    refNameDict: [],
    refNameIds: new Uint32Array(0),
    attributes: {},
    attributeRanges: {},
  }
}

interface SpanOnContig {
  refName: string
  start: number
  end: number
}

// A collector rather than a second pass, so a whole-genome PAF does not hold
// one object per dropped alignment until the loop ends. The placed features
// are kept by reference, already alive in the fetch, for their channels.
export function createOffscreenMateCollector(
  queryIndex: BpRegionIndex,
  channelNames: readonly string[],
) {
  const mateRefNameDict = makeStringDict()
  const refNameDict = makeStringDict()
  const counts: number[] = []
  const alignedBp: number[] = []
  const starts: number[] = []
  const ends: number[] = []
  const mateRefNameIds: number[] = []
  const refNameIds: number[] = []
  const strands: number[] = []
  const lengths: number[] = []
  const mateStarts: number[] = []
  const mateEnds: number[] = []
  const placed: Feature[] = []
  const tallied: number[] = []
  const ribbonFeatureIdx: number[] = []
  let last: Feature | undefined

  return {
    // `anchor` is the end on this axis, which for a flipped alignment is not
    // the feature's own span; the feature is read for its strand and channels.
    // `shown` is the part of the anchor to mark, in `unpairedIn` alone where it
    // was cut to one region, and the rest has a ribbon or a mark of its own: an
    // alignment added part by part is tallied once. `ribbon` is the feature row
    // drawing the rest of it, if any does.
    add(
      feature: Feature,
      anchor: SpanOnContig,
      mate: SpanOnContig,
      shown: Pick<PlacedBlock, 'start' | 'end' | 'unpairedIn'> = anchor,
      ribbon = -1,
    ) {
      const { refName, start, end } = anchor
      const id = mateRefNameDict.idFor(mate.refName)
      const length = Math.abs(end - start)
      let first = feature !== last
      last = feature
      if (first) {
        counts[id] = (counts[id] ?? 0) + 1
        alignedBp[id] = (alignedBp[id] ?? 0) + length
      }
      const entries = shown.unpairedIn
        ? [shown.unpairedIn]
        : findRegionEntries(
            queryIndex,
            refName,
            Math.min(shown.start, shown.end),
            Math.max(shown.start, shown.end),
          )
      for (const entry of entries) {
        const a = cumBpInEntry(entry, shown.start)
        const b = cumBpInEntry(entry, shown.end)
        starts.push(Math.min(a, b))
        ends.push(Math.max(a, b))
        mateRefNameIds.push(id)
        refNameIds.push(refNameDict.idFor(refName))
        strands.push(feature.get('strand') ?? 0)
        lengths.push(length)
        mateStarts.push(Math.min(mate.start, mate.end))
        mateEnds.push(Math.max(mate.start, mate.end))
        placed.push(feature)
        tallied.push(first ? 1 : 0)
        ribbonFeatureIdx.push(ribbon)
        first = false
      }
    },
    finish(): FetchedOffscreenMates {
      const channels = createAttributeChannels(channelNames, placed.length)
      for (const [i, feature] of placed.entries()) {
        writeFeatureChannels(channels.list, i, feature)
      }
      return {
        mateRefNameDict: mateRefNameDict.dict,
        counts: Uint32Array.from(counts),
        alignedBp: Float64Array.from(alignedBp),
        starts: Float64Array.from(starts),
        ends: Float64Array.from(ends),
        mateRefNameIds: Uint32Array.from(mateRefNameIds),
        lengths: Float32Array.from(lengths),
        mateStarts: Float64Array.from(mateStarts),
        mateEnds: Float64Array.from(mateEnds),
        tallied: Uint8Array.from(tallied),
        ribbonFeatureIdx: Int32Array.from(ribbonFeatureIdx),
        strands: Int8Array.from(strands),
        refNameDict: refNameDict.dict,
        refNameIds: Uint32Array.from(refNameIds),
        ...channels.finish(placed.length),
      }
    },
  }
}

// Rewrite the contig names out of the adapter's namespace into the
// assembly's canonical one. The mates name contigs nobody requested, so they
// arrive spelled the way the file spells them (REFNAME_NAMESPACES.md). The
// two lanes take opposite resolvers: `offscreenMates` names target-axis mates
// on query-axis anchors and `targetOffscreenMates` the reverse. `counts` is
// one entry per mate contig, so a collapse sums it where the per-feature lane
// reindexes.
export function renameOffscreenMates(
  data: FetchedOffscreenMates,
  {
    mate,
    anchor,
  }: {
    mate: (refName: string) => string
    anchor: (refName: string) => string
  },
): FetchedOffscreenMates {
  const anchors = renameDictLane({
    dict: data.refNameDict,
    ids: data.refNameIds,
    canonical: anchor,
  })
  const { dict, ids, remap } = renameDictLane({
    dict: data.mateRefNameDict,
    ids: data.mateRefNameIds,
    canonical: mate,
  })
  const renamed = {
    ...data,
    refNameDict: anchors.dict,
    refNameIds: anchors.ids,
    mateRefNameDict: dict,
    mateRefNameIds: ids,
  }
  if (dict.length === data.mateRefNameDict.length) {
    return renamed
  }
  const counts = new Uint32Array(dict.length)
  const alignedBp = new Float64Array(dict.length)
  for (let i = 0; i < remap.length; i++) {
    const to = remap[i]!
    counts[to] = counts[to]! + (data.counts[i] ?? 0)
    alignedBp[to] = alignedBp[to]! + (data.alignedBp[i] ?? 0)
  }
  return { ...renamed, counts, alignedBp }
}

// The entries left once `refused` is dropped, and the contig tallies less
// what the refused ones counted
function withoutEntries(
  data: FetchedOffscreenMates,
  refused: readonly number[],
): FetchedOffscreenMates {
  const counts = Uint32Array.from(data.counts)
  const alignedBp = Float64Array.from(data.alignedBp)
  const dropped = new Uint8Array(data.starts.length)
  for (const i of refused) {
    if (data.tallied[i]) {
      const id = data.mateRefNameIds[i]!
      counts[id] = counts[id]! - 1
      alignedBp[id] = alignedBp[id]! - data.lengths[i]!
    }
    dropped[i] = 1
  }
  const kept = Array.from(data.starts.keys()).filter(i => !dropped[i])
  return {
    ...data,
    counts,
    alignedBp,
    starts: Float64Array.from(kept, i => data.starts[i]!),
    ends: Float64Array.from(kept, i => data.ends[i]!),
    mateRefNameIds: Uint32Array.from(kept, i => data.mateRefNameIds[i]!),
    lengths: Float32Array.from(kept, i => data.lengths[i]!),
    mateStarts: Float64Array.from(kept, i => data.mateStarts[i]!),
    mateEnds: Float64Array.from(kept, i => data.mateEnds[i]!),
    tallied: Uint8Array.from(kept, i => data.tallied[i]!),
    ribbonFeatureIdx: Int32Array.from(kept, i => data.ribbonFeatureIdx[i]!),
    strands: Int8Array.from(kept, i => data.strands[i]!),
    refNameIds: Uint32Array.from(kept, i => data.refNameIds[i]!),
    attributes: Object.fromEntries(
      Object.entries(data.attributes).map(([name, lane]) => [
        name,
        Float32Array.from(kept, i => lane[i]!),
      ]),
    ),
  }
}

const NONE_HIDDEN: ReadonlySet<number> = new Set()

type MateFilterArgs = {
  axis: 'query' | 'target'
  // the query row's zoom and the target row's, which the automatic floor reads
  // a mark's width at
  zooms?: readonly number[]
  // the automatic floor, and the picked sequences it draws whole as they lie on
  // the marks
  floorPx?: number
  wholeIn?: (lanes: FetchedOffscreenMates) => PickLane | undefined
} & Omit<FilterExtras, 'lengthOf' | 'widerEndPxOf' | 'floored'>

/**
 * The view's `filter` over the placed entries, tested as the ribbons are, or
 * undefined to admit all. `axis` is the one the entries are placed on: on
 * the target axis the anchored contig is the alignment's target and the mate
 * its query.
 */
export function offscreenMateFilter(
  data: FetchedOffscreenMates,
  predicates: readonly FieldPredicate[],
  { axis, zooms, floorPx = 0, wholeIn, ...extras }: MateFilterArgs,
) {
  const lanes =
    axis === 'query'
      ? data
      : {
          ...data,
          refNameDict: data.mateRefNameDict,
          refNameIds: data.mateRefNameIds,
          mateRefNameDict: data.refNameDict,
          mateRefNameIds: data.refNameIds,
        }
  const lengthOf = (i: number) => data.lengths[i]!
  const widerEndPxOf = zooms
    ? (i: number) =>
        Math.max(
          data.lengths[i]! / zooms[axis === 'query' ? 0 : 1]!,
          (data.mateEnds[i]! - data.mateStarts[i]!) /
            zooms[axis === 'query' ? 1 : 0]!,
        )
    : undefined
  // a chromosome with no ribbon here reads as whole, so its marks are judged by
  // their own lengths
  const pick = wholeIn?.(lanes)
  const whole =
    pick && widerEndPxOf
      ? wholePicks(pick, data.starts.length, lengthOf, widerEndPxOf, floorPx)
          .names
      : []
  return comparativeFilter(predicates, lanes, {
    ...extras,
    lengthOf,
    floored: pick && (i => !whole.includes(pick.names[pick.at(i)]!)),
    widerEndPxOf,
  })
}

/**
 * The placed entries the view's `filter` admits, each refused one taken off
 * its contig's tallies too, as the culled ribbons' marks drop theirs. An
 * entry the worker could not place has no lanes and keeps counting. The marks
 * of a `hidden` feature row go with its ribbon.
 */
export function admittedOffscreenMates(
  data: FetchedOffscreenMates,
  predicates: readonly FieldPredicate[],
  args: MateFilterArgs,
  hidden: ReadonlySet<number> = NONE_HIDDEN,
): FetchedOffscreenMates {
  const passes = offscreenMateFilter(data, predicates, args)
  const refused =
    passes || hidden.size > 0
      ? Array.from(data.starts.keys()).filter(
          i => hidden.has(data.ribbonFeatureIdx[i]!) || passes?.(i) === false,
        )
      : []
  return refused.length > 0 ? withoutEntries(data, refused) : data
}
