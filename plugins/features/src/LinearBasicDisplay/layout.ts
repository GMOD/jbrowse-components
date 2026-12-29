import { compareGroupKeys } from '@jbrowse/core/util/groupKeys'
import { GROUP_LABEL_HEIGHT } from '@jbrowse/display-kit/groupLabelStyle'

import {
  applyDrawnLabelSpans,
  applyHeightScale,
  applyLayoutToRegion,
  applyStackRows,
  cloneMutableFields,
} from './applyLayout.ts'
import { pileupFadeIds } from './densityCollapse.ts'
import { clearPastEndBp, drawnRuns } from './drawnAxis.ts'
import { facetField, sectionIdsOf } from './facet.ts'
import { applyIsoformGapFloor, planIsoformGapFloor } from './isoformGapFloor.ts'
import { applyIsoformTrim } from './isoformTrim.ts'
import { rowMetrics } from './layoutInputs.ts'
import { decideRun, packGroups, prepareRunPack } from './packRef.ts'
import { OFFSCREEN_Y, isPlacedRow } from './rowPlacement.ts'
import { applySparseExonFlags } from './sparseExons.ts'
import { captureFeatureTops } from './yMorph.ts'

import type {
  FeatureDataResult,
  FlatbushItem,
} from '../RenderFeatureDataRPC/rpcTypes.ts'
import type { NamedPile } from './densityCollapse.ts'
import type { Run } from './drawnAxis.ts'
import type { IsoformGapSpread } from './isoformGapFloor.ts'
import type { IsoformBadge, IsoformTrim } from './isoformTrim.ts'
import type {
  RowMetrics,
  IsoformCountFreeInputs,
  LabelRoomFactorFreeInputs,
  LayoutInputs,
  LayoutRegionData,
  PackKnobFreeInputs,
  PackKnobs,
  PrepMetrics,
} from './layoutInputs.ts'
import type { DecidedRun, PackPrep, PackedGroup, Rows } from './packRef.ts'
import type { GroupId } from '@jbrowse/core/util/groupKeys'

// A spanning feature gets the same Y in every region it appears in, and a name
// running past its region's end clears what the next one draws.
export function computeLaidOutData(
  rpcDataMap: ReadonlyMap<number, LayoutRegionData>,
  inputs: LayoutInputs,
  prevYByFeatureId?: ReadonlyMap<string, number>,
): Map<number, FeatureDataResult> {
  return layoutRuns(rpcDataMap, inputs, prevYByFeatureId).output
}

// The row above each section's first row, spent only while there are
// sections; ungrouped is the one-section case at 0.
function sectionChipPx({
  facet,
  sectionHeadPx = GROUP_LABEL_HEIGHT,
}: Pick<LayoutInputs, 'facet' | 'sectionHeadPx'>) {
  return facet ? sectionHeadPx : 0
}

function sectionOrder({ facet }: Pick<LayoutInputs, 'facet'>) {
  return facet ? facetField(facet).compare : compareGroupKeys
}

function sectionAssignment({ facet }: Pick<LayoutInputs, 'facet'>) {
  return facet ? sectionIdsOf(facet) : undefined
}

// One `T` for each section of a run, in stacking order. Ungrouped is the
// one-section case, so nothing downstream carries an ungrouped branch.
interface RunSections<T> {
  run: Run
  clearBp: number
  sections: { id: GroupId; value: T }[]
  // The features of hidden sections, which leave the pack.
  hiddenIds: Set<string>
}

const UNGROUPED: GroupId = { key: '', label: '' }

function prepareRunSections(
  run: Run,
  clearBp: number,
  inputs: PackKnobFreeInputs,
  metrics: PrepMetrics,
  sectionOf: ((item: FlatbushItem) => GroupId) | undefined,
): RunSections<PackPrep> {
  const hiddenIds = new Set<string>()
  if (!sectionOf) {
    return {
      run,
      clearBp,
      sections: [
        {
          id: UNGROUPED,
          value: prepareRunPack(run, inputs, metrics, undefined, clearBp),
        },
      ],
      hiddenIds,
    }
  }
  const members = new Map<string, { id: GroupId; ids: Set<string> }>()
  for (const [, data] of run.regions) {
    for (const item of data.flatbushItems) {
      const id = sectionOf(item)
      if (inputs.hiddenGroupKeys?.has(id.key)) {
        hiddenIds.add(item.featureId)
        continue
      }
      let member = members.get(id.key)
      if (!member) {
        member = { id, ids: new Set() }
        members.set(id.key, member)
      }
      member.ids.add(item.featureId)
    }
  }
  const compare = sectionOrder(inputs)
  return {
    run,
    clearBp,
    sections: [...members.values()]
      .sort((a, b) => compare(a.id.key, b.id.key))
      .map(({ id, ids }) => ({
        id,
        value: prepareRunPack(run, inputs, metrics, ids, clearBp),
      })),
    hiddenIds,
  }
}

function decideSections(
  { sections, ...run }: RunSections<PackPrep>,
  inputs: LayoutInputs,
  metrics: RowMetrics,
): RunSections<DecidedRun> {
  return {
    ...run,
    sections: sections.map(({ id, value }) => ({
      id,
      value: decideRun(value, inputs, metrics),
    })),
  }
}

// The groups of each section, by its key.
type SectionGroups = ReadonlyMap<string, readonly PackedGroup[]>

// Each section packs across every run of the view.
function packSections(
  runs: readonly RunSections<DecidedRun>[],
  inputs: LayoutInputs,
  metrics: RowMetrics,
  prevYByFeatureId?: ReadonlyMap<string, number>,
  prev?: SectionGroups,
): SectionGroups {
  const bySection = Map.groupBy(
    runs.flatMap(run => run.sections),
    section => section.id.key,
  )
  return new Map(
    Array.from(bySection, ([key, sections]) => [
      key,
      packGroups(
        sections.map(section => section.value),
        inputs,
        metrics,
        prevYByFeatureId,
        prev?.get(key),
      ),
    ]),
  )
}

function rowsByRun(groups: SectionGroups | undefined) {
  const rows = new Map<DecidedRun, Rows>()
  for (const section of groups?.values() ?? []) {
    for (const group of section) {
      for (const [run, tops] of group.rows) {
        rows.set(run, tops)
      }
    }
  }
  return rows
}

// Section tops are display-wide: two contigs side by side put a strand's
// section at one y, or the chip row could name neither. Each section is as tall
// as its tallest group, and the chip row sits above its first row.
function stackSections(
  groups: SectionGroups,
  inputs: Pick<LayoutInputs, 'facet' | 'sectionHeadPx'>,
) {
  const chipPx = sectionChipPx(inputs)
  const tops = new Map<string, number>()
  let y = 0
  for (const key of [...groups.keys()].sort(sectionOrder(inputs))) {
    tops.set(key, y + chipPx)
    y += chipPx + Math.max(...groups.get(key)!.map(group => group.height))
  }
  return tops
}

// A fresh map, so a second probe cannot see the first one's offsets; the
// offscreen sentinel is kept exact rather than shifted.
function offsetRows(rows: Rows, top: number) {
  const out = new Map<string, number>()
  for (const [id, y] of rows) {
    out.set(id, isPlacedRow(y) ? y + top : y)
  }
  return out
}

// The sections of one run folded back into the single per-run layout
// every consumer reads. Feature ids are disjoint across sections, so the maps
// merge without collision; a hidden feature lands offscreen at no height.
function mergeSections(
  { sections, hiddenIds }: RunSections<DecidedRun>,
  rows: ReadonlyMap<DecidedRun, Rows>,
  tops: ReadonlyMap<string, number>,
  heightMultiplier: number,
) {
  const layoutMap = new Map<string, number>()
  const layoutHeights = new Map<string, number>()
  const droppedNameIds = new Set<string>()
  const droppedDescriptionIds = new Set<string>()
  const trims = new Map<string, IsoformTrim>()
  const badges = new Map<string, IsoformBadge>()
  const gapSpreads = new Map<string, IsoformGapSpread>()
  const features: PackPrep['features'] = new Map()
  const pileByMemberId = new Map<string, NamedPile>()
  for (const { id, value: decided } of sections) {
    const { prep } = decided
    for (const [fid, pile] of prep.pileByMemberId) {
      pileByMemberId.set(fid, pile)
    }
    for (const [fid, y] of offsetRows(rows.get(decided)!, tops.get(id.key)!)) {
      layoutMap.set(fid, y)
    }
    for (const [fid, { height }] of decided.packed) {
      layoutHeights.set(fid, height)
    }
    for (const fid of decided.droppedNameIds) {
      droppedNameIds.add(fid)
    }
    for (const fid of decided.droppedDescriptionIds) {
      droppedDescriptionIds.add(fid)
    }
    for (const [fid, trim] of decided.trimPlan.trims) {
      trims.set(fid, trim)
    }
    for (const [fid, badge] of decided.trimPlan.badges) {
      badges.set(fid, badge)
    }
    for (const [fid, spread] of planIsoformGapFloor(
      prep.stacks,
      decided.trimPlan.trims,
      heightMultiplier,
    )) {
      gapSpreads.set(fid, spread)
    }
    for (const [fid, geom] of prep.features) {
      features.set(fid, geom)
    }
  }
  for (const fid of hiddenIds) {
    layoutMap.set(fid, OFFSCREEN_Y)
    layoutHeights.set(fid, 0)
  }
  return {
    layoutMap,
    layoutHeights,
    droppedNameIds,
    droppedDescriptionIds,
    trimPlan: { trims, badges },
    gapSpreads,
    features,
    pileByMemberId,
  }
}

interface LaidOutRuns {
  runs: readonly RunSections<DecidedRun>[]
  groups: SectionGroups
  tops: ReadonlyMap<string, number>
  output: Map<number, FeatureDataResult>
}

function sameTops(
  a: ReadonlyMap<string, number>,
  b: ReadonlyMap<string, number>,
) {
  return a.size === b.size && [...a].every(([key, y]) => b.get(key) === y)
}

function sameRows(a: Rows | undefined, b: Rows) {
  return a === b || (!!a && [...b].every(([id, y]) => a.get(id) === y))
}

// The pileup fade runs here and not in the pack: the fit solve's probes pack
// a run ~10 times and read only the rows. `prev` is a layout of the same
// inputs, whose untouched runs are handed back.
function layoutRuns(
  rpcDataMap: ReadonlyMap<number, LayoutRegionData>,
  inputs: LayoutInputs,
  prevYByFeatureId?: ReadonlyMap<string, number>,
  prev?: LaidOutRuns,
): LaidOutRuns {
  const metrics = rowMetrics(inputs)
  const runs = decideRuns(rpcDataMap, inputs, prev?.runs)
  const groups = packSections(
    runs,
    inputs,
    metrics,
    prevYByFeatureId,
    prev?.groups,
  )
  const rows = rowsByRun(groups)
  const prevRows = rowsByRun(prev?.groups)
  const tops = stackSections(groups, inputs)
  const sameStack = prev && sameTops(prev.tops, tops)
  const output = new Map<number, FeatureDataResult>()
  for (const sectioned of runs) {
    const { regions, toDrawnBp } = sectioned.run
    if (
      sameStack &&
      sectioned.sections.every(({ value }) =>
        sameRows(prevRows.get(value), rows.get(value)!),
      )
    ) {
      for (const [n] of regions) {
        output.set(n, prev.output.get(n)!)
      }
      continue
    }
    const merged = mergeSections(
      sectioned,
      rows,
      tops,
      metrics.heightMultiplier,
    )
    const densityFadeIds = pileupFadeIds(
      merged.features,
      merged.layoutMap,
      inputs.bpPerPx,
    )
    // Cloned only once the packing is decided: the height probes skip the
    // clone and every rewrite below.
    for (const [n, raw] of regions) {
      if (raw.flatbushItems.length === 0) {
        continue
      }
      const cloned = cloneMutableFields(raw)
      // Before the height scale, so the trim's px and its whole label rows
      // are each spent in the unit the worker counted them in.
      applyIsoformTrim(cloned, merged.trimPlan)
      applyDrawnLabelSpans(cloned, raw.regionStart, toDrawnBp)
      applyHeightScale(cloned, metrics.heightMultiplier, metrics.labelFontPx)
      // After the scale, because the pixel it promises is a drawn one; the
      // packer reserved the same spread through `isoformGapSpreadPx`.
      applyIsoformGapFloor(cloned, merged.gapSpreads)
      applyLayoutToRegion(
        cloned,
        merged.layoutMap,
        merged.layoutHeights,
        merged.droppedNameIds,
        merged.droppedDescriptionIds,
        densityFadeIds,
        merged.pileByMemberId,
      )
      applyStackRows(cloned, raw.regionStart, toDrawnBp)
      applySparseExonFlags(cloned, inputs.bpPerPx, toDrawnBp)
      output.set(n, cloned)
    }
  }
  for (const [n, raw] of rpcDataMap) {
    if (raw.flatbushItems.length === 0) {
      // Shares the raw object so an empty region keeps its reference.
      output.set(n, raw)
    }
  }
  return { runs, groups, tops, output }
}

// The bottom of every placed row of one probe pack, so any on-screen set can
// be measured against it without packing again. Same `isPlacedRow` test and
// `measureIds` narrowing as `maxBottom`, so a probe and the committed layout
// answer the same question.
export interface PackedBottoms {
  ids: string[]
  bottoms: number[]
  // The last measurement, since a settle re-measures cached packs against an
  // on-screen set that keeps its identity while its membership holds.
  measured?: { measureIds: ReadonlySet<string> | undefined; height: number }
}

function packedBottoms(
  prepared: readonly RunSections<PackPrep>[],
  packInputs: LayoutInputs,
  metrics: RowMetrics,
): PackedBottoms {
  const runs = prepared.map(run => decideSections(run, packInputs, metrics))
  const groups = packSections(runs, packInputs, metrics)
  const rows = rowsByRun(groups)
  const tops = stackSections(groups, packInputs)
  const ids: string[] = []
  const bottoms: number[] = []
  for (const { sections } of runs) {
    for (const { id, value } of sections) {
      const top = tops.get(id.key)!
      for (const [fid, y] of rows.get(value)!) {
        if (isPlacedRow(y)) {
          ids.push(fid)
          bottoms.push(top + y + value.packed.get(fid)!.height)
        }
      }
    }
  }
  return { ids, bottoms }
}

function measuredHeight(
  packed: PackedBottoms,
  measureIds: ReadonlySet<string> | undefined,
) {
  const { measured } = packed
  if (measured && measured.measureIds === measureIds) {
    return measured.height
  }
  const { ids, bottoms } = packed
  let max = 0
  for (let i = 0; i < ids.length; i++) {
    if ((!measureIds || measureIds.has(ids[i]!)) && bottoms[i]! > max) {
      max = bottoms[i]!
    }
  }
  packed.measured = { measureIds, height: max }
  return max
}

// A probe skips `cloneMutableFields` and `applyLayoutToRegion`, and shares
// one prep, kept on the cache entry, across every knob it turns. Probe and
// commit run the identical pack over identical raw values, so the measured
// height is the committed height by construction.
export function createPackHeightProbe(
  rpcDataMap: ReadonlyMap<number, LayoutRegionData>,
  inputs: PackKnobFreeInputs,
  // Narrows only the measurement, never the pack.
  measureIds: ReadonlySet<string> | undefined,
  cache: PackHeightCache = createPackHeightCache(),
) {
  const entry = cache(rpcDataMap, inputs)
  const { packs } = entry
  return (knobs: PackKnobs) => {
    const key = `${knobs.bodyScale}:${knobs.maxIsoformsPerGene}:${knobs.labelRoomFactor}:${knobs.geneLabelRoomFactor}:${knobs.descriptionRoomFactor}:${[...(knobs.keptNameIds ?? [])].join('\0')}`
    let packed = packs.get(key)
    if (packed) {
      packs.delete(key)
    } else {
      const packInputs = { ...inputs, ...knobs }
      entry.runs ??= prepareRuns(rpcDataMap, inputs)
      packed = packedBottoms(entry.runs, packInputs, rowMetrics(packInputs))
    }
    packs.set(key, packed)
    if (packs.size > PROBE_PACK_LIMIT) {
      packs.delete(packs.keys().next().value!)
    }
    return measuredHeight(packed, measureIds)
  }
}

export function createContentHeightProbe(
  rpcDataMap: ReadonlyMap<number, LayoutRegionData>,
  inputs: LabelRoomFactorFreeInputs,
  measureIds?: ReadonlySet<string>,
  cache?: PackHeightCache,
) {
  const heightAt = createPackHeightProbe(rpcDataMap, inputs, measureIds, cache)
  return (labelRoomFactor: number | undefined, geneLabelRoomFactor?: number) =>
    heightAt({
      bodyScale: inputs.bodyScale,
      maxIsoformsPerGene: inputs.maxIsoformsPerGene,
      labelRoomFactor,
      geneLabelRoomFactor,
      keptNameIds: undefined,
      descriptionRoomFactor: undefined,
    })
}

export function createIsoformCountProbe(
  rpcDataMap: ReadonlyMap<number, LayoutRegionData>,
  inputs: IsoformCountFreeInputs,
  measureIds?: ReadonlySet<string>,
  cache?: PackHeightCache,
) {
  const heightAt = createPackHeightProbe(rpcDataMap, inputs, measureIds, cache)
  return (maxIsoformsPerGene: number) =>
    heightAt({
      bodyScale: inputs.bodyScale,
      maxIsoformsPerGene,
      labelRoomFactor: inputs.labelRoomFactor,
      geneLabelRoomFactor: inputs.geneLabelRoomFactor,
      keptNameIds: inputs.keptNameIds,
      descriptionRoomFactor: inputs.descriptionRoomFactor,
    })
}

// The runs of the view, each with the room its last name has before the next
// one's first feature, measured only for a pack that drops labels by it.
function measuredRuns(
  rpcDataMap: ReadonlyMap<number, LayoutRegionData>,
  dropsByRoom: boolean,
) {
  return drawnRuns(rpcDataMap).map((run, i, runs) => {
    const next = runs[i + 1]
    return {
      run,
      clearBp:
        next && dropsByRoom
          ? clearPastEndBp(run, next)
          : Number.POSITIVE_INFINITY,
    }
  })
}

function prepareRuns(
  rpcDataMap: ReadonlyMap<number, LayoutRegionData>,
  inputs: PackKnobFreeInputs,
) {
  const metrics = rowMetrics(inputs)
  const sectionOf = sectionAssignment(inputs)
  // a probe turns the description factor after this
  return measuredRuns(rpcDataMap, true).map(({ run, clearBp }) =>
    prepareRunSections(run, clearBp, inputs, metrics, sectionOf),
  )
}

// `prev` holds runs decided under the same inputs, handed back where a run has
// the same regions and room.
function decideRuns(
  rpcDataMap: ReadonlyMap<number, LayoutRegionData>,
  inputs: LayoutInputs,
  prev: readonly RunSections<DecidedRun>[] = [],
) {
  const metrics = rowMetrics(inputs)
  const sectionOf = sectionAssignment(inputs)
  const prevByRegion = new Map(prev.map(p => [p.run.regions[0]![0], p]))
  const dropsByRoom =
    inputs.labelDecimation === 'fitWidth' ||
    inputs.descriptionRoomFactor !== undefined
  return measuredRuns(rpcDataMap, dropsByRoom).map(({ run, clearBp }) => {
    const { regions } = run
    const before = prevByRegion.get(regions[0]![0])
    return before?.clearBp === clearBp &&
      before.run.regions.length === regions.length &&
      before.run.regions.every(([, raw], i) => raw === regions[i]![1])
      ? before
      : decideSections(
          prepareRunSections(run, clearBp, inputs, metrics, sectionOf),
          inputs,
          metrics,
        )
  })
}

// Exhaustive by construction: a cache key compared in one place and forgotten
// in another serves a stale layout with nothing to catch it.
const LAYOUT_CACHE_KEYS_RECORD: Record<keyof LayoutInputs, true> = {
  bpPerPx: true,
  showLabels: true,
  showDescriptions: true,
  compactness: true,
  collapsed: true,
  pinnedFeatureIds: true,
  labelDecimation: true,
  labelRoomFactor: true,
  geneLabelRoomFactor: true,
  keptNameIds: true,
  geneNamesOnly: true,
  descriptionRoomFactor: true,
  maxIsoformsPerGene: true,
  expandedGeneIds: true,
  facet: true,
  sectionHeadPx: true,
  hiddenGroupKeys: true,
  dropBelowLabelRows: true,
  bodyScale: true,
  densityCollapseDepth: true,
}

const LAYOUT_CACHE_KEYS = Object.keys(
  LAYOUT_CACHE_KEYS_RECORD,
) as (keyof LayoutInputs)[]

const PACK_KNOBS: Record<keyof PackKnobs, true> = {
  bodyScale: true,
  maxIsoformsPerGene: true,
  labelRoomFactor: true,
  geneLabelRoomFactor: true,
  keptNameIds: true,
  descriptionRoomFactor: true,
}

const PROBE_CONFIG_KEYS = LAYOUT_CACHE_KEYS.filter(
  (key): key is keyof PackKnobFreeInputs => !(key in PACK_KNOBS),
)

// Two settles of the largest solve, ~45 packs each: two tiers of label-room
// factors at ~11 packs each and ~7 body scales, then on a sparse track up to
// `MAX_KEPT_NAME_CANDIDATES` kept-name probes and ~7 body scales for the names
// they keep.
const PROBE_PACK_LIMIT = 96

export interface PackHeightCacheEntry {
  rpcDataMap: ReadonlyMap<number, LayoutRegionData>
  inputs: PackKnobFreeInputs
  packs: Map<string, PackedBottoms>
  // Built by the first probe that misses, since every knob shares it.
  runs?: RunSections<PackPrep>[]
}

// Keeps a probe site's prep and packs across settles of the view, since a pan
// moves only the on-screen set and neither reads it. Like `createIncrementalLayout`,
// an instance holds one config, so each probe site takes its own.
export function createPackHeightCache() {
  let entry: PackHeightCacheEntry | undefined
  return Object.assign(
    (
      rpcDataMap: ReadonlyMap<number, LayoutRegionData>,
      inputs: PackKnobFreeInputs,
    ) => {
      const prev = entry
      if (
        prev?.rpcDataMap === rpcDataMap &&
        PROBE_CONFIG_KEYS.every(key => prev.inputs[key] === inputs[key])
      ) {
        return prev
      }
      entry = { rpcDataMap, inputs, packs: new Map() }
      return entry
    },
    {
      clear: () => {
        entry = undefined
      },
      // An entry packed from any other map can no longer be hit, since a hit
      // needs the very same map.
      prune: (live: ReadonlyMap<number, LayoutRegionData>) => {
        if (entry?.rpcDataMap !== live) {
          entry = undefined
        }
      },
    },
  )
}

export type PackHeightCache = ReturnType<typeof createPackHeightCache>

interface LayoutCache extends LaidOutRuns {
  inputs: LayoutInputs
  regions: ReadonlyMap<number, LayoutRegionData>
  // Its rows were packed beside a region since evicted.
  stale: boolean
  // Whether it, or a layout it grew from, covered the view.
  covered: boolean
}

function sameRegions(
  a: ReadonlyMap<number, LayoutRegionData>,
  b: ReadonlyMap<number, LayoutRegionData>,
) {
  return a.size === b.size && [...a].every(([n, raw]) => b.get(n) === raw)
}

// A mark pinned to row 0 never competed for it, so its y=0 would rank it ahead
// of every mark that did; a one-row pack pinned them all.
function seedRowsFrom({ inputs, output, runs }: LayoutCache) {
  if (rowMetrics(inputs).singleRow) {
    return undefined
  }
  const tops = captureFeatureTops(output)
  for (const { sections } of runs) {
    for (const { value } of sections) {
      for (const id of value.prep.collapsedFeatureIds) {
        tops.delete(id)
      }
    }
  }
  return tops
}

// A memo handing back by reference what a region's arrival leaves alone, so N
// chromosomes arriving sequentially cost O(N) GPU uploads rather than O(N²);
// hold one instance per display.
export type IncrementalLayout = ReturnType<typeof createIncrementalLayout>

export function createIncrementalLayout({
  // Off for the `decimated` rung, whose factor is chosen by measuring
  // unseeded candidate packs: a self-seeded commit stops matching the probe,
  // overflows, and every name vanishes on the tallest tracks. Seeding it from
  // the `labels` rung instead was tried and moved no rows.
  seedPriorRows = true,
  // Whether the regions held cover the view.
  covered = () => true,
}: { seedPriorRows?: boolean; covered?: () => boolean } = {}) {
  let cache: LayoutCache | undefined

  function computeLaidOutDataIncremental(
    rpcDataMap: ReadonlyMap<number, LayoutRegionData>,
    inputs: LayoutInputs,
  ): Map<number, FeatureDataResult> {
    const sameInputs =
      !!cache &&
      LAYOUT_CACHE_KEYS.every(key => cache!.inputs[key] === inputs[key])
    if (
      !cache ||
      cache.stale ||
      !sameInputs ||
      !sameRegions(cache.regions, rpcDataMap)
    ) {
      const entries = [...rpcDataMap]
      const held = cache?.regions
      // By region and not by payload, so a refetch does not start a first load.
      const coveredBefore =
        !!cache?.covered &&
        entries.some(([n, raw]) => held?.get(n)?.regionKey === raw.regionKey)
      cache = {
        ...layoutRuns(
          rpcDataMap,
          inputs,
          // Until the view is covered, a region's arrival packs afresh, or the
          // view would draw differently each time its regions arrive in another
          // order. After that a pan brings regions in, and placed genes hold.
          cache &&
            seedPriorRows &&
            (coveredBefore || entries.every(([n]) => held?.has(n)))
            ? seedRowsFrom(cache)
            : undefined,
          sameInputs ? cache : undefined,
        ),
        inputs,
        regions: rpcDataMap,
        stale: false,
        covered: coveredBefore || covered(),
      }
    }
    cache.covered ||= covered()
    return cache.output
  }

  return Object.assign(computeLaidOutDataIncremental, {
    clear: () => {
      cache = undefined
    },
    // Drops what a region the store evicted left behind while keeping every
    // live region's rows as the seed for the next layout.
    prune: (live: ReadonlyMap<number, LayoutRegionData>) => {
      if (cache && !sameRegions(cache.regions, live)) {
        const isLive = ([n]: [number, unknown]) =>
          live.get(n) === cache!.regions.get(n)
        const isLiveRun = ({ run }: { run: Run }) => run.regions.every(isLive)
        cache = {
          ...cache,
          stale: true,
          runs: cache.runs.filter(isLiveRun),
          groups: new Map(
            Array.from(cache.groups, ([key, groups]) => [
              key,
              groups.filter(group =>
                group.members.every(({ prep }) => isLiveRun(prep)),
              ),
            ]),
          ),
          regions: new Map([...cache.regions].filter(isLive)),
          output: new Map([...cache.output].filter(isLive)),
        }
      }
    },
  })
}
