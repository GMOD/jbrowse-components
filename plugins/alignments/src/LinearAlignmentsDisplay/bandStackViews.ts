import { junctionHangs } from '../features/junctions/bandFeed.ts'
import { loadedJunctionsByGroup, stripKeysByGroup } from './groupedDataMaps.ts'
import {
  boundLaneBandHeights,
  dragLaneBand,
  dragPileupHiddenStrip,
  fittedLaneBandHeights,
  laneSlotHeight,
  pileupHiddenBands,
  pileupHiddenHeight,
} from './sectionLayout.ts'

import type { GroupedAlignmentsResult } from '../RenderAlignmentDataRPC/types.ts'
import type { CanonicalRefName, RegionInfo } from '../features/arcs/arcTypes.ts'
import type { JunctionFilter } from '../shared/types.ts'
import type {
  ReadConnectionsMode,
  ReadConnectionsPlacement,
  JunctionsPlacement,
} from './constants.ts'
import type { LaneBandsInput, StripKey } from './sectionLayout.ts'
import type { BandPlot } from '@jbrowse/core/util/bandLayout'

/** What {@link junctionsStripViews} reads: the fetch and the junction settings. */
export interface JunctionsStripHost {
  rpcDataMap: ReadonlyMap<number, GroupedAlignmentsResult>
  junctionFilter: JunctionFilter
  effectiveJunctionsPlacement: JunctionsPlacement
  loadedRegions: ReadonlyMap<number, { refName: string }>
  hiddenGroups: ReadonlySet<string>
  canonicalRefName: CanonicalRefName | undefined
  canonicalViewRefName: (refName: string) => string
  canonicalDisplayedRegionInfos: readonly RegionInfo[]
  canonicalLoadedRegionInfos: readonly RegionInfo[]
}

/** Which junctions draw in the junctions strip, per lane. */
export function junctionsStripViews(self: JunctionsStripHost) {
  return {
    /**
     * #getter
     * Per group, which junctions draw in the junctions strip (by
     * `junctionKey`): the one junctions side decision, read by
     * `junctionsStripLanes` to reserve the strip and `themed`'s junctions
     * feeds to place each arc. refNames come from `loadedRegions`, as the
     * assembly names them (`canonicalViewRefName`), keeping this a tier-1
     * (fetch) derivation. A region not yet loaded gets a unique
     * key, so regions not proven to share a chromosome never pool onto
     * one bp line. A junction the band cannot hang (`junctionHangs`), a
     * foot on no displayed region or a join's on no loaded one, reserves
     * nothing; the displayed and loaded regions change with navigation and
     * the fetch, never with pan.
     */
    get junctionsStripKeysByGroup() {
      return stripKeysByGroup(
        this.loadedJunctionsByGroup,
        self.effectiveJunctionsPlacement,
      )
    },

    /**
     * #getter
     * Per group, the junctions its loaded regions merge into that pass the
     * junction filter and the band can hang, by `junctionKey`: what
     * the band may draw, whatever part of it is on screen, and what the
     * strip is laid out for.
     */
    get loadedJunctionsByGroup() {
      return loadedJunctionsByGroup(self.rpcDataMap, {
        filter: self.junctionFilter,
        refNameFor: i => {
          const region = self.loadedRegions.get(i)
          return region ? self.canonicalViewRefName(region.refName) : `#${i}`
        },
        hidden: self.hiddenGroups,
        canonicalRefName: self.canonicalRefName,
        hangs: junctionHangs(
          self.canonicalDisplayedRegionInfos,
          self.canonicalLoadedRegionInfos,
        ),
      })
    },

    /**
     * #getter
     * Group keys whose junctions draw in the junctions strip, i.e.
     * the lanes that strip is reserved for.
     */
    get junctionsStripLanes(): ReadonlySet<string> {
      return new Set(
        [...this.junctionsStripKeysByGroup]
          .filter(([, down]) => down.size > 0)
          .map(([key]) => key),
      )
    },
  }
}

/** What {@link bandStackViews} reads: the band settings, the lanes and the track's height. */
export interface BandStackHost {
  showCoverage: boolean
  coverageHeight: number
  drawnReadConnections: ReadConnectionsMode
  readConnectionsPlacement: ReadConnectionsPlacement
  readConnectionsHeight: number
  showJunctions: boolean
  junctionsHeight: number
  effectiveJunctionsPlacement: JunctionsPlacement
  arcsResult: { inkGroupKeys: ReadonlySet<string> }
  junctionsStripLanes: ReadonlySet<string>
  bandPlot: BandPlot
  showPileup: boolean
  autoHeight: boolean
  fitTargetHeight: number
  growMaxHeight: number
  fitHeight?: number
  groupOrder: readonly unknown[]
}

/**
 * The band stack above each lane's pileup: as stated and bound, which the row
 * budget and the band drags read, and as drawn, which fills each lane's slot
 * while the pileup is hidden.
 */
export function bandStackViews(self: BandStackHost) {
  return {
    /**
     * #getter
     * A lane's bands as stated: the height slots, the settings
     * and whether any lane has arcs or a junction bound for its
     * strip.
     */
    get statedLaneBands() {
      return {
        showCoverage: self.showCoverage,
        coverageHeight: self.coverageHeight,
        drawnReadConnections: self.drawnReadConnections,
        readConnectionsPlacement: self.readConnectionsPlacement,
        readConnectionsHeight: self.readConnectionsHeight,
        showJunctions: self.showJunctions,
        junctionsHeight: self.junctionsHeight,
        junctionsPlacement: self.effectiveJunctionsPlacement,
        hasArcs: self.arcsResult.inkGroupKeys.size > 0,
        hasJunctionsStripArcs: self.junctionsStripLanes.size > 0,
      }
    },

    /**
     * #getter
     * The three stated band heights bound against `bandPlot` top-down
     * (`boundStackedBands`), since a config or a session snapshot states a
     * height no drag clamped. The same whether or not the pileup shows.
     */
    get statedBandHeights() {
      return boundLaneBandHeights(this.statedLaneBands, self.bandPlot)
    },

    /**
     * #getter
     * The pooled band stack as stated: the bound heights, the settings, and
     * whether any lane has arcs or a junction bound for its strip.
     * The row budget and the band drags read it, never the fitted stack, so
     * hiding the pileup moves no row pitch and no stated height.
     */
    get laneBandsInput() {
      return { ...this.statedLaneBands, ...this.statedBandHeights }
    },

    /**
     * #getter
     * The px each lane takes while the pileup is hidden: the track's height
     * (`pileupHiddenHeight`) split evenly over the drawn lanes, collapsed ones
     * included, in whole px, so the stack never outgrows the track.
     */
    get laneSlot() {
      return laneSlotHeight(this.drawnHiddenHeight, self.groupOrder.length)
    },

    /**
     * #getter
     * `pileupHiddenHeight`, no taller than the window fit allows.
     */
    get drawnHiddenHeight() {
      return Math.min(pileupHiddenHeight(self), self.fitHeight ?? Infinity)
    },

    /**
     * #getter
     * The stated stack the bands fill each lane's slot from while the pileup
     * is hidden, bound against the track's height (`pileupHiddenBands`), as
     * MAF binds its bands with its rows hidden: with coverage, the strips
     * keep their stated heights, leaving the coverage its floor, and the
     * coverage takes the rest; without it, top-down with no floor kept for
     * rows.
     */
    get pileupHiddenBandsInput() {
      return pileupHiddenBands(this.statedLaneBands, this.drawnHiddenHeight)
    },

    /**
     * #getter
     * `statedBandHeights` as a pileup on screen draws them: in `grow` a track
     * the window fit cut binds its bands within the cut, so they shrink rather
     * than run off its foot. The other modes' `bandPlot` is cut already. The
     * row budget and the height `grow` asks for keep the uncut stack.
     */
    get shownBandHeights() {
      const { bandPlot, fitHeight } = self
      return fitHeight !== undefined && fitHeight < bandPlot.height
        ? boundLaneBandHeights(this.statedLaneBands, {
            ...bandPlot,
            height: fitHeight,
          })
        : this.statedBandHeights
    },

    /**
     * #getter
     * The band settings each lane reserves its strips from:
     * the stated ones at `shownBandHeights` while the pileup shows,
     * `pileupHiddenBandsInput` while it is hidden.
     */
    get drawnLaneBandsInput() {
      return self.showPileup
        ? { ...this.statedLaneBands, ...this.shownBandHeights }
        : this.pileupHiddenBandsInput
    },

    /**
     * #getter
     * The three band heights as every consumer draws them: the stated
     * heights while the pileup shows, and while it is hidden the pooled
     * stack fitted to fill `laneSlot` (`fittedLaneBandHeights`): the
     * strips at their stated heights and the coverage taking the rest, or
     * with coverage off, the strips in proportion to their stated heights.
     */
    get bandHeights() {
      return self.showPileup
        ? this.shownBandHeights
        : fittedLaneBandHeights(this.pileupHiddenBandsInput, this.laneSlot)
    },
  }
}

/** What {@link dragStripHeight} reads: both stacks and which one draws. */
export interface StripDragHost {
  showPileup: boolean
  laneBandsInput: LaneBandsInput
  bandPlot: BandPlot
  pileupHiddenBandsInput: LaneBandsInput
  laneSlot: number
}

/**
 * The stated height one drag of strip `key` writes: clamped against the
 * pileup's plot while it shows (`dragLaneBand`), and while it is
 * hidden to the room that leaves each lane's coverage its floor
 * (`dragPileupHiddenStrip`).
 */
export function dragStripHeight(
  self: StripDragHost,
  key: StripKey,
  target: number,
) {
  return self.showPileup
    ? dragLaneBand(self.laneBandsInput, key, self.bandPlot, target)
    : dragPileupHiddenStrip(
        self.pileupHiddenBandsInput,
        key,
        self.laneSlot,
        target,
      )
}
