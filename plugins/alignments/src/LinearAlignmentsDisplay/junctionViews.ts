import { stableIdentityComputed } from '@jbrowse/display-kit/stableIdentityComputed'

import { regionFinder } from '../features/junctions/bandFeed.ts'
import {
  joinSupportingReadSlots,
  junctionSupportingReadSlots,
} from '../features/junctions/supportingReads.ts'
import { bandChips } from './bandChips.ts'
import { junctionKeyOf } from './keyWindows.ts'

import type { CanonicalRefName, RegionInfo } from '../features/arcs/arcTypes.ts'
import type { MergedJunction } from '../features/junctions/junctions.ts'
import type { HoveredJunction } from '../features/junctions/supportingReads.ts'
import type { LaneSection } from './lanes.ts'
import type { KeyWindow } from '@jbrowse/display-kit/keyWindows'

/** What {@link junctionViews} reads. */
export interface JunctionViewsHost {
  view: {
    initialized: boolean
    visibleRegionsPx: readonly { displayedRegionIndex: number }[]
  }
  showJunctions: boolean
  renderSections: readonly LaneSection[]
  showPileup: boolean
  showsGroupLabels: boolean
  showLegend: boolean
  keyWindows: readonly KeyWindow[]
  loadedRegions: ReadonlyMap<number, { refName: string }>
  canonicalViewRefName: (refName: string) => string
  canonicalLoadedRegionInfos: readonly RegionInfo[]
  loadedJunctionsByGroup: ReadonlyMap<
    string,
    ReadonlyMap<string, MergedJunction>
  >
  canonicalRefName: CanonicalRefName | undefined
}

/**
 * The junctions each lane draws, the band chips they shape, their key, and
 * the reads supporting one.
 */
export function junctionViews(self: JunctionViewsHost) {
  const screenRegions = stableIdentityComputed(() => {
    const view = self.view
    const visible = new Set(
      view.initialized
        ? view.visibleRegionsPx.map(r => r.displayedRegionIndex)
        : [],
    )
    return self.canonicalLoadedRegionInfos.filter(r =>
      visible.has(r.displayedRegionIndex),
    )
  })
  const regionRefName = (i: number) => {
    const region = self.loadedRegions.get(i)
    return region && self.canonicalViewRefName(region.refName)
  }
  return {
    /**
     * #getter
     * The junctions each lane draws: those its loaded regions' merge passes
     * (`loadedJunctionsByGroup`), as that merge counts them, which touch a
     * loaded region on screen. One within a reference touches it where its
     * span meets the region, and a join between references where a foot
     * lies in it. The band, its chips and the key all read this one list.
     * It follows the loaded data, the filters and which regions are on
     * screen, never the pan within them: only the count labels
     * (`junctionLabels`) read that. Not a lane field: a lane feeds the
     * LAYOUT, which the on-screen region set must never reach.
     */
    get junctionSections() {
      return self.showJunctions && self.view.initialized
        ? sectionsOnScreen(
            self.renderSections,
            self.loadedJunctionsByGroup,
            screenRegions.get(),
          )
        : []
    },

    /**
     * #getter
     * Whether any lane has a junction to draw. What the view's region
     * table and the count labels wait on, so a track of unspliced reads
     * pays for neither.
     */
    get drawsJunctions() {
      return this.junctionSections.some(sec => sec.junctions.length > 0)
    },

    /**
     * #getter
     * The chips naming each band that draws, in content space, once
     * for the stack, and the row the topmost section chip carries
     * (`bandChips`).
     */
    get bandChips() {
      const junctionSections = this.junctionSections
      return bandChips(
        self.renderSections.map((sec, i) => ({
          ...sec,
          junctionsOverCoverage:
            junctionSections[i]?.junctions.some(
              j => !sec.junctionsStripKeys.has(j.key),
            ) ?? false,
        })),
        self.showPileup,
        self.showsGroupLabels,
      )
    },

    /**
     * #getter
     * The splice junction strands and other junction kinds drawn in
     * `keyWindows`, one key row each (`junctionKeyOf`). Read off the
     * merged junctions and the settled window rather than the projected
     * arcs, so a pan's frames do not rebuild the legend.
     */
    get junctionLegendKeys() {
      return junctionKeyOf(
        self.showLegend
          ? this.junctionSections.flatMap(sec => sec.junctions)
          : [],
        self.keyWindows.map(w => ({
          ...w,
          refName: self.canonicalViewRefName(w.refName),
        })),
      )
    },

    /**
     * #method
     * The slots of the reads that support the junction, in its lane, or
     * in every drawn lane for a junction naming none. A join between
     * references lights its reads' pieces at its end in whichever lane
     * holds them (`joinSupportingReadSlots`).
     */
    junctionSupportingReadSlots(junction: HoveredJunction) {
      const { groupKey } = junction
      const regionsOf = (sec: LaneSection) =>
        [...sec.laidOutPileupMap].map(([i, data]) => ({
          groupKey: sec.groupKey,
          displayedRegionIndex: i,
          refName: regionRefName(i),
          data,
        }))
      return junction.kind === 'splitInterchrom' && groupKey !== undefined
        ? joinSupportingReadSlots(
            self.renderSections.flatMap(regionsOf),
            { ...junction, groupKey },
            self.canonicalRefName,
          )
        : self.renderSections
            .filter(s => groupKey === undefined || s.groupKey === groupKey)
            .flatMap(sec =>
              junctionSupportingReadSlots(
                regionsOf(sec),
                { ...junction, groupKey: sec.groupKey },
                self.canonicalRefName,
              ),
            )
    },
  }
}

function sectionsOnScreen(
  sections: readonly LaneSection[],
  loaded: ReadonlyMap<string, ReadonlyMap<string, MergedJunction>>,
  screen: readonly RegionInfo[],
) {
  const holding = regionFinder(screen)
  const touches = (j: MergedJunction) =>
    j.endRefName === j.refName
      ? screen.some(
          r =>
            r.refName === j.refName &&
            Math.min(j.start, j.end) <= r.end &&
            Math.max(j.start, j.end) >= r.start,
        )
      : holding(j.refName, j.start) !== undefined ||
        holding(j.endRefName, j.end) !== undefined
  return sections.map(sec => ({
    groupKey: sec.groupKey,
    junctionsStripKeys: sec.junctionsStripKeys,
    junctions: [...(loaded.get(sec.groupKey)?.values() ?? [])].filter(touches),
  }))
}
