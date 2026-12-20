import { readIdAt } from '@jbrowse/alignments-core'
import { OVERFLOW_GROUP_KEY, overflowLabel } from '@jbrowse/core/util/groupKeys'
import { NO_HIDDEN_GROUPS } from '@jbrowse/display-kit/HiddenGroupsMixin'

import {
  joinEnds,
  mergeJunctions,
  stripJunctionKeys,
} from '../features/junctions/junctions.ts'
import { getOrCreate } from '../shared/util.ts'

import type {
  GroupedAlignmentsResult,
  WorkerPileupData,
} from '../RenderAlignmentDataRPC/types.ts'
import type { CanonicalRefName } from '../features/arcs/arcTypes.ts'
import type {
  MergedJunction,
  RegionJunctions,
} from '../features/junctions/junctions.ts'
import type { InsertSizeBand } from '../shared/insertSizeStats.ts'
import type { ReadSlot } from '../shared/readSlot.ts'
import type { JunctionFilter } from '../shared/types.ts'
import type { JunctionsPlacement } from './constants.ts'
import type { GroupId } from '@jbrowse/core/util/groupKeys'

export { NO_HIDDEN_GROUPS }

// The one place the `rpcDataMap` → groups nested walk is spelled; every scan
// below and the model's `.some`/max getters iterate it rather than re-nesting
// the two loops. Yields in worker emit order, an ungrouped fetch being the
// single-group ('') case per region.
//
// `hidden` is the display's `hiddenGroups`, so a dropped lane stays out of
// the derivations shared across the visible ones (coverage domain, color legend,
// junctions strip).
export function* eachGroup(
  rpcDataMap: ReadonlyMap<number, GroupedAlignmentsResult>,
  hidden: ReadonlySet<string> = NO_HIDDEN_GROUPS,
) {
  for (const [displayedRegionIndex, grouped] of rpcDataMap) {
    for (const { key, label, data, mergedKeys } of grouped.groups) {
      if (!hidden.has(key)) {
        yield { displayedRegionIndex, key, label, data, mergedKeys }
      }
    }
  }
}

export interface LoadedJunctionsOpts {
  filter: JunctionFilter
  // refName of the region each `rpcDataMap` key was fetched from — the display
  // reads it off `loadedRegions`, which is keyed the same way and updates with
  // the fetch, not with pan. Required rather than defaulted: without it every
  // chromosome on screen shares one bp number line, and junctions on different
  // ones read as interleaving.
  refNameFor: (displayedRegionIndex: number) => string
  hidden?: ReadonlySet<string>
  // names a split read's partner reference, as the geometry's merge names it
  canonicalRefName?: CanonicalRefName
  // Whether the band can hang a junction (`junctionHangs`), which changes
  // with navigation and the fetch and not with pan: one it cannot hangs
  // nowhere and reserves nothing. Every junction may hang when absent.
  hangs?: (j: MergedJunction) => boolean
}

// Per group, the junctions its loaded regions' copies merge into and the
// filter passes, by `junctionKey`, less any the band cannot hang. Genomic bp
// over every *loaded* region, so it depends only on `rpcDataMap` and the
// displayed regions, never on pan: what passes a filter here is what the
// band may draw (`junctionSections`), and what lays the strip out.
//
// 'auto' pools a group's junctions across its regions before assigning sides,
// so the merge pools the same way — a pair interleaving across two
// collapsed-intron regions of one group still reserves the strip. A join
// between references is filed over every lane, hidden ones included
// (`joinEnds`), so a read whose pieces a facet splits draws in one lane.
export function loadedJunctionsByGroup(
  rpcDataMap: ReadonlyMap<number, GroupedAlignmentsResult>,
  opts: LoadedJunctionsOpts,
) {
  const { filter, refNameFor, hidden, canonicalRefName, hangs } = opts
  const byGroup = junctionsRegionsByGroup(rpcDataMap, refNameFor)
  const joins = joinEnds([...byGroup.values()].flat(), canonicalRefName)
  const out = new Map<string, ReadonlyMap<string, MergedJunction>>()
  for (const [key, regions] of byGroup) {
    if (!hidden?.has(key)) {
      out.set(
        key,
        new Map(
          [...mergeJunctions(regions, filter, canonicalRefName, joins)].filter(
            ([, j]) => !hangs || hangs(j),
          ),
        ),
      )
    }
  }
  return out
}

/** Each group's strip keys off its loaded junctions. */
export function stripKeysByGroup(
  loaded: ReadonlyMap<string, ReadonlyMap<string, MergedJunction>>,
  placement: JunctionsPlacement,
) {
  return new Map(
    [...loaded].map(([key, junctions]) => [
      key,
      stripJunctionKeys(junctions.values(), placement),
    ]),
  )
}

// Each group's per-region junctions arrays, tagged with the refName they were
// fetched from, hidden groups included.
function junctionsRegionsByGroup(
  rpcDataMap: ReadonlyMap<number, GroupedAlignmentsResult>,
  refNameFor: (displayedRegionIndex: number) => string,
) {
  const byGroup = new Map<string, RegionJunctions[]>()
  for (const { displayedRegionIndex, key, data } of eachGroup(rpcDataMap)) {
    getOrCreate(byGroup, key, () => []).push({
      refName: refNameFor(displayedRegionIndex),
      data,
    })
  }
  return byGroup
}

export type { GroupId } from '@jbrowse/core/util/groupKeys'

// Whether the fetch produced NAMED sections, and so whether to draw the section
// labels + dividers. Reads the data rather than the `facet` setting: chain mode
// degrades a per-read dimension to one unnamed section while `facet` stays set
// (`facetForUnit`), so the setting labels that degraded section "ungrouped".
// Every real dimension names even its catch-all bucket ('HP: none', 'No
// orientation'), which makes a non-empty label the reliable signal.
//
// Distinct from the model's `isGrouped` (>1 section), which is about the scroll
// model: grouping that yields a single section still wants its label.
export function hasNamedGroups(order: readonly GroupId[]) {
  return order.some(g => g.label !== '')
}

// Ordered, de-duplicated group identities across every fetched region, by the
// same `sectionOrder` the worker's per-region partition uses. Membership,
// order and labels are a property of the *fetch*, so deriving them straight from
// `rpcDataMap` keeps them stable across every relayout (sortColumn / softclip /
// per-group height drag) rather than recomputing them in the layout pass.
//
// The explicit re-sort is load-bearing across regions: the worker sorts each
// region on its own, and a first-seen merge would order the union by which
// region exhibited each key first — a group absent from an early region (a
// chromosome with only reverse-strand reads) sorting ahead of one it should
// follow, or an untagged group escaping last, purely from fetch layout.
//
// `hidden` drops here rather than in the caller, for the reason
// `buildRawDataByGroup` gives: this is what `groupOrder` IS, and every other
// per-group collection is keyed by that already-filtered set.
export function orderedGroups(
  rpcDataMap: ReadonlyMap<number, GroupedAlignmentsResult>,
  hidden: ReadonlySet<string> | undefined,
  compare: (a: string, b: string) => number,
): GroupId[] {
  const order = new Map<string, GroupId>()
  // The overflow lane is the one whose label a single region cannot answer for:
  // `MAX_GROUPS` is enforced per worker call, so each region merges whatever its
  // own tail was and the DRAWN lane holds the union. First-seen-wins named it for
  // whichever region happened to arrive first — "8 more values" over a lane
  // holding 15. Unioned here, where every other cross-region answer about group
  // identity is already resolved.
  const merged = new Set<string>()
  for (const { key, label, mergedKeys } of eachGroup(rpcDataMap, hidden)) {
    if (mergedKeys) {
      for (const k of mergedKeys) {
        merged.add(k)
      }
    }
    if (!order.has(key)) {
      order.set(key, { key, label })
    }
  }
  const overflow = order.get(OVERFLOW_GROUP_KEY)
  if (overflow) {
    overflow.label = overflowLabel(merged.size)
  }
  return [...order.values()].sort((a, b) => compare(a.key, b.key))
}

/**
 * The keys one region merged into its overflow lane while another kept them as
 * a lane of their own, in stacking order. The cap runs per region, so such a
 * value's reads draw in both lanes, and hiding its own lane leaves the merged
 * part drawn. Over hidden lanes too, since that merged part still draws.
 */
export function splitOverflowKeys(
  rpcDataMap: ReadonlyMap<number, GroupedAlignmentsResult>,
  compare: (a: string, b: string) => number,
) {
  const merged = new Set<string>()
  const ownLane = new Set<string>()
  for (const { key, mergedKeys } of eachGroup(rpcDataMap)) {
    if (mergedKeys) {
      for (const k of mergedKeys) {
        merged.add(k)
      }
    } else {
      ownLane.add(key)
    }
  }
  return [...merged].filter(k => ownLane.has(k)).sort(compare)
}

// Regroup the fetched `rpcDataMap` (region idx → grouped result) into group key
// → region idx → raw data. The arc compute (`computeArcsFromPileupData`) takes
// one of these per-group maps, which is what lets arcs run per group.
//
// `hidden` drops HERE, not in each consumer, and that is the point: the per-lane
// consumers look a key up by an already-filtered `groupOrder` and never noticed,
// while the cross-group walks (the arc scale pooling) each had to remember the
// rule. `rpcDataMap` stays the
// unfiltered escape hatch for anything that genuinely wants every lane.
//
// Key order is first-seen-across-regions, NOT the stacking order — the very case
// `orderedGroups` re-sorts to fix. Every consumer looks a key up by `groupOrder`,
// so nothing depends on this map's iteration order; don't start.
//
// No pinned insert-size band here: this feeds the layout, and the band is a
// color input (`withInsertSizeBand`).
export function buildRawDataByGroup(
  rpcDataMap: ReadonlyMap<number, GroupedAlignmentsResult>,
  hidden?: ReadonlySet<string>,
): Map<string, Map<number, WorkerPileupData>> {
  const out = new Map<string, Map<number, WorkerPileupData>>()
  for (const { displayedRegionIndex, key, data } of eachGroup(
    rpcDataMap,
    hidden,
  )) {
    getOrCreate(out, key, () => new Map()).set(displayedRegionIndex, data)
  }
  return out
}

const bandedCache = new WeakMap<object, { band: InsertSizeBand; out: object }>()

/**
 * `byGroup` with `band`, `normalInsertSize`'s pinned cut points, in place of
 * each region's sampled `insertSizeStats`; `byGroup` itself when none is
 * pinned. Every insert-size reader (the read fills, the arcs, the connectors,
 * the hover, the key) takes the band off the region's data, so stamping it
 * through this one function is what keeps them on one threshold.
 *
 * Applied after layout, never to its input: the band moves no read's row, so
 * pinning or moving it recolors without relaying the pileup. Each region's
 * stamped copy is memoized on the region's data and the band, so an unchanged
 * lane keeps its stamped map and objects across another lane's relayout.
 */
export function withInsertSizeBand<
  T extends { insertSizeStats?: InsertSizeBand },
>(
  byGroup: Map<string, Map<number, T>>,
  band: InsertSizeBand | undefined,
): Map<string, Map<number, T>> {
  if (!band) {
    return byGroup
  }
  const memo = <V extends object>(input: object, make: () => V): V => {
    const hit = bandedCache.get(input)
    if (hit?.band === band) {
      return hit.out as V
    }
    const out = make()
    bandedCache.set(input, { band, out })
    return out
  }
  return new Map(
    [...byGroup].map(([key, map]) => [
      key,
      memo(
        map,
        () =>
          new Map(
            [...map].map(([idx, data]) => [
              idx,
              memo(data, () => ({ ...data, insertSizeStats: band })),
            ]),
          ),
      ),
    ]),
  )
}

// Read id → which lane, which region, and which slot in that region's per-read
// arrays, so a hit-test or detail lookup can resolve a feature back to them.
// `findRead` (readLookup.ts) turns one of these entries into the read's data.
export type ReadIdIndexMap = Map<string, ReadSlot>

/**
 * `byId` holds one slot per read, enough for a lookup of the read's own
 * fields. A read fetched in two displayed regions has the same id in both and
 * is drawn in both, so `copies` lists every slot of such a read, for whatever
 * draws each copy. Only those reads get a list.
 */
export interface ReadIdIndex {
  byId: ReadIdIndexMap
  copies: ReadonlyMap<string, readonly ReadSlot[]>
}

// Each region's read ids, built once per fetched `readKeys`: a rebuild of the
// index for another region landing or a lane hidden spells no id again.
const readIdsCache = new WeakMap<
  WorkerPileupData['readKeys'],
  (string | undefined)[]
>()
function readIdsOf(data: WorkerPileupData) {
  let ids = readIdsCache.get(data.readKeys)
  if (!ids) {
    ids = Array.from({ length: data.readKeys.length }, (_, i) =>
      readIdAt(data, i),
    )
    readIdsCache.set(data.readKeys, ids)
  }
  return ids
}

// Hidden lanes drop here for `buildRawDataByGroup`'s reason plus one of its own:
// `findRead` resolves an entry through `laidOutByGroup`, built from the already
// filtered `groupOrder`, so a hidden lane's entries were unreachable by
// construction — and each cost a `readIdAt` string no lookup can reach.
export function buildReadIdIndex(
  rpcDataMap: ReadonlyMap<number, GroupedAlignmentsResult>,
  hidden?: ReadonlySet<string>,
): ReadIdIndex {
  const byId: ReadIdIndexMap = new Map()
  const copies = new Map<string, ReadSlot[]>()
  for (const { displayedRegionIndex, key, data } of eachGroup(
    rpcDataMap,
    hidden,
  )) {
    const ids = readIdsOf(data)
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i]
      if (id !== undefined) {
        const slot = { displayedRegionIndex, groupKey: key, idx: i }
        const prev = byId.get(id)
        if (prev) {
          const list = copies.get(id)
          if (list) {
            list.push(slot)
          } else {
            copies.set(id, [prev, slot])
          }
        }
        byId.set(id, slot)
      }
    }
  }
  return { byId, copies }
}
