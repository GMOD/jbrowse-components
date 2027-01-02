import { getConf } from '@jbrowse/core/configuration'
import { adapterRefNameText } from '@jbrowse/core/util'
import { groupKeySpaceOf } from '@jbrowse/core/util/groupKeys'

import { collectArcs, resolveArcsByGroup } from '../features/arcs/compute.ts'
import {
  connectorFilterOf,
  resolveConnectorsByGroup,
} from '../features/linkedReads/computeOverlay.ts'
import { facetForUnit, sectionOrder } from '../shared/groupFeatures.ts'
import { attachChainFields } from './chainFields.ts'
import { laneLayoutOf, layoutGroupsToViewport } from './groupLayout.ts'
import {
  buildRawDataByGroup,
  orderedGroups,
  withInsertSizeBand,
} from './groupedDataMaps.ts'
import { knownSections, sectionsHeadingOf } from './knownSections.ts'

import type { RegionBounds } from '../RenderAlignmentDataRPC/sortLayout.ts'
import type {
  ChainedPileupData,
  GroupedAlignmentsResult,
  RowCap,
  WorkerPileupData,
} from '../RenderAlignmentDataRPC/types.ts'
import type { CanonicalRefName, RegionInfo } from '../features/arcs/arcTypes.ts'
import type { ArcsByGroupResult } from '../features/arcs/compute.ts'
import type { InsertSizeBand } from '../shared/insertSizeStats.ts'
import type {
  ConnectionFilter,
  Facet,
  LayoutOrder,
  SortColumn,
} from '../shared/types.ts'
import type { ConfigSlotSelf } from './configSlotViews.ts'
import type { AlignmentsUnit, ReadConnectionsMode } from './constants.ts'
import type { GroupLayoutContext, LaidOutByGroup } from './groupLayout.ts'

/** What {@link facetLayoutViews} reads: the facet and unit settings. */
export interface FacetLayoutHost extends ConfigSlotSelf {
  facet: Facet | undefined
  unit: AlignmentsUnit
}

/**
 * The facet a display's reads partition by and whether its sections
 * collapse to one row, off its settings alone.
 */
export function facetLayoutViews(self: FacetLayoutHost) {
  return {
    /**
     * #getter
     * The facet the fetch partitions by. Chain mode turns a per-read
     * dimension into ungrouped without changing the slot, so the slot
     * alone does not determine which sections come back.
     */
    get effectiveFacet() {
      return facetForUnit(self.facet, self.unit)
    },

    /**
     * #getter
     * Identity of the key space the fetched group keys belong to, and so of
     * every collection this model keys by group key — see
     * `groupKeySpaceOf`.
     */
    get groupKeySpace() {
      return groupKeySpaceOf(this.effectiveFacet)
    },

    /**
     * #getter
     * Whether the grouping will be honored, decidable from settings alone
     * since chain mode drops a per-read dimension (`facetForUnit`).
     * Positions the track label, which is placed before data arrives and
     * must not jump afterwards.
     */
    get prefersOffset() {
      return this.effectiveFacet !== undefined
    },

    /**
     * #getter
     * The sections drawn as their coverage alone: `facet.coverageOnly`,
     * while the stack groups by the facet's field, as `hiddenGroups` reads
     * its own list.
     */
    get collapsedGroups(): ReadonlySet<string> {
      return new Set(
        this.prefersOffset ? getConf(self, ['facet', 'coverageOnly']) : [],
      )
    },

    /**
     * #getter
     * Whether collapsing can take effect, so whether the "Show" menu
     * offers the toggle. Chain mode never collapses (`laneLayoutOf`).
     * The menu omits the row rather than disabling it: a click would
     * write a slot no getter reads.
     */
    get canCollapseSections() {
      return this.prefersOffset && self.unit !== 'chain'
    },

    /**
     * #getter
     * Whether each group draws as one row, overlap depth shown by the
     * tint layer — the collapse in effect. Reads `canCollapseSections`,
     * not the slot alone: a config default can be ticked where collapsing
     * is inert.
     */
    get collapseSections(): boolean {
      return this.canCollapseSections && getConf(self, ['pileup', 'collapsed'])
    },
  }
}

/** What {@link groupLayoutViews} reads: the fetch and the layout settings. */
export interface GroupLayoutHost {
  rpcDataMap: ReadonlyMap<number, GroupedAlignmentsResult>
  hiddenGroups: ReadonlySet<string>
  pinnedInsertSizeBand: InsertSizeBand | undefined
  effectiveFacet: Facet | undefined
  unit: AlignmentsUnit
  sortColumn: SortColumn | undefined
  showSoftClips: boolean
  layoutOrder: LayoutOrder
  loadedRegions: ReadonlyMap<number, RegionBounds>
  collapseSections: boolean
  canonicalRefName: CanonicalRefName | undefined
  canonicalViewRefName: (refName: string) => string
}

/**
 * The fetched reads by section, in stacking order, and what laying them out
 * takes: the display and a static export read the same sections.
 */
export function groupLayoutViews(self: GroupLayoutHost) {
  return {
    /**
     * #getter
     * The drawn sections in stacking order, hidden ones left out.
     */
    get groupOrder() {
      const facet = self.effectiveFacet
      return orderedGroups(
        self.rpcDataMap,
        self.hiddenGroups,
        sectionOrder(facet?.field ?? '', facet?.sort),
      )
    },

    /**
     * #getter
     * Every section the Sections dialog lists, hidden or not
     * (`knownSections`). Empty while ungrouped.
     */
    get knownSections() {
      return knownSections(
        self.rpcDataMap,
        self.effectiveFacet,
        self.hiddenGroups,
      )
    },

    /**
     * #getter
     * The Sections dialog's column header: the facet's field.
     */
    get sectionsHeading() {
      return sectionsHeadingOf(self.effectiveFacet?.field)
    },

    /**
     * #getter
     * Raw (un-laid-out) data regrouped as group key → (region idx →
     * data), insertion-ordered so the first key is the primary group;
     * ungrouped is the single key `''`. Hidden lanes are already gone,
     * like `groupOrder`, so a walk of every entry is a walk of every
     * DRAWN lane. See `buildRawDataByGroup`. Carries the pinned
     * insert-size band (`withInsertSizeBand`), for the arcs.
     */
    get rawDataByGroup() {
      return withInsertSizeBand(
        this.fetchedDataByGroup,
        self.pinnedInsertSizeBand,
      )
    },

    /**
     * #getter
     * `rawDataByGroup` before the pinned insert-size band is stamped on
     * (`withInsertSizeBand`): the layout's input.
     */
    get fetchedDataByGroup() {
      return buildRawDataByGroup(self.rpcDataMap, self.hiddenGroups)
    },

    /**
     * #getter
     * `loadedRegions` named as the assembly names them
     * (`canonicalViewRefName`), as the reads' SA tags and mates are and the
     * sort's column is: a view can spell a region by an alias.
     */
    get canonicalLoadedRegions(): ReadonlyMap<number, RegionBounds> {
      return new Map(
        [...self.loadedRegions].map(([idx, region]) => [
          idx,
          { ...region, refName: self.canonicalViewRefName(region.refName) },
        ]),
      )
    },

    /**
     * #getter
     * `rawDataByGroup` with chain identity joined across every region and
     * lane (`attachChainFields`), in chain mode only. The worker has no
     * chain information, so toggling the mode is this getter changing, not a fetch.
     */
    get chainAttachment() {
      return self.unit === 'chain'
        ? attachChainFields(this.fetchedDataByGroup, idx => {
            const refName = this.canonicalLoadedRegions.get(idx)?.refName
            const canonical = self.canonicalRefName ?? adapterRefNameText
            return name => canonical(name) === refName
          })
        : undefined
    },

    /**
     * #getter
     * The reads as laid out: `chainAttachment` in chain mode, else
     * `fetchedDataByGroup`. `rawDataByGroup`
     * stays chain-free, so the arcs, junctions, coverage and a split view
     * overlaying this display do not recompute on the toggle.
     */
    get chainedByGroup(): ReadonlyMap<
      string,
      ReadonlyMap<number, ChainedPileupData>
    > {
      return this.chainAttachment ?? this.fetchedDataByGroup
    },

    /**
     * #getter
     * The layout mechanics (grouping, sort, soft-clip) shared by the
     * viewport fit pass and ad-hoc layouts such as `fittedFeatureHeight`.
     * Excludes the fit policy (row caps) and the color inputs, which
     * invalidate a later tier. Lanes lay out in full under a hidden pileup,
     * not coverage-only as collapsed lanes do: skipping the bake for reads
     * nothing draws waits on a measurement that it costs seconds, and costs a
     * relayout on re-show (declined 2026-11-08).
     */
    get groupLayoutContext(): GroupLayoutContext {
      const chained = this.chainAttachment
      return {
        order: this.groupOrder,
        ...(chained
          ? { unit: 'chain', rawByGroup: chained }
          : { unit: 'read', rawByGroup: this.fetchedDataByGroup }),
        sortColumn: self.sortColumn,
        showSoftClips: self.showSoftClips,
        layoutOrder: self.layoutOrder,
        regions: this.canonicalLoadedRegions,
        collapseSections: self.collapseSections,
      }
    },
  }
}

/**
 * What {@link pileupLayoutViews} reads: the layout context and the row caps a
 * viewport and the lane sizes set, which a static export answers with none.
 */
export interface PileupLayoutHost {
  groupLayoutContext: GroupLayoutContext
  pinnedInsertSizeBand: InsertSizeBand | undefined
  collapsedGroups: ReadonlySet<string>
  fitCeilingRows: number
  fitDefaultCap: RowCap
  groupRowCaps: ReadonlyMap<string, RowCap>
}

/**
 * Every section's reads on their rows: the one layout the display draws and a
 * static export reports.
 */
export function pileupLayoutViews(self: PileupLayoutHost) {
  return {
    /**
     * #getter
     * Per-group laid-out data, each lane under the cap the viewport or its
     * size sets: group key → (region index → laid-out data). Each group
     * lays out independently under a per-group cap, so a dense group
     * cannot starve the rest. Rows only; the per-read color arrays bake
     * one computed later, in `laidOutByGroup`.
     */
    get laidOutByGroupUncolored(): LaidOutByGroup {
      return withInsertSizeBand(this.laidOutRows, self.pinnedInsertSizeBand)
    },

    /**
     * #getter
     * `laidOutByGroupUncolored` before the pinned insert-size band is
     * stamped on (`withInsertSizeBand`).
     */
    get laidOutRows(): LaidOutByGroup {
      return layoutGroupsToViewport(self.groupLayoutContext, {
        collapsedKeys: self.collapsedGroups,
        // Reads only the resolved caps, not the track height, row pitch
        // or band overhead behind them, which move a px per drag frame.
        maxRows: self.fitCeilingRows,
        defaultCap: self.fitDefaultCap,
        overrideCaps: self.groupRowCaps,
      })
    },
  }
}

/** What {@link connectorSettingViews} reads. */
export interface ConnectorSettingHost {
  unit: AlignmentsUnit
  showPileup: boolean
  showConnectors: boolean
}

/** Whether the pileup connectors draw. */
export function connectorSettingViews(self: ConnectorSettingHost) {
  return {
    /**
     * #getter
     * Whether the pileup connectors draw: never with the pileup hidden,
     * always in chain layout, where a connector is how a chain's reads join,
     * and otherwise as `pileup.connectors.show` says.
     */
    get drawsConnectors() {
      // A chain-layout off switch was tried and removed: all it did was turn
      // the gold split connector into a grey hairline, a recolor that read as
      // a bug
      return self.showPileup && (self.unit === 'chain' || self.showConnectors)
    },
  }
}

/** What {@link arcViews} reads. */
export interface ArcHost {
  drawnReadConnections: ReadConnectionsMode
  rpcDataMap: ReadonlyMap<number, GroupedAlignmentsResult>
  rawDataByGroup: ReadonlyMap<string, Map<number, WorkerPileupData>>
  canonicalLoadedRegionInfos: RegionInfo[]
  canonicalDisplayedRegionInfos: RegionInfo[]
  connectionFilter: ConnectionFilter
  showOrdinaryPairs: boolean
  canonicalRefName: CanonicalRefName | undefined
}

/** The read-connection arcs, collected once and resolved from that collection. */
export function arcViews(self: ArcHost) {
  return {
    /**
     * #getter
     * THE arc resolution: both halves from one pass, read through
     * `arcsByGroup` (arcs inside one region) or `crossRegionArcsByGroup`
     * (arcs joining two). `resolveArcsByGroup` owns the whole fan-out
     * because the pooled arc scale (`poolArcScale`) describes the fetch,
     * not a lane. Hidden lanes must stay out: the cross-group scans
     * (`arcsYDomainBp`, `arcLegendCategories`) walk every entry.
     */
    get arcsResult(): ArcsByGroupResult {
      return self.drawnReadConnections === 'off' || self.rpcDataMap.size === 0
        ? {
            byGroup: new Map(),
            crossRegionByGroup: new Map(),
            inkGroupKeys: new Set(),
            colorSlots: new Set(),
            maxFlatArcSpanBp: 0,
          }
        : resolveArcsByGroup(
            this.arcCollection,
            {
              loaded: self.canonicalLoadedRegionInfos,
              displayed: self.canonicalDisplayedRegionInfos,
            },
            {
              cloud: self.drawnReadConnections === 'rule',
              filter: self.connectionFilter,
              showOrdinaryPairs: self.showOrdinaryPairs,
              canonicalRefName: self.canonicalRefName,
            },
          )
    },

    /**
     * #getter
     * The collection half of `arcsResult` (`collectArcs`), which the
     * connectors read for the inter-chromosomal floor with the band
     * off, so both marks drop the same connections.
     */
    get arcCollection() {
      return collectArcs(self.rawDataByGroup, self.canonicalLoadedRegionInfos, {
        filter: self.connectionFilter,
        canonicalRefName: self.canonicalRefName,
      })
    },
  }
}

/** What {@link connectorViews} reads. */
export interface ConnectorHost {
  laidOutByGroupUncolored: LaidOutByGroup
  groupLayoutContext: GroupLayoutContext
  groupRowCaps: ReadonlyMap<string, RowCap>
  collapsedGroups: ReadonlySet<string>
  drawsConnectors: boolean
  canonicalRefName: CanonicalRefName | undefined
  canonicalLoadedRegions: ReadonlyMap<number, RegionBounds>
  connectionFilter: ConnectionFilter
  arcCollection: { belowFloor: ReadonlySet<string> }
}

/** The pileup's connectors over the laid-out sections. */
export function connectorViews(self: ConnectorHost) {
  return {
    /**
     * #getter
     * Which pairs the connectors draw under `connectionFilter`. The
     * inter-chromosomal floor comes from the arc band's collection
     * stage, which runs only once a connector crosses chromosomes.
     */
    get connectorFilter() {
      return connectorFilterOf(
        self.connectionFilter,
        i => self.canonicalLoadedRegions.get(i)?.refName,
        () => self.arcCollection.belowFloor,
      )
    },

    /**
     * #getter
     * Every read connector per group, from one walk of its reads: the
     * straight-line pass's records and the pairs the connector mark
     * draws. Reads the layout tier, so a band resize, height drag or
     * recolor reuses them.
     */
    get connectorsByGroup() {
      return resolveConnectorsByGroup(
        self.laidOutByGroupUncolored,
        {
          draws: self.drawsConnectors,
          canonicalRefName: self.canonicalRefName,
          refNameAt: i => self.canonicalLoadedRegions.get(i)?.refName,
          admits: this.connectorFilter,
        },
        key =>
          laneLayoutOf(
            self.groupLayoutContext,
            key,
            self.groupRowCaps,
            self.collapsedGroups,
          ) === 'stacked',
      )
    },
  }
}
