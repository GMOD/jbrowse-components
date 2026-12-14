import { ConfigurationReference, setConf } from '@jbrowse/core/configuration'
import { radioItems, toggleItem } from '@jbrowse/core/ui/menuItems'
import { utrDefaultColor } from '@jbrowse/core/ui/palette'
import { isGeneLikeType, pluralize } from '@jbrowse/core/util'
import { predicatesOf, replaceField } from '@jbrowse/core/util/fieldPredicate'
import { isJexl } from '@jbrowse/core/util/jexlStrings'
import {
  categoryEntries,
  categoryFilterItem,
  categoryOf,
} from '@jbrowse/display-kit/categoryFilter'
import { types } from '@jbrowse/mobx-state-tree'
import LabelIcon from '@mui/icons-material/Label'
import SegmentIcon from '@mui/icons-material/Segment'
import UnfoldLessIcon from '@mui/icons-material/UnfoldLess'

import { SUBFEATURE_LABEL_OPTIONS } from '../RenderFeatureDataRPC/displayModes.ts'
import {
  addTrimmedIsoformPicks,
  mergeIsoformPicks,
} from '../RenderFeatureDataRPC/isoformPicks.ts'
import { GENE_LIKE_FIELD } from '../RenderFeatureDataRPC/renderConfig.ts'
import baseStateModelFactory from './baseModel.ts'
import { basicDisplayGlyphViews } from './basicDisplayLayoutViews.ts'
import { collapseIntronsMenuItem } from './collapseIntronsMenu.ts'
import { geneGlyphRequestViews } from './featureRequestViews.ts'
import { planIsoformTrims } from './isoformTrim.ts'
import { hintedRadioItems, inertLabelHint } from './trackMenus.ts'
import { TRANSCRIPT_MODE_OPTIONS } from './transcriptMode.ts'

import type { DisplayConfig } from '../RenderFeatureDataRPC/renderConfig.ts'
import type { IsoformStack } from '../RenderFeatureDataRPC/rpcTypes.ts'
import type {
  LinearBasicDisplayConfig,
  LinearBasicDisplayConfigModel,
} from './configSchema.ts'
import type { MenuItem } from '@jbrowse/core/ui'
import type { CategoryFilter } from '@jbrowse/display-kit/categoryFilter'
import type { Instance } from '@jbrowse/mobx-state-tree'

export type { Region } from '@jbrowse/core/util'

/**
 * #stateModel LinearBasicDisplay
 * GPU-accelerated feature display with gene-specific UI on top of the shared
 * canvas base display (`LinearFeatureBaseDisplay`).
 * #example
 * A `FeatureTrack` with compact features on one row. `compactness` is
 * `normal`, `compact` or `superCompact`; `collapsed` packs every feature onto
 * one row and hides the labels:
 * ```js
 * {
 *   type: 'FeatureTrack',
 *   trackId: 'genes',
 *   name: 'Genes',
 *   assemblyNames: ['hg38'],
 *   adapter: {
 *     type: 'Gff3TabixAdapter',
 *     uri: 'https://example.com/genes.gff3.gz',
 *   },
 *   displays: [
 *     {
 *       type: 'LinearBasicDisplay',
 *       displayId: 'genes-LinearBasicDisplay',
 *       height: 200,
 *       compactness: 'compact',
 *       collapsed: true,
 *     },
 *   ],
 * }
 * ```
 */
export default function stateModelFactory(
  configSchema: LinearBasicDisplayConfigModel,
) {
  return baseStateModelFactory(configSchema)
    .props({
      type: types.literal('LinearBasicDisplay'),
      // Reclaims this display's own slots: the base declares `configuration`
      // off the shared canvas schema, so `getConf`/`setConf` there see only
      // base slots.
      configuration: ConfigurationReference(configSchema),
    })
    .volatile(() => ({
      geneGlyphNoticeDismissed: false,
    }))
    .views(self => ({
      /**
       * #getter
       * The config typed off this display's own schema, reclaiming its slots
       * for direct reads the way `configuration` above does for `getConf`.
       */
      get conf(): LinearBasicDisplayConfig {
        return self.configuration
      },

      // Raw slot rather than getConf: a jexl color evaluated without a
      // feature throws. Unset, a UTR takes the solid fill where one paints.
      get utrColor(): string {
        const raw = this.conf.utrs.encoding.color.value
        return raw !== undefined && !isJexl(raw)
          ? raw
          : self.colorByMode === 'solid' && self.solidColor !== undefined
            ? self.solidColor
            : utrDefaultColor
      },

      get genesFilter(): CategoryFilter | undefined {
        return categoryOf(
          predicatesOf(self.configuration.filter),
          GENE_LIKE_FIELD,
        )
      },
    }))
    .views(self => basicDisplayGlyphViews(self))
    .views(geneGlyphRequestViews)
    .views(self => ({
      // Shown in every mode, so picking "All transcripts" from the control
      // does not make the control disappear.
      get showGeneGlyphNotice() {
        return [...self.rpcDataMap.values()].some(
          data => data.hasMultiIsoformGenes,
        )
      },

      /**
       * #getter
       * What picked the transcript each collapsed gene in the loaded view is
       * showing, summed over its regions: the chip names the commonest rule
       * (`RefSeq Select`) instead of only saying that transcripts are hidden.
       */
      get geneGlyphIsoformPicks() {
        return addTrimmedIsoformPicks(
          mergeIsoformPicks(
            [...self.rpcDataMap.values()].map(data => data.isoformPicks),
          ),
          [...this.geneGlyphTrimmedGenes.values()],
        )
      },

      // Re-planned from the stacks rather than read off the trimmed layout,
      // because a trimmed gene draws exactly like a gene with that many
      // transcripts.
      get geneGlyphTrimmedGenes() {
        const maxIsoforms = self.fitStage.maxIsoforms
        const stacks: [string, IsoformStack][] = []
        const seen = new Set<string>()
        for (const data of self.rpcDataMap.values()) {
          for (const item of data.flatbushItems) {
            if (item.isoformStack && !seen.has(item.featureId)) {
              seen.add(item.featureId)
              stacks.push([item.featureId, item.isoformStack])
            }
          }
        }
        return planIsoformTrims(
          stacks,
          maxIsoforms,
          self.expandedGeneIdSet,
          self.layoutInputs.bpPerPx,
        ).trims
      },

      /**
       * #getter
       * The isoform count the fit ladder trimmed to, or undefined when
       * nothing on screen was trimmed.
       */
      get geneGlyphIsoformCap(): number | undefined {
        return self.fitStage.maxIsoforms
      },

      get geneGlyphCollapsed() {
        return (
          self.effectiveTranscriptMode === 'representative' ||
          this.geneGlyphIsoformCap !== undefined
        )
      },
    }))
    .actions(self => ({
      // Member by member, so Off keeps the placement for the way back.
      setSubfeatureLabels(value: DisplayConfig['subfeatureLabels']) {
        setConf(self, ['labels', 'subfeatures', 'show'], value !== 'none')
        if (value !== 'none') {
          setConf(self, ['labels', 'subfeatures', 'placement'], value)
        }
      },

      setTranscriptMode(value: DisplayConfig['transcriptMode']) {
        setConf(self, ['transcripts', 'mode'], value)
      },

      dismissGeneGlyphNotice() {
        self.geneGlyphNoticeDismissed = true
      },

      setGenesFilter(value?: CategoryFilter) {
        setConf(
          self.configuration,
          'filter',
          replaceField(
            predicatesOf(self.configuration.filter),
            GENE_LIKE_FIELD,
            categoryEntries(GENE_LIKE_FIELD, value),
          ),
        )
      },

      setShowArrows(value: boolean) {
        setConf(self, ['arrows', 'show'], value)
      },

      setShowChevrons(value: boolean) {
        setConf(self, ['chevrons', 'show'], value)
      },

      setUtrColor(color?: string) {
        setConf(self, ['utrs', 'encoding', 'color', 'value'], color)
      },
    }))
    .views(self => ({
      // No in-repo caller: jbrowse-plugin-msaview reads it off the display to
      // gate "Launch MSA view", and pluginFacingDisplayApi.test.ts is the guard.
      /**
       * #getter
       * whether the right-clicked feature is a gene, transcript or RNA
       */
      get isGeneLike() {
        return isGeneLikeType(self.contextMenuInfo?.item.type)
      },

      /**
       * #getter
       * This display's answer to the base's isoform-collapse chrome hook (see
       * `geneGlyphNotice` on the canvas base): absent unless the loaded data
       * has a multi-isoform gene, so switching modes is meaningful.
       */
      get geneGlyphNotice() {
        return self.showGeneGlyphNotice
          ? {
              collapsed: self.geneGlyphCollapsed,
              maxIsoforms: self.geneGlyphIsoformCap,
              picks: self.geneGlyphIsoformPicks,
              dismissed: self.geneGlyphNoticeDismissed,
              mode: self.transcriptMode,
              setMode: self.setTranscriptMode,
              dismiss: self.dismissGeneGlyphNotice,
            }
          : undefined
      },
    }))
    .views(self => {
      const superShowSubmenuCheckboxItems = self.showSubmenuCheckboxItems
      const superTrackMenuItems = self.trackMenuItems
      const superContextMenuItems = self.contextMenuItems
      const superFilterSubMenuItems = self.filterSubMenuItems
      return {
        filterSubMenuItems() {
          return [
            ...superFilterSubMenuItems(),
            categoryFilterItem(
              {
                noun: 'Genes',
                all: 'All features',
                only: 'Only genes',
                exclude: 'Hide genes',
                helpText:
                  'Gene-like top-level features: every gene, transcript and RNA type, the configured transcript and container types, and a top-level CDS.',
              },
              self.genesFilter,
              genes => {
                self.setGenesFilter(genes)
              },
            ),
          ]
        },

        showSubmenuCheckboxItems() {
          return [
            ...superShowSubmenuCheckboxItems(),
            toggleItem('Show arrows', self.showArrows, show => {
              self.setShowArrows(show)
            }),
            toggleItem('Show chevrons', self.showChevrons, show => {
              self.setShowChevrons(show)
            }),
          ]
        },

        trackMenuItems(): MenuItem[] {
          return [
            ...superTrackMenuItems(),
            {
              label: 'Subfeature labels',
              icon: LabelIcon,
              subMenu: hintedRadioItems(
                self.subfeatureLabels,
                SUBFEATURE_LABEL_OPTIONS,
                mode => {
                  self.setSubfeatureLabels(mode)
                },
                inertLabelHint(
                  self,
                  self.subfeatureLabels,
                  self.renderedLabels.showSubfeatureLabels
                    ? undefined
                    : 'hidden to fit',
                ),
              ),
            },
            {
              label: 'Gene glyph',
              icon: SegmentIcon,
              subMenu: [
                ...radioItems(
                  TRANSCRIPT_MODE_OPTIONS,
                  self.transcriptMode,
                  value => {
                    self.setTranscriptMode(value)
                  },
                ),
                // Absent while nothing is expanded, so the submenu stays the
                // mode radio on every ordinary track.
                ...(self.expandedGeneIds.length > 0
                  ? [
                      {
                        label: `Collapse ${self.expandedGeneIds.length} expanded ${pluralize(self.expandedGeneIds.length, 'gene')}`,
                        icon: UnfoldLessIcon,
                        onClick: () => {
                          self.clearExpandedGenes()
                        },
                      },
                    ]
                  : []),
              ],
            },
          ]
        },

        contextMenuItems() {
          const base = superContextMenuItems()
          const info = self.contextMenuInfo
          // Unlike `laidOutDataMap`, it still holds the isoforms the fit trimmed,
          // which the dialog lists by name.
          const data = info && self.rpcDataMap.get(info.displayedRegionIndex)
          return info?.item.collapsibleIntrons
            ? [
                ...base,
                collapseIntronsMenuItem(
                  self,
                  info,
                  data ? data.subfeatureInfos : [],
                ),
              ]
            : base
        },
      }
    })
}

export type LinearBasicDisplayStateModel = ReturnType<typeof stateModelFactory>

declare module '@jbrowse/core/PluginManager' {
  interface DisplayTypeRegistry {
    LinearBasicDisplay: LinearBasicDisplayStateModel
  }
}

export type LinearBasicDisplayModel = Instance<LinearBasicDisplayStateModel>
