import { ConfigurationReference, setConf } from '@jbrowse/core/configuration'
import { amendStep } from '@jbrowse/core/util/TimeTraveller'
import { stableIdentityComputed } from '@jbrowse/display-kit/stableIdentityComputed'
import { parseChrBp } from '@jbrowse/ld-core'
import { getSnapshot, types } from '@jbrowse/mobx-state-tree'
import { stateModelFactory as markStateModelFactory } from '@jbrowse/plugin-marks/LinearMarkDisplay/stateModel'
import { namedAutorun } from '@jbrowse/render-core/namedReactions'

import { LD_FIELD, LD_ROLE_FIELD } from '../GWASAdapter/ldFields.ts'
import { LD_WINDOW_BP } from '../GWASAdapter/ldJoin.ts'
import { readMissingScoreColumn } from '../GWASAdapter/missingScoreColumn.ts'
import { readTopHits } from '../GWASAdapter/topHit.ts'
import { chrBpLabel, indexSnpLabel, placeIndexSnp } from './indexSnp.ts'
import { ldJoinFor, suppliesLd } from './ldJoinResolver.ts'
import { ldPeers } from './ldPeers.ts'
import {
  colorsByLd,
  namesLd,
  placesEachSnp,
  readsLd,
  withLd,
  withoutLd,
} from './ldPlot.ts'

import type { LdJoin } from '../GWASAdapter/ldJoin.ts'
import type { LinearManhattanDisplayConfigModel } from './configSchemaFactory.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { MenuItem } from '@jbrowse/core/ui'
import type { Region } from '@jbrowse/core/util'
import type { Instance } from '@jbrowse/mobx-state-tree'

const LD_PLOT_FIELDS = { numeric: [LD_FIELD], categorical: [LD_ROLE_FIELD] }
const NO_PLOT_FIELDS = { numeric: [], categorical: [] }

/**
 * #stateModel LinearManhattanDisplay
 * #category display
 * The mark display with the LD join: an index SNP each fetch joins r² to,
 * picked once from the top hit, and the menus that color the points by it.
 */
export function stateModelFactory(
  pluginManager: PluginManager,
  configSchema: LinearManhattanDisplayConfigModel,
) {
  return types
    .compose(
      'LinearManhattanDisplay',
      markStateModelFactory(pluginManager, configSchema),
      types.model({
        /**
         * #property
         */
        type: types.literal('LinearManhattanDisplay'),
        /**
         * #property
         */
        configuration: ConfigurationReference(configSchema),
        /**
         * #property
         * The index SNP the LD join reads r² to, as a 1-based `chr:bp`. The
         * display picks the top hit on screen once, when a plot first joins
         * LD or LD coloring is turned on; after that only the user moves it.
         */
        indexSnp: types.maybe(types.string),
      }),
    )
    .views(self => ({
      /**
       * #getter
       * No byte gate: a Manhattan plot's case is a genome-wide view of summary
       * statistics, which a region budget would refuse.
       */
      get gateEnabled(): boolean {
        return false
      },
      /**
       * #getter
       * Whether the track's `GWASAdapter` has an `ldAdapter`, or any study's
       * does where `MultiWiggleAdapter` stacks several. A study with none
       * draws as "No LD data".
       */
      get hasLdData(): boolean {
        return suppliesLd(self.adapterConfig)
      },
      /**
       * #getter
       * Whether a fetch joins r² to the index: the plot names `r2` or
       * `ld_role` anywhere the worker reads, an expression or a filter
       * included, and the adapter has an LD file to read them from. Without
       * one, a plot reads `r2` off the features like any other field.
       */
      get joinsLd(): boolean {
        return this.hasLdData && namesLd(self.plotRequest())
      },
      /**
       * #getter
       * Whether "Color by LD to index SNP" is on: a mark's encoding names an
       * LD field, which the menu item writes and removes.
       */
      get ldColored(): boolean {
        return this.hasLdData && self.conf.marks.some(readsLd)
      },
      /**
       * #getter
       * The two fields the LD join writes, for Edit plot to offer.
       */
      get joinedPlotFields() {
        return this.hasLdData ? LD_PLOT_FIELDS : NO_PLOT_FIELDS
      },
      /**
       * #getter
       * Whether "Color by LD to index SNP" has a point mark to color.
       */
      get ldColorable(): boolean {
        return self.conf.marks.some(m => colorsByLd(m, self.sharedSteps))
      },
      /**
       * #getter
       * Whether an index SNP picked here or on another track would color this
       * plot: it joins LD already, or has a point mark LD coloring can color.
       */
      get takesLdIndex(): boolean {
        return this.hasLdData && (this.joinsLd || this.ldColorable)
      },
    }))
    .views(self => {
      // Identity-stable, since it reads the live viewport and the corner's
      // notice chip follows it, on every frame of a gesture.
      const ldNotices = stableIdentityComputed((): string[] => {
        const { indexSnp, trackVisibleRegions } = self
        if (
          !self.joinsLd ||
          indexSnp === undefined ||
          trackVisibleRegions.length === 0
        ) {
          return []
        }
        const fix =
          'right-click a point to color by LD to it, or use LD → Set index SNP to top hit in the track menu'
        if (!parseChrBp(indexSnp)) {
          return [
            `The LD index SNP ${indexSnp} names no chr:bp position, so no point is colored by LD: ${fix}`,
          ]
        }
        const inReach = trackVisibleRegions.some(block => {
          const index = placeIndexSnp(self, indexSnp, block.assemblyName)
          return (
            index?.refName === block.refName &&
            block.end > index.start - LD_WINDOW_BP &&
            block.start <= index.start + LD_WINDOW_BP
          )
        })
        return inReach
          ? []
          : [
              `No point on screen is within ${LD_WINDOW_BP / 1_000_000} Mb of the LD index SNP ${indexSnp}, so none is colored by LD: ${fix}`,
            ]
      })
      return {
        /**
         * #getter
         * Why the LD join colors no point on screen, where the index is the
         * reason.
         */
        get ldNotices(): string[] {
          return ldNotices.get()
        },
      }
    })
    .views(self => ({
      /**
       * #getter
       * The highest-scoring SNP on screen, as a 1-based `chr:bp`.
       * `GWASAdapter` reports each region's top hits off the file, so no
       * filter, zoom gate or mark of the plot moves it. A fetch reaches past
       * the screen and a region scrolled off screen stays loaded, so only a
       * hit inside a visible block counts.
       *
       * A tie goes to the lowest region index, then the lowest position,
       * never to arrival order, so one load picks the same SNP however its
       * regions, or a stack's studies, land (`ldAutoIndex.test.ts`). A stack's
       * hidden rows count too, since a focus moves no index.
       */
      get topSnp(): string | undefined {
        const blocks = self.trackVisibleRegions.toSorted(
          (a, b) =>
            a.displayedRegionIndex - b.displayedRegionIndex ||
            a.start - b.start,
        )
        let best: { score: number; start: number; refName: string } | undefined
        for (const block of blocks) {
          const idx = block.displayedRegionIndex
          const hits = self.loadedRegions.has(idx)
            ? readTopHits(self.rpcDataMap.get(idx)?.facts).toSorted(
                (a, b) => a.start - b.start,
              )
            : []
          for (const hit of hits) {
            if (
              hit.start + 1 > block.start &&
              hit.start < block.end &&
              (!best || hit.score > best.score)
            ) {
              best = { ...hit, refName: block.refName }
            }
          }
        }
        return best ? `${best.refName}:${best.start + 1}` : undefined
      },
      /**
       * #getter
       * `topSnp` once the load covering the screen is complete, or undefined:
       * mid-batch, `topSnp` is the best of what has arrived.
       */
      get settledTopSnp(): string | undefined {
        return self.viewportWithinLoadedData && !self.isLoading
          ? this.topSnp
          : undefined
      },
      /**
       * #getter
       * The index the fetch joins r² to, a fetch input, so picking one
       * refetches. Null until the first load provides a top hit.
       */
      get adapterOptions(): { ld: string | null } | undefined {
        return self.joinsLd ? { ld: self.indexSnp ?? null } : undefined
      },
      /**
       * #method
       * The LD join as one region's fetch asks the adapter for it.
       */
      resolveAdapterOptions(
        { ld }: { ld: string | null },
        region: Region,
      ): Promise<{ ld: LdJoin | null }> {
        return Promise.resolve({
          ld: ld === null ? null : ldJoinFor(self, ld, region),
        })
      },
      /**
       * #getter
       * The plot joins LD and no index is picked yet, though the loaded data
       * names a top hit: the one-time pick is due, and its refetch with it.
       */
      get indexPending(): boolean {
        return (
          self.joinsLd &&
          self.indexSnp === undefined &&
          this.topSnp !== undefined
        )
      },
      /**
       * #getter
       * `MultiRegionDisplayMixin`'s supersession hook, true while the mark
       * display's row listing is unsettled or the index pick is due.
       */
      get dataSuperseded(): boolean {
        return !self.rowListingSettled || this.indexPending
      },
      /**
       * #getter
       * The notices the display shows: a `scoreColumn` the file lacks, where a
       * mark plotting the score drew nothing, and where the plot joins LD, that
       * no point on screen lies in the LD window of the index, so none can be
       * colored by it.
       */
      get displayNotices(): string[] {
        const { skipped, total, fields } = self.skippedFeatures
        const missing =
          skipped === total && fields.includes('score')
            ? [...self.rpcDataMap.values()]
                .map(d => readMissingScoreColumn(d.facts))
                .find(said => said !== undefined)
            : undefined
        return [...(missing ? [missing] : []), ...self.ldNotices]
      },
    }))
    .actions(self => ({
      /**
       * #action
       */
      setIndexSnp(snp?: string) {
        self.indexSnp = snp
      },
      /**
       * #action
       * Color each point by its r² to the index SNP, the index a pink
       * diamond over them, or take that coloring off, leaving every other
       * member and mark of the plot as it was (`withLd`, `withoutLd`).
       * Turning it on picks the top hit on screen as the index, or leaves the
       * pick for the load in flight to make.
       */
      setLdColoring(on: boolean) {
        if (on === self.ldColored) {
          return
        }
        const marks = on
          ? withLd(self.conf.marks, self.sharedSteps)
          : withoutLd(getSnapshot(self.conf.marks))
        if (!on || marks) {
          setConf(self, 'marks', marks)
        }
        if (on && marks) {
          self.indexSnp = self.settledTopSnp ?? self.indexSnp
        }
      },
    }))
    .actions(self => ({
      /**
       * #action
       * Right-click "Color by LD to this SNP": color by r² to the clicked
       * point as the index, in one action so the fetch inputs settle once.
       */
      colorByLdToHit(hit: { refName: string; start: number }) {
        self.setLdColoring(true)
        self.indexSnp = `${hit.refName}:${hit.start + 1}`
      },
    }))
    .actions(self => ({
      /**
       * #action
       * Right-click "Color all GWAS tracks by LD to this SNP": the clicked
       * point as the index of this display and of every other in the view with
       * an LD file, so one locus compares across studies whose top hits differ.
       */
      colorAllByLdToHit(hit: { refName: string; start: number }) {
        for (const display of [self, ...ldPeers(self)]) {
          display.colorByLdToHit(hit)
        }
      },
      /**
       * #action
       * Make the top hit on screen the index.
       */
      setIndexSnpToTopHit() {
        self.indexSnp = self.settledTopSnp ?? self.indexSnp
      },
    }))
    .views(self => {
      const {
        trackMenuItems: superTrackMenuItems,
        contextMenuItems: superContextMenuItems,
      } = self
      return {
        /**
         * #method
         */
        trackMenuItems(): MenuItem[] {
          return [
            ...superTrackMenuItems(),
            ...(self.hasLdData
              ? [
                  {
                    label: 'LD',
                    subMenu: [
                      {
                        label: 'Color by LD to index SNP',
                        type: 'checkbox' as const,
                        checked: self.ldColored,
                        disabled: !self.ldColored && !self.ldColorable,
                        disabledHelpText:
                          'LD coloring colors a point mark that plots each SNP at its own position, and this plot has none: add one with Edit marks...',
                        onClick: () => {
                          self.setLdColoring(!self.ldColored)
                        },
                      },
                      {
                        label: self.settledTopSnp
                          ? `Set index SNP to top hit (${indexSnpLabel(self.settledTopSnp)})`
                          : 'Set index SNP to top hit',
                        disabled:
                          !self.joinsLd ||
                          !self.settledTopSnp ||
                          self.settledTopSnp === self.indexSnp,
                        disabledHelpText: !self.joinsLd
                          ? 'Turn on "Color by LD to index SNP" first'
                          : self.settledTopSnp
                            ? 'The index SNP is already the top hit'
                            : 'No scored SNP is loaded on screen yet',
                        onClick: () => {
                          self.setIndexSnpToTopHit()
                        },
                      },
                    ],
                  },
                ]
              : []),
          ]
        },
        /**
         * #method
         */
        contextMenuItems(): MenuItem[] {
          const hit = self.contextMenuInfo?.hit
          const mark = hit && self.conf.marks[hit.markIndex]
          if (
            !hit ||
            !mark ||
            !self.takesLdIndex ||
            !placesEachSnp(mark, self.sharedSteps)
          ) {
            return superContextMenuItems()
          }
          const snp = chrBpLabel({ refName: hit.refName, bp: hit.start + 1 })
          return [
            ...superContextMenuItems(),
            {
              label: `Color by LD to ${snp}`,
              onClick: () => {
                self.colorByLdToHit(hit)
              },
            },
            ...(ldPeers(self).length > 0
              ? [
                  {
                    label: `Color all GWAS tracks by LD to ${snp}`,
                    onClick: () => {
                      self.colorAllByLdToHit(hit)
                    },
                  },
                ]
              : []),
          ]
        },
      }
    })
    .actions(self => ({
      afterAttach() {
        // writes only while no index is picked, and its write ends that
        namedAutorun(
          self,
          () => {
            const top = self.settledTopSnp
            if (self.indexPending && top !== undefined) {
              amendStep(self, () => {
                self.setIndexSnp(top)
              })
            }
          },
          { name: 'ManhattanPickIndexSnp' },
        )
      },
    }))
}

export type LinearManhattanDisplayStateModel = ReturnType<
  typeof stateModelFactory
>

declare module '@jbrowse/core/PluginManager' {
  interface DisplayTypeRegistry {
    LinearManhattanDisplay: LinearManhattanDisplayStateModel
  }
}

export interface LinearManhattanDisplayModel extends Instance<LinearManhattanDisplayStateModel> {}
