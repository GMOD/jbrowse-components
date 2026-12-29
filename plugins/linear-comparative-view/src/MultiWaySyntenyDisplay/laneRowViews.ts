import { getConf, setConf } from '@jbrowse/core/configuration'
import { persistTrackConfigNow } from '@jbrowse/core/util'
import { baseDisplayConfig } from '@jbrowse/core/util/baseDisplayConfig'
import { sameStrings } from '@jbrowse/core/util/sameStrings'
import { isSameAssemblyName } from '@jbrowse/core/util/tracks'
import { isBlockCovered } from '@jbrowse/display-kit/planRegionFetch'
import { sameAsLast } from '@jbrowse/display-kit/stableIdentityComputed'

import {
  anchorInBlocks,
  laneGenome,
  copyLaneFiling,
  copyLaneName,
  groupsOfField,
  groupsOffAnchor,
  laneFieldOf,
  laneKeyIn,
  lanesPlacedIn,
  spanBp,
  touchesWindow,
} from './copyLane.ts'
import { pinsInForceOf } from './lanePins.ts'
import {
  anchorRowOf,
  answeredLaneTest,
  laneOrderOf,
  laneRowsOf,
  lanesInForce,
  pickedLanes,
  unalignedChosenLanesOf,
  withLaneHidden,
  withLaneShown,
} from './laneSelection.ts'
import { defaultLaneCount } from './laneStack.ts'
import { groupFeatures, laneIndelsOf } from './layoutMultiWay.ts'
import {
  headerDeclaresHaplotypeLanes,
  headerReadsAgainstAnchor,
  laneFetchesFor,
  rowsReadAgainstAnchor,
  laneOrderingOf,
} from './sourceShape.ts'
import { chainLength, laneProfiles, structureOrder } from './structureOrder.ts'

import type { AlignmentOpsById } from './alignmentOps.ts'
import type { ConfigSlotSelf } from './configSlotViews.ts'
import type {
  FiledPiece,
  LaneAssemblies,
  LaneRowsField,
  LaneRowsSetting,
  RefSpan,
} from './copyLane.ts'
import type { AssemblyGap } from './laneGaps.ts'
import type { Placeless } from './laneHeader.ts'
import type { LanePin } from './lanePins.ts'
import type { LaneChoice } from './laneSelection.ts'
import type { laneTreeOrderViews } from './laneTree.ts'
import type { FetchRegion } from './layoutMultiWay.ts'
import type { rowSpanViews } from './rowSpans.ts'
import type { Feature } from '@jbrowse/core/util'

/**
 * The structure order, with what it was worked out on: the fetched `window` and
 * the lanes that fetch `asked` for
 */
export interface HeldLaneOrder {
  anchor: string
  window: FetchRegion[]
  asked: string[]
  lanes: string[]
}

/**
 * How much less a new order must leave unjoined over the whole stack to move
 * the lanes, in bins of the view (`chainLength`): about 23 px of a 1,400 px one
 */
const REORDER_GAIN = 2

/** the stretch of each anchor contig the features reach over */
function reachOf(
  features: readonly Feature[],
  canon: (refName: string) => string,
): RefSpan[] {
  const reach = new Map<string, RefSpan>()
  for (const f of features) {
    const refName = canon(f.get('refName'))
    const span = reach.get(refName)
    reach.set(refName, {
      refName,
      start: Math.min(span?.start ?? Infinity, f.get('start')),
      end: Math.max(span?.end ?? -Infinity, f.get('end')),
    })
  }
  return [...reach.values()]
}

/**
 * What the lane rows read off the view: the regions it displays and the
 * blocks its settled viewport shows
 */
export interface LaneRowFrame {
  initialized: boolean
  displayedRegions: readonly {
    assemblyName: string
    refName: string
    start: number
    end: number
  }[]
  settledDynamicBlocks: readonly RefSpan[]
}

/**
 * What the lane rows read off their host: the display's config, the view,
 * the anchor fetch, the adapter's capabilities, how the session spells a
 * lane, and the reader's hidden lanes, pins and held structure order
 */
export interface LaneRowInputs extends ConfigSlotSelf {
  lgv: LaneRowFrame
  anchorAssemblyName: string
  anchorCanon: (refName: string) => string
  laneAssemblies: LaneAssemblies
  trackAssemblyNames: readonly string[]
  features: Feature[]
  featureOps: AlignmentOpsById
  windowSkippers: readonly string[]
  assemblyGaps: readonly AssemblyGap[]
  anchorRecordsLoaded: boolean
  currentFetch: { lanes?: string[] }
  laneChoice: readonly string[]
  adapterCapabilities: readonly string[]
  adapterDeclaresLanes: boolean
  starAnchor: string | undefined
  laneKey: (lane: string) => string
  laneSpellings: (lane: string) => string[]
  hiddenLaneNames: readonly string[] | undefined
  lanePins: readonly LanePin[] | undefined
  heldLaneOrder: HeldLaneOrder | undefined
  filedPieces: readonly FiledPiece[]
}

export type LaneGroupHost = ConfigSlotSelf &
  Pick<
    LaneRowInputs,
    | 'lgv'
    | 'anchorAssemblyName'
    | 'anchorCanon'
    | 'laneAssemblies'
    | 'trackAssemblyNames'
    | 'features'
    | 'adapterCapabilities'
  > & { adapterHeader: unknown; declaredLanes: readonly { name: string }[] }

export function laneGroupViews(self: LaneGroupHost) {
  return {
    /**
     * #method
     * what one lane is under a `rows.field` setting (`laneFieldOf`)
     */
    laneFieldUnder(setting: LaneRowsSetting): LaneRowsField {
      const assemblies = self.laneAssemblies
      const header = self.adapterHeader
      const listed = self.trackAssemblyNames
      const anchorKey = laneKeyIn(assemblies, self.anchorAssemblyName)
      const listsMate = listed.some(
        name => laneKeyIn(assemblies, name) !== anchorKey,
      )
      return laneFieldOf(setting, {
        genomes: listsMate
          ? listed
          : [...listed, ...self.declaredLanes.map(lane => lane.name)],
        anchor: self.anchorAssemblyName,
        keyOf: name => laneKeyIn(assemblies, name),
        haplotypeLanes: headerDeclaresHaplotypeLanes(header),
        headerPending:
          !listsMate &&
          header === undefined &&
          self.adapterCapabilities.includes('headerLanes'),
        spanned: Object.keys(getConf(self, ['rows', 'spans'])),
      })
    },
    /**
     * #getter
     * `rows.field` resolved: a lane per genome, or per copy of the window a
     * genome holds
     */
    get laneField(): LaneRowsField {
      return this.laneFieldUnder(getConf(self, ['rows', 'field']))
    },
    /**
     * #getter
     * the fetched groups, with genome lanes less those placing on the
     * anchor's genome alone
     */
    get groupedFeatures() {
      const grouped = groupFeatures(self.features)
      const assemblies = self.laneAssemblies
      const anchor = self.anchorAssemblyName
      const isAnchor = (name: string) =>
        isSameAssemblyName(name, anchor, assemblies)
      return this.laneField === 'assembly' &&
        !self.trackAssemblyNames.every(isAnchor)
        ? groupsOffAnchor(grouped, isAnchor)
        : grouped
    },
    /**
     * #getter
     * the settled viewport's blocks, none before the view has a width: its
     * page reads a track's height, and so the lanes, ahead of that
     */
    get settledBlocks() {
      return self.lgv.initialized ? self.lgv.settledDynamicBlocks : []
    },
    /**
     * #method
     * how copy lanes file: `rows.kept` lifts the floor, and the anchor's
     * own contigs file nowhere, and only the groups the settled viewport
     * shows weigh against the floor
     */
    copyFiling() {
      const assemblies = self.laneAssemblies
      return copyLaneFiling(
        getConf(self, ['rows', 'kept']),
        self.lgv.displayedRegions.map(r =>
          copyLaneName(r.assemblyName, r.refName),
        ),
        lane => laneKeyIn(assemblies, lane),
        anchorInBlocks(this.settledBlocks, self.anchorCanon),
      )
    },
  }
}

export function filedGroupViews(
  self: ReturnType<typeof laneGroupViews> &
    Pick<LaneRowInputs, 'lgv' | 'filedPieces' | 'assemblyGaps'>,
) {
  return {
    /**
     * #getter
     * the groups as `rows.field` files them, in one pass with the copy
     * lanes the floor drops
     */
    get filedGroups() {
      return groupsOfField(
        self.laneField,
        self.groupedFeatures,
        () => self.copyFiling(),
        spanBp(self.settledBlocks),
        self.filedPieces,
        self.assemblyGaps,
      )
    },
  }
}

export function laneGroupListViews(
  self: ReturnType<typeof filedGroupViews> &
    Pick<ReturnType<typeof laneGroupViews>, 'settledBlocks'> &
    Pick<LaneRowInputs, 'anchorCanon' | 'assemblyGaps' | 'featureOps'>,
) {
  return {
    /**
     * #getter
     * each mate filed under its genome's lane, or its copy lane
     */
    get groups() {
      return self.filedGroups.groups
    },
    /**
     * #getter
     * each lane the groups place, once
     */
    get filedLanes(): readonly string[] {
      return [...lanesPlacedIn(this.groups)]
    },
    /**
     * #getter
     * the copy lanes the window places too little of to draw, which the
     * lane dialog offers unticked
     */
    get copyLanesUnderFloor(): readonly string[] {
      return self.filedGroups.underFloor
    },
    /**
     * #getter
     * each lane's holes and changes against the anchor, read off
     * every fetched group rather than the viewport's, so one appears once
     * both its pieces arrive and not as the second scrolls in
     */
    get laneIndels() {
      return laneIndelsOf(this.groups, self.assemblyGaps, self.featureOps)
    },
    /**
     * #getter
     * the gaps in the lanes' assemblies that all the view shows lies inside
     */
    get windowGaps(): readonly AssemblyGap[] {
      const blocks = self.settledBlocks
      return self.assemblyGaps.filter(
        ({ anchor }) =>
          blocks.length > 0 &&
          blocks.every(
            block =>
              block.refName === self.anchorCanon(anchor.refName) &&
              block.start >= anchor.start &&
              block.end <= anchor.end,
          ),
      )
    },
  }
}

type RowSpans = ReturnType<typeof rowSpanViews>

export type LaneIndelHost = ReturnType<typeof laneGroupListViews> &
  Pick<RowSpans, 'spannedOrNone'>

export function laneIndelViews(self: LaneIndelHost) {
  return {
    /**
     * #getter
     * each lane's holes on the strand it is drawn on, where `laneIndels`
     * finds the anchor's side of a gap longer than the lane's; none on a
     * spanned lane
     */
    get laneOpenings(): ReturnType<typeof laneIndelsOf>['openings'] {
      const { openings } = self.laneIndels
      return (assemblyName, refName, reversed) =>
        self.spannedOrNone(assemblyName, () =>
          openings(assemblyName, refName, reversed),
        )
    },
    /**
     * #getter
     * each lane's deletions, insertions, unstated gaps and inversions, read
     * first on the strand it is drawn on; none on a spanned lane
     */
    get laneChanges(): ReturnType<typeof laneIndelsOf>['changes'] {
      const { changes } = self.laneIndels
      return (assemblyName, refName, reversed) =>
        self.spannedOrNone(assemblyName, () =>
          changes(assemblyName, refName, reversed),
        )
    },
    /**
     * #getter
     * each lane's array records, stretches whose copies its records pair
     * with none of the anchor's, for the header; none on a spanned lane
     */
    get laneRepeats(): ReturnType<typeof laneIndelsOf>['repeats'] {
      const { repeats } = self.laneIndels
      return (assemblyName, refName) =>
        self.spannedOrNone(assemblyName, () => repeats(assemblyName, refName))
    },
  }
}

type LaneGroups = ReturnType<typeof laneGroupViews> &
  ReturnType<typeof laneGroupListViews>

export type LaneSourceHost = Pick<
  LaneRowInputs,
  'adapterCapabilities' | 'starAnchor' | 'features'
> & { adapterHeader: unknown } & Pick<LaneGroups, 'laneField'>

export function laneSourceViews(self: LaneSourceHost) {
  return {
    /**
     * #getter
     * whether each gutter draws its far lane against the anchor
     * (`rowsReadAgainstAnchor`)
     */
    get rowsVsAnchor(): boolean {
      return rowsReadAgainstAnchor(
        self.adapterCapabilities,
        self.starAnchor,
        self.laneField,
        headerReadsAgainstAnchor(self.adapterHeader),
      )
    },
  }
}

export function laneFetchViews(
  self: Pick<LaneRowInputs, 'starAnchor' | 'features'> &
    ReturnType<typeof laneSourceViews> &
    Pick<RowSpans, 'spannedLanes'>,
) {
  return {
    /**
     * #getter
     * the fetches beyond the anchor's that its records call for; spanned
     * lanes fetch their pairs' records even where the anchor's window holds
     * none
     */
    get laneFetchKinds() {
      return laneFetchesFor(
        self.features,
        self.rowsVsAnchor,
        self.starAnchor,
        self.spannedLanes.length > 0,
      )
    },
  }
}

export type LaneDomainHost = ConfigSlotSelf &
  Pick<
    LaneRowInputs,
    | 'laneKey'
    | 'anchorAssemblyName'
    | 'adapterDeclaresLanes'
    | 'trackAssemblyNames'
  > &
  Pick<LaneGroups, 'groups'> &
  Pick<RowSpans, 'spannedLanes'>

export function laneDomainViews(self: LaneDomainHost) {
  return {
    /**
     * #getter
     * `rows.sort` in each placed lane's own spelling, so an order a config
     * wrote with an alias merges with one a drag writes
     */
    get domain(): string[] {
      const spelled = new Map<string, string>()
      for (const group of self.groups) {
        for (const name of group.mates.keys()) {
          const key = self.laneKey(name)
          if (!spelled.has(key)) {
            spelled.set(key, name)
          }
        }
      }
      const written = getConf(self, ['rows', 'sort'])
      return [
        ...new Set(
          written.map(name => spelled.get(self.laneKey(name)) ?? name),
        ),
      ]
    },
    /**
     * #getter
     * the track's assemblies beside the anchor for a source that declares the
     * lanes itself, with the lanes `rows.spans` names of any other genome,
     * empty for every other source or a track naming none
     */
    get configuredLanes(): string[] {
      const anchor = self.laneKey(self.anchorAssemblyName)
      const listed = self.adapterDeclaresLanes
        ? self.trackAssemblyNames.filter(name => self.laneKey(name) !== anchor)
        : []
      const genomes = new Set(listed.map(self.laneKey))
      return listed.length > 0
        ? [
            ...listed,
            ...self.spannedLanes.filter(
              lane => !genomes.has(self.laneKey(laneGenome(lane))),
            ),
          ]
        : listed
    },
  }
}

type LaneDomain = ReturnType<typeof laneDomainViews>

export type LaneSelectionHost = Pick<
  LaneRowInputs,
  'laneChoice' | 'hiddenLaneNames'
> &
  Pick<LaneDomain, 'configuredLanes'>

export function laneSelectionViews(self: LaneSelectionHost) {
  return {
    /**
     * #getter
     * undefined means every lane, and a hidden lane stays in force
     */
    get laneSelection(): readonly string[] | undefined {
      return lanesInForce(self.laneChoice, self.configuredLanes)
    },
    /** #getter */
    get hiddenLanes(): readonly string[] {
      return self.hiddenLaneNames ?? []
    },
  }
}

type LaneSelection = ReturnType<typeof laneSelectionViews>

export type FetchLaneSelectionHost = Pick<
  LaneRowInputs,
  'adapterDeclaresLanes' | 'laneSpellings'
> &
  Pick<LaneSelection, 'laneSelection'>

export function fetchLaneSelectionViews(self: FetchLaneSelectionHost) {
  return {
    /**
     * #getter
     * undefined unless the adapter declares its lanes, and lists each held
     * genome under every name the session knows it by
     */
    get fetchLaneSelection(): string[] | undefined {
      const selection = self.adapterDeclaresLanes
        ? self.laneSelection
        : undefined
      return selection && [...new Set(selection.flatMap(self.laneSpellings))]
    },
  }
}

export type UnalignedLaneHost = Pick<
  LaneRowInputs,
  'laneChoice' | 'anchorRecordsLoaded' | 'currentFetch' | 'laneKey'
> &
  Pick<LaneGroups, 'groups' | 'laneField'>

export function unalignedLaneViews(self: UnalignedLaneHost) {
  return {
    /**
     * #getter
     * the lanes `rows.kept` names that the held fetch answered for and
     * placed nothing in; an unchosen lane placing nothing draws no row
     */
    get unalignedChosenLanes(): string[] {
      return unalignedChosenLanesOf(
        self.laneChoice,
        self.groups,
        answeredLaneTest(
          self.anchorRecordsLoaded,
          self.currentFetch.lanes,
          self.laneKey,
        ),
        self.laneKey,
        self.laneField,
      )
    },
  }
}

export function placelessLaneViews(
  self: Pick<LaneRowInputs, 'laneKey' | 'windowSkippers'> &
    Pick<LaneGroups, 'windowGaps'> &
    ReturnType<typeof unalignedLaneViews> &
    Pick<RowSpans, 'isSpannedLane'>,
) {
  return {
    /**
     * #method
     * why a lane the window shows none of draws a row, or undefined where it
     * draws none or a span sets it
     */
    placelessOf(assemblyName: string): Placeless | undefined {
      if (self.isSpannedLane(assemblyName)) {
        return undefined
      }
      const key = self.laneKey(assemblyName)
      const gap = self.windowGaps.find(
        g => self.laneKey(g.assemblyName) === key,
      )
      if (gap) {
        return { kind: 'gap', n: gap.n }
      }
      return self.windowSkippers.some(name => self.laneKey(name) === key)
        ? { kind: 'skip' }
        : self.unalignedChosenLanes.some(name => self.laneKey(name) === key)
          ? { kind: 'unaligned' }
          : undefined
    },
  }
}

export interface LaneStackRoom {
  height: number
  keyBandPx: number
  geneLabelPx: number
  layerPx: number
  inlineLaneNames: boolean
}

export type LaneRowAssemblyHost = Pick<
  LaneRowInputs,
  | 'windowSkippers'
  | 'anchorAssemblyName'
  | 'heldLaneOrder'
  | 'laneKey'
  | 'trackAssemblyNames'
  | 'adapterCapabilities'
> &
  ConfigSlotSelf & { declaredLanes: readonly { name: string }[] } & Pick<
    LaneGroups,
    'groups' | 'windowGaps'
  > &
  Pick<ReturnType<typeof laneTreeOrderViews>, 'placedLanes'> &
  Pick<ReturnType<typeof laneFetchViews>, 'laneFetchKinds'> &
  LaneSelection &
  Pick<ReturnType<typeof unalignedLaneViews>, 'unalignedChosenLanes'> &
  Pick<RowSpans, 'spannedLanes'>

export function laneRowAssemblyViews(self: LaneRowAssemblyHost) {
  const sameOrdered = sameAsLast<string[]>()
  return {
    /**
     * #getter
     * the track's genomes, then the lanes its source declares
     */
    get listedLanes(): readonly string[] {
      return [
        ...self.trackAssemblyNames,
        ...self.declaredLanes.map(lane => lane.name),
      ]
    },
    /**
     * #getter
     * the lanes in the order they follow `placedLanes`: `rows.order`'s, then
     * the other for a lane it leaves out
     */
    get followingLanes(): readonly string[] {
      const held = self.heldLaneOrder?.lanes ?? []
      return laneOrderingOf(
        getConf(self, ['rows', 'order']),
        self.adapterCapabilities,
        self.laneFetchKinds,
      ) === 'structure'
        ? [...held, ...this.listedLanes]
        : [...this.listedLanes, ...held]
    },
    /**
     * #getter
     * every lane the selection in force draws, in stack order, before an
     * empty `rows.kept` cuts it to `laneCapacity`; a paralogy mate on the
     * anchor assembly draws on its axis, not as a row
     */
    get orderedLanes() {
      return sameOrdered(
        laneRowsOf({
          groups: self.groups,
          placeless: [
            ...self.windowSkippers,
            ...self.windowGaps.map(g => g.assemblyName),
            ...self.unalignedChosenLanes,
          ],
          anchor: self.anchorAssemblyName,
          preferred: self.placedLanes,
          following: this.followingLanes,
          selection: self.laneSelection,
          hidden: self.hiddenLanes,
          keyOf: self.laneKey,
          framed: self.spannedLanes,
        }),
      )
    },
  }
}

type OrderedLanes = ReturnType<typeof laneRowAssemblyViews>

export function laneCapacityViews(
  self: LaneStackRoom &
    Pick<LaneRowInputs, 'laneChoice'> &
    Pick<OrderedLanes, 'orderedLanes'>,
) {
  return {
    /**
     * #method
     * how many of `count` lanes besides the anchor an empty `rows.kept`
     * draws: all of them where they fit the height at the floor pitch, else
     * as many as fit it unscrolled above the notice, up to eight, or more
     * where more fit at twice the floor pitch (`defaultLaneCount`)
     */
    defaultLaneCount(count: number) {
      return defaultLaneCount(self.height - self.keyBandPx, count, self)
    },
    /**
     * #getter
     * how many lanes besides the anchor the stack draws
     */
    get laneCapacity(): number {
      const count = self.orderedLanes.length
      return self.laneChoice.length === 0 ? this.defaultLaneCount(count) : count
    },
  }
}

export type LaneShownHost = Pick<
  LaneRowInputs,
  'anchorAssemblyName' | 'laneKey'
> &
  Pick<LaneDomain, 'domain'> &
  LaneSelection &
  Pick<RowSpans, 'spannedLanes' | 'isSpannedLane'> &
  Pick<OrderedLanes, 'listedLanes' | 'orderedLanes'> & { laneCapacity: number }

export function laneShownViews(self: LaneShownHost) {
  const sameRows = sameAsLast<string[]>()
  return {
    /**
     * #getter
     * the genomes a capped stack draws: the first `laneCapacity` of
     * `rows.spans`, then of `rows.sort`, then the track's, then the lanes
     * the source declares, then any other, none hidden, so a pan never swaps
     * the lanes drawn
     */
    get cappedGenomes(): ReadonlySet<string> {
      const genomeKey = (name: string) => self.laneKey(laneGenome(name))
      const anchor = genomeKey(self.anchorAssemblyName)
      const hidden = new Set(self.hiddenLanes.map(self.laneKey))
      const anchorCopies = self.orderedLanes.some(
        lane => genomeKey(lane) === anchor,
      )
      const order = new Set(
        [
          ...self.spannedLanes,
          ...self.domain,
          ...self.listedLanes,
          ...self.orderedLanes,
        ]
          .map(genomeKey)
          .filter(key => (key !== anchor || anchorCopies) && !hidden.has(key)),
      )
      return new Set([...order].slice(0, self.laneCapacity))
    },
    /**
     * #getter
     * the mate lanes the stack draws: `orderedLanes`, cut to the
     * `cappedGenomes` where `laneCapacity` leaves some out, a spanned lane
     * the last to go
     */
    get rowAssemblies() {
      const lanes = self.orderedLanes
      if (self.laneCapacity >= lanes.length) {
        return sameRows(lanes)
      }
      const capped = this.cappedGenomes
      const { yes: spanned = [], no: rest = [] } = Object.groupBy(
        lanes.filter(lane => capped.has(self.laneKey(laneGenome(lane)))),
        lane => (self.isSpannedLane(lane) ? 'yes' : 'no'),
      )
      const drawn = new Set([...spanned, ...rest].slice(0, self.laneCapacity))
      return sameRows(lanes.filter(lane => drawn.has(lane)))
    },
    /**
     * #getter
     * the lanes an empty `rows.kept` leaves out past `laneCapacity`
     */
    get lanesPastCapacity(): number {
      return self.orderedLanes.length - this.rowAssemblies.length
    },
    /**
     * #getter
     * whether an empty `rows.kept` leaves lanes out, where a mate lane
     * fetches no gene track its config does not name and draws no gene names
     */
    get lanesCrowded(): boolean {
      return this.lanesPastCapacity > 0
    },
  }
}

type LaneRowAssemblies = ReturnType<typeof laneShownViews>

export type AnchorRowHost = Pick<
  LaneRowInputs,
  'anchorAssemblyName' | 'laneKey'
> &
  Pick<LaneGroups, 'laneField'> &
  Pick<ReturnType<typeof laneTreeOrderViews>, 'placedLanes'> &
  LaneRowAssemblies

export function anchorRowViews(self: AnchorRowHost) {
  return {
    /**
     * #getter
     * the anchor's row in the stack: first, or among copy lanes after the
     * lanes `placedLanes` lists before its assembly (`anchorRowOf`)
     */
    get anchorRow(): number {
      return anchorRowOf({
        field: self.laneField,
        sort: self.placedLanes,
        rows: self.rowAssemblies,
        anchor: self.anchorAssemblyName,
        keyOf: self.laneKey,
      })
    },
  }
}

export type LaneOrderHost = Pick<
  LaneRowInputs,
  | 'anchorAssemblyName'
  | 'lanePins'
  | 'laneKey'
  | 'features'
  | 'featureOps'
  | 'assemblyGaps'
  | 'anchorRecordsLoaded'
> &
  Pick<LaneGroups, 'filedLanes' | 'groupedFeatures' | 'laneField'> &
  Pick<RowSpans, 'isSpannedLane'> &
  LaneRowAssemblies &
  ReturnType<typeof anchorRowViews>

export function laneOrderViews(self: LaneOrderHost) {
  return {
    /**
     * #getter
     * every lane in the order it stacks, the anchor's included
     */
    get laneOrder(): string[] {
      return laneOrderOf(
        self.rowAssemblies,
        self.anchorAssemblyName,
        self.anchorRow,
      )
    },
    /**
     * #getter
     * the lanes `rows.sort` places, in stack order, the anchor's among copy
     * lanes. A lane the window places nothing of stacks at the foot whatever
     * the sort says
     */
    get sortableLanes(): string[] {
      const placed = new Set(self.filedLanes.map(self.laneKey))
      const sorted = (lane: string) =>
        placed.has(self.laneKey(lane)) || self.isSpannedLane(lane)
      return self.laneField === 'refName'
        ? this.laneOrder.filter(
            lane => lane === self.anchorAssemblyName || sorted(lane),
          )
        : self.rowAssemblies.filter(sorted)
    },
    /**
     * #getter
     * the pins that hold under the anchor, each naming its lane as
     * `rowAssemblies` spells it
     */
    get pinsInForce(): LanePin[] {
      return pinsInForceOf(
        self.lanePins ?? [],
        self.rowAssemblies,
        self.anchorAssemblyName,
        self.laneKey,
      )
    },
    /**
     * #getter
     * each drawn genome but the anchor's, as its lanes spell it, by its
     * canonical name
     */
    get drawnGenomes(): ReadonlyMap<string, string> {
      const anchor = self.laneKey(self.anchorAssemblyName)
      return new Map(
        self.rowAssemblies
          .map(laneGenome)
          .map(genome => [self.laneKey(genome), genome] as const)
          .filter(([key]) => key !== anchor),
      )
    },
  }
}

export function laneStructureOrderViews(
  self: Pick<
    LaneRowInputs,
    | 'anchorRecordsLoaded'
    | 'anchorCanon'
    | 'laneKey'
    | 'features'
    | 'featureOps'
    | 'assemblyGaps'
  > &
    Pick<LaneGroups, 'groupedFeatures' | 'settledBlocks'> &
    Pick<OrderedLanes, 'listedLanes'> &
    ReturnType<typeof laneOrderViews>,
) {
  return {
    /**
     * #method
     * every fetched lane chained by its structure over `shown`, the drawn ones
     * first of all (`structureOrder`), with the profiles that order reads
     * (`laneProfiles`). Lanes alike there follow the chain over all that was
     * fetched, which tells apart strains that part only off screen, and then
     * the track's list
     */
    laneStructure(shown: readonly RefSpan[]) {
      const drawn = (key: string) => self.drawnGenomes.has(key)
      const profilesOver = (
        spans: readonly RefSpan[],
        order: readonly string[],
      ) => {
        const profiles = new Map(
          [
            ...laneProfiles(
              self.features,
              self.groupedFeatures,
              self.featureOps,
              {
                shown: spans,
                canon: self.anchorCanon,
                assemblyGaps: self.assemblyGaps,
              },
            ),
          ].map(([lane, profile]) => [self.laneKey(lane), profile] as const),
        )
        return new Map(
          [...new Set([...order, ...[...profiles.keys()].sort()])].flatMap(
            key => {
              const profile = profiles.get(key)
              return profile ? [[key, profile] as const] : []
            },
          ),
        )
      }
      const fetched = profilesOver(
        reachOf(self.features, self.anchorCanon),
        self.listedLanes.map(self.laneKey),
      )
      const profiles = profilesOver(shown, structureOrder(fetched, drawn))
      return { profiles, order: structureOrder(profiles, drawn) }
    },
    /**
     * #getter
     * the drawn genomes ordered by structure over the window in view, for
     * "Order lanes by structure", each standing for its copy or piece lanes
     */
    get laneStructureOrder(): string[] {
      const genomes = self.drawnGenomes
      return self.anchorRecordsLoaded
        ? this.laneStructure(self.settledBlocks).order.flatMap(
            key => genomes.get(key) ?? [],
          )
        : []
    },
  }
}

export type LaneOrderHoldHost = Pick<
  LaneRowInputs,
  | 'anchorRecordsLoaded'
  | 'laneKey'
  | 'anchorAssemblyName'
  | 'currentFetch'
  | 'heldLaneOrder'
> &
  Pick<OrderedLanes, 'listedLanes'> &
  Pick<ReturnType<typeof laneOrderViews>, 'drawnGenomes'> &
  Pick<ReturnType<typeof laneStructureOrderViews>, 'laneStructure'>

export function laneOrderHoldActions(self: LaneOrderHoldHost) {
  return {
    /**
     * #action
     * runs when the anchor fetch for `regions` completes, with the stretches the
     * view shows then. The structure order is worked out again once a fetch
     * leaves the window it was worked out on or asks for other lanes, and moves
     * the lanes only where that joins more of what is on screen
     * (`REORDER_GAIN`). It is held whatever `rows.order` says, for the lanes the
     * track does not list and for a switch to it
     */
    holdLaneOrder(regions: FetchRegion[], shown: readonly RefSpan[]) {
      if (!self.anchorRecordsLoaded) {
        self.heldLaneOrder = undefined
        return
      }
      // a view that moved off the fetch can come back with no other to follow
      const spans =
        shown.length > 0 &&
        shown.every(span => regions.some(r => isBlockCovered(r, span)))
          ? shown
          : regions
      const anchor = self.laneKey(self.anchorAssemblyName)
      const asked = [
        ...new Set((self.currentFetch.lanes ?? []).map(self.laneKey)),
      ].sort()
      const held = self.heldLaneOrder
      if (
        held?.anchor === anchor &&
        sameStrings(held.asked, asked) &&
        regions.some(r => touchesWindow(held.window, r))
      ) {
        return
      }
      const { profiles, order: next } = self.laneStructure(spans)
      if (next.length === 0) {
        return
      }
      const current = [
        ...new Set([
          ...(held?.lanes ?? []),
          ...self.listedLanes.map(self.laneKey),
          ...next,
        ]),
      ]
      const unjoined = (lanes: string[]) =>
        chainLength(
          profiles,
          lanes.filter(key => self.drawnGenomes.has(key)),
        )
      self.heldLaneOrder = {
        anchor,
        window: regions,
        asked,
        lanes:
          unjoined(current) - unjoined(next) > REORDER_GAIN ? next : current,
      }
    },
  }
}

export type LaneFieldActionsHost = Pick<LaneGroups, 'laneFieldUnder'> & {
  setLaneField: (field: LaneRowsSetting) => void
}

export function laneFieldActions(self: LaneFieldActionsHost) {
  return {
    /**
     * #action
     * writes `rows.field` for a lane per copy of the window, or back to the
     * track's own setting, or genome lanes where that draws copies itself
     */
    setLanePerCopy(flag: boolean) {
      const { rows } = baseDisplayConfig(self) as {
        rows?: { field?: LaneRowsSetting }
      }
      const configured = rows?.field ?? 'auto'
      const off =
        self.laneFieldUnder(configured) === 'refName' ? 'assembly' : configured
      self.setLaneField(flag ? 'refName' : off)
    },
  }
}

export type LaneSelectionActionsHost = ConfigSlotSelf &
  Pick<LaneRowInputs, 'laneKey' | 'laneChoice' | 'hiddenLaneNames'> &
  Pick<LaneDomain, 'configuredLanes'> &
  LaneSelection &
  Pick<LaneRowAssemblies, 'rowAssemblies' | 'lanesPastCapacity'> &
  Pick<ReturnType<typeof laneCapacityViews>, 'defaultLaneCount'> & {
    laneUniverse: LaneChoice[]
    setSelectedLanes: (names: readonly string[] | undefined) => void
  }

export function laneSelectionActions(self: LaneSelectionActionsHost) {
  return {
    /** #action */
    chooseLanes(names: string[]) {
      self.setSelectedLanes(
        pickedLanes(
          {
            picked: names,
            offered: self.laneUniverse
              .filter(lane => !lane.underFloor)
              .map(lane => lane.name),
            inForce: self.laneSelection,
            configured: self.configuredLanes,
            capped:
              self.laneChoice.length > 0
                ? self.defaultLaneCount(names.length) < names.length
                  ? []
                  : undefined
                : self.lanesPastCapacity > 0
                  ? self.rowAssemblies
                  : undefined,
          },
          self.laneKey,
        ),
      )
    },
    /** #action */
    hideLane(assemblyName: string) {
      self.hiddenLaneNames = withLaneHidden(
        self.hiddenLanes,
        assemblyName,
        self.laneKey,
      )
    },
    /** #action */
    showLane(assemblyName: string) {
      const choice = self.laneChoice
      const { kept, hidden } = withLaneShown(
        {
          kept: choice,
          hidden: self.hiddenLanes,
          configured: self.configuredLanes,
          lanes: self.laneUniverse.map(lane => lane.name),
        },
        assemblyName,
        self.laneKey,
      )
      if (kept !== choice) {
        setConf(self, ['rows', 'kept'], kept)
      }
      self.hiddenLaneNames = hidden.length ? hidden : undefined
      persistTrackConfigNow(self)
    },
    /** #action */
    showHiddenLanes() {
      self.hiddenLaneNames = undefined
    },
  }
}
