import { stableIdentityComputed } from '@jbrowse/display-kit/stableIdentityComputed'

import { regionFinder } from '../features/junctions/bandFeed.ts'
import { visibleRegionJunctions } from '../features/junctions/computeOverlay.ts'
import { mergeJunctions } from '../features/junctions/junctions.ts'
import {
  joinSupportingReadSlots,
  junctionSupportingReadSlots,
} from '../features/junctions/supportingReads.ts'
import { bandChips } from './bandChips.ts'
import { junctionKeyOf } from './keyWindows.ts'

import type { CanonicalRefName, RegionInfo } from '../features/arcs/arcTypes.ts'
import type { MergedJunction } from '../features/junctions/junctions.ts'
import type { HoveredJunction } from '../features/junctions/supportingReads.ts'
import type { JunctionFilter } from '../shared/types.ts'
import type { LaneSection } from './lanes.ts'
import type { KeyWindow } from '@jbrowse/display-kit/keyWindows'

/** What {@link junctionViews} reads. */
export interface JunctionViewsHost {
  view: {
    initialized: boolean
    visibleRegions: readonly { refName: string; displayedRegionIndex: number }[]
  }
  showJunctions: boolean
  junctionFilter: JunctionFilter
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
  // The regions on screen as a value a pan frame compares equal:
  // `view.visibleRegions` rebuilds fresh objects every frame, and the
  // merge only needs which regions are on screen and what each is called,
  // as the assembly calls it.
  const junctionRegions = stableIdentityComputed(() => {
    const view = self.view
    return view.initialized
      ? view.visibleRegions.map(r => ({
          refName: self.canonicalViewRefName(r.refName),
          displayedRegionIndex: r.displayedRegionIndex,
        }))
      : []
  })
  const regionRefName = (i: number) => {
    const region = self.loadedRegions.get(i)
    return region && self.canonicalViewRefName(region.refName)
  }
  return {
    /**
     * #getter
     * The junctions each lane draws, merged over the regions on screen,
     * in stacking order: those its loaded regions' merge passes
     * (`loadedJunctionsByGroup`), so what is on screen never decides
     * whether a junction passes the filter or can hang, and a split
     * junction's share of depth is the loaded merge's. A join between
     * references is the loaded merge's own, drawn where a loaded region on
     * screen holds a foot, as its copy at the start, which files it, may
     * be off screen. The band, its chips
     * and the key all read this one list. A gesture owes none of it: it reads
     * loaded data, the on-screen region set and the junction filters, and
     * only the count labels (`junctionLabels`) read the pan. Not a lane
     * field: a lane feeds the LAYOUT, which the on-screen region set must
     * never reach.
     */
    get junctionSections() {
      const view = self.view
      if (!self.showJunctions || !view.initialized) {
        return []
      }
      const unfloored = { ...self.junctionFilter, minSplitFraction: undefined }
      const regions = junctionRegions.get()
      const visible = new Set(regions.map(r => r.displayedRegionIndex))
      const onScreen = regionFinder(
        self.canonicalLoadedRegionInfos.filter(r =>
          visible.has(r.displayedRegionIndex),
        ),
      )
      const footOnScreen = (j: MergedJunction) =>
        onScreen(j.refName, j.start) !== undefined ||
        onScreen(j.endRefName, j.end) !== undefined
      return self.renderSections.map(sec => {
        const loaded = self.loadedJunctionsByGroup.get(sec.groupKey)
        return {
          groupKey: sec.groupKey,
          junctionsStripKeys: sec.junctionsStripKeys,
          junctions: [
            ...[
              ...mergeJunctions(
                visibleRegionJunctions(sec.rawPileupMap, regions),
                unfloored,
                self.canonicalRefName,
              ).values(),
            ].flatMap(j => {
              const passing =
                j.endRefName === j.refName ? loaded?.get(j.key) : undefined
              return passing
                ? [{ ...j, splitFraction: passing.splitFraction }]
                : []
            }),
            ...[...(loaded?.values() ?? [])].filter(
              j => j.endRefName !== j.refName && footOnScreen(j),
            ),
          ],
        }
      })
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
