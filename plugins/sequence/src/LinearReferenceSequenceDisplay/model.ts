import {
  ConfigurationReference,
  getConf,
  setConf,
} from '@jbrowse/core/configuration'
import { REGIONS_ONLY } from '@jbrowse/core/data_adapters/dataAdapterCache'
import { BaseDisplay } from '@jbrowse/core/pluggableElementTypes/models'
import { LAUNCH_LABEL } from '@jbrowse/core/ui'
import { checkboxItem } from '@jbrowse/core/ui/menuItems'
import { makeShowSubMenu } from '@jbrowse/core/ui/showSubMenu'
import {
  getContainingTrack,
  getPaletteHost,
  getSession,
  getDialogHost,
} from '@jbrowse/core/util'
import { basePaintedAt } from '@jbrowse/core/util/Base1DUtils'
import { baseDisplayConfig } from '@jbrowse/core/util/baseDisplayConfig'
import { getGeneticCode } from '@jbrowse/core/util/geneticCodes'
import MultiRegionDisplayMixin from '@jbrowse/display-kit/MultiRegionDisplayMixin'
import TrackHeightMixin from '@jbrowse/display-kit/TrackHeightMixin'
import { fetchEachRegion } from '@jbrowse/display-kit/fetchEachRegion'
import { inJunctionReadingView } from '@jbrowse/display-kit/foundationView'
import { types } from '@jbrowse/mobx-state-tree'
import {
  containingLgv,
  GetSequenceDialog,
} from '@jbrowse/plugin-linear-genome-view'
import { installUpload } from '@jbrowse/render-core/installUpload'

import { encodeSequenceCells } from './components/sequenceCells.ts'
import {
  buildColorPalette,
  rowCount,
  rowLayout,
  showsLetters,
} from './components/sequenceGeometry.ts'
import { hoverDetailForRow } from './components/sequenceHover.ts'
import { ROW_PART } from './retired.ts'

import type { ReferenceSeqTrackConfigModel } from '../ReferenceSequenceTrack/configSchema.ts'
import type { SequenceCells } from './components/sequenceCells.ts'
import type {
  CellEncoding,
  ColorPalette,
  RowVisibility,
  SequenceRenderState,
} from './components/sequenceGeometry.ts'
import type { SequenceHover } from './components/sequenceHover.ts'
import type { LinearReferenceSequenceDisplayConfigModel } from './configSchema.ts'
import type AdapterType from '@jbrowse/core/pluggableElementTypes/AdapterType'
import type { JBrowsePalette } from '@jbrowse/core/ui/palette'
import type { IndexedRegion } from '@jbrowse/display-kit/planRegionFetch'
import type { ExportSvgDisplayOptions } from '@jbrowse/display-kit/types'
import type { Instance } from '@jbrowse/mobx-state-tree'
import type { PerRegionRenderingBackend } from '@jbrowse/render-core/perRegionRenderingBackend'

/**
 * `sequenceType` is the ReferenceSequenceTrack's own slot, not a base track
 * one, and `getContainingTrack` answers `AbstractTrackModel` — a base config.
 * This display only ever sits on that track, so name its schema and the read
 * stays checked.
 */
const referenceSeqTrack = (self: object) =>
  getContainingTrack(self) as unknown as {
    configuration: ReferenceSeqTrackConfigModel
    adapterType: AdapterType
  }

const ZOOMED_OUT_BP_PER_PX = 10
const ROW_HEIGHT_PX = 15
const COLLAPSED_HEIGHT_PX = 50

export interface SequenceRegionData {
  seq: string
  /** absolute genomic start of `seq[0]` */
  start: number
  /** NCBI genetic-code id for this region's refName, from the assembly */
  geneticCodeId: number
}

/**
 * #stateModel LinearReferenceSequenceDisplay
 * #displayFoundation MultiRegionDisplayMixin
 * Draws a `ReferenceSequenceTrack` as rows of bases: the forward strand, the
 * reverse complement and the translation frames.
 *
 * The model composes `BaseDisplay`, `TrackHeightMixin` and
 * `MultiRegionDisplayMixin`.
 */
export function modelFactory(
  configSchema: LinearReferenceSequenceDisplayConfigModel,
) {
  return types
    .compose(
      'LinearReferenceSequenceDisplay',
      BaseDisplay,
      TrackHeightMixin(),
      MultiRegionDisplayMixin(),
      types.model({
        /**
         * #property
         */
        type: types.literal('LinearReferenceSequenceDisplay'),
        /**
         * #property
         */
        configuration: ConfigurationReference(configSchema),
      }),
    )
    .views(self => ({
      /**
       * #getter
       * The fetched sequence, keyed by displayedRegionIndex — the foundation's
       * per-region store, narrowed.
       */
      get sequenceData(): ReadonlyMap<number, SequenceRegionData> {
        return self.regionPayloads as ReadonlyMap<number, SequenceRegionData>
      },
      /**
       * #getter
       */
      get view() {
        return containingLgv(self)
      },
    }))
    .views(self => ({
      /**
       * #getter
       */
      get showForward(): boolean {
        return getConf(self, ['forward', 'show'])
      },
      /**
       * #getter
       */
      get showReverse(): boolean {
        return getConf(self, ['reverse', 'show'])
      },
      /**
       * #getter
       */
      get showTranslation(): boolean {
        return getConf(self, ['translation', 'show'])
      },
      /**
       * #getter
       */
      get sequenceType() {
        return getConf(referenceSeqTrack(self), 'sequenceType')
      },
      /**
       * #method
       * `colorPalette` in another palette: the SVG export's, whose theme need
       * not be the session's.
       */
      colorPaletteIn(palette: JBrowsePalette): ColorPalette {
        return buildColorPalette(palette, self.view.translation.frame)
      },
      /**
       * #getter
       * Theme-derived fill and text color for every cell this display paints
       */
      get colorPalette(): ColorPalette {
        return this.colorPaletteIn(getPaletteHost(self).palette)
      },
      /**
       * #getter
       * the reverse-complement and translation rows are DNA-only
       */
      get isDna() {
        return this.sequenceType === 'dna'
      },
      /**
       * #getter
       * Which rows the stack is showing, as the one value `rowLayout` takes
       */
      get rowVisibility(): RowVisibility {
        return {
          showForward: this.showForward,
          showReverse: this.isDna && this.showReverse,
          showTranslation: this.isDna && this.showTranslation,
        }
      },
      /**
       * #getter
       * What the cells' encode reads beyond the sequence itself
       */
      get cellEncoding(): CellEncoding {
        return {
          ...this.rowVisibility,
          isDna: this.isDna,
          palette: this.colorPalette,
        }
      },
    }))
    .views(self => ({
      /**
       * #getter
       * false for an assembly known only by its sequence names and lengths
       */
      get hasSequence() {
        return !referenceSeqTrack(
          self,
        ).adapterType.adapterCapabilities.includes(REGIONS_ONLY)
      },
      /**
       * #getter
       * the view is too zoomed out to show individual bases
       */
      get zoomedOut() {
        return self.view.bpPerPx > ZOOMED_OUT_BP_PER_PX
      },
      /**
       * #getter
       * The message shown where the canvas would go: an assembly with no
       * sequence, zoomed past base resolution, or every row toggled off (which
       * would otherwise shrink the track to 0px). Undefined when the sequence
       * paints.
       */
      get placeholderMessage(): string | undefined {
        if (!this.hasSequence) {
          return 'This assembly has chromosome sizes but no sequence'
        }
        if (this.zoomedOut) {
          return 'Zoom in to see sequence'
        }
        return this.numRows === 0
          ? 'No sequence rows shown — enable one from the track menu'
          : undefined
      },
      /**
       * #getter
       * A shown message means no paint is coming. See FetchMixin.fetchInert.
       */
      get fetchInert() {
        return this.placeholderMessage !== undefined
      },
      /**
       * #getter
       */
      get numRows() {
        return rowCount(self.rowVisibility)
      },
      /**
       * #getter
       * fits the visible rows, or 50px while a message shows
       */
      get computedHeight() {
        return this.placeholderMessage === undefined
          ? this.numRows * ROW_HEIGHT_PX
          : COLLAPSED_HEIGHT_PX
      },
      /**
       * #getter
       * a manual resize if set, else `computedHeight`. A breakpoint split
       * view's panel keeps to the configured height only where the rows shown
       * fit it, since the refit a row toggle writes is not its to read
       */
      get height() {
        const { requestedHeight, heldPanelHeight } = self
        return requestedHeight === undefined
          ? this.computedHeight
          : heldPanelHeight === undefined && inJunctionReadingView(self)
            ? Math.max(requestedHeight, this.computedHeight)
            : requestedHeight
      },
      /**
       * #getter
       * the track height split evenly across the shown rows
       */
      get rowHeight() {
        return this.numRows > 0 ? this.height / this.numRows : 0
      },
      /**
       * #getter
       * everything the marks and the letters need to paint a frame
       */
      get renderState(): SequenceRenderState {
        return {
          ...self.cellEncoding,
          showBaseLetters: showsLetters(1, self.view.bpPerPx),
          showCodonLetters: showsLetters(3, self.view.bpPerPx),
          rowHeight: this.rowHeight,
          canvasWidth: self.canvasWidthPx,
          canvasHeight: this.height,
        }
      },
    }))
    .actions(self => {
      // a row toggle drops a manual resize, so the track takes the height its
      // config declares where the rows now shown fit it, else refits them
      function toggleRow(key: keyof RowVisibility) {
        setConf(self, [ROW_PART[key], 'show'], !self[key])
        const { height } = baseDisplayConfig(self) as { height?: number }
        self.setPanelHeight(undefined)
        setConf(
          self,
          'height',
          height && Math.max(height, self.numRows * ROW_HEIGHT_PX),
        )
      }
      return {
        /**
         * #action
         */
        toggleShowForward() {
          toggleRow('showForward')
        },
        /**
         * #action
         */
        toggleShowReverse() {
          toggleRow('showReverse')
        },
        /**
         * #action
         */
        toggleShowTranslation() {
          toggleRow('showTranslation')
        },
      }
    })
    .actions(self => ({
      /**
       * #action
       */
      startRenderingBackend(
        backend: PerRegionRenderingBackend<SequenceCells, SequenceRenderState>,
      ) {
        installUpload(self, backend, {
          cells: () => self.sequenceData,
          inputs: () => ({
            encoding: self.cellEncoding,
            reversed: self.view.displayedRegions.map(r => !!r.reversed),
          }),
          encode: (data, { encoding, reversed }, key) =>
            encodeSequenceCells(data, encoding, !!reversed[key]),
          render: (b, encoded) =>
            self.rendersCanvas &&
            b.renderBlocks(self.renderBlocks, encoded, self.renderState),
        })
      },
      async fetchNeeded(needed: IndexedRegion[]) {
        // not `rendersCanvas`: re-ticking a row moves nothing the fetch
        // autorun tracks, so declining on no-rows would wedge the display
        if (self.zoomedOut || !self.hasSequence) {
          return
        }
        const { assemblyManager } = getSession(self)
        const adapterConfig = self.adapterConfig
        await fetchEachRegion(self, needed, {
          call: async (region, ctx) => {
            const features = await ctx.callRpc('CoreGetFeatures', {
              regions: [region],
              adapterConfig,
            })
            const geneticCodeId =
              assemblyManager
                .get(region.assemblyName)
                ?.getGeneticCodeId(region.refName) ?? 1
            return { features, geneticCodeId }
          },
          onResult: (_idx, { features, geneticCodeId }, region) => {
            for (const f of features) {
              const seq = f.get('seq') as string | undefined
              if (seq) {
                return {
                  seq,
                  start: f.get('start'),
                  geneticCodeId,
                } satisfies SequenceRegionData
              }
            }
            // an empty record, so the plan stops re-issuing the region
            return {
              seq: '',
              start: region.start,
              geneticCodeId,
            } satisfies SequenceRegionData
          },
        })
      },
    }))
    .views(self => {
      const superTrackMenuItems = self.trackMenuItems
      return {
        /**
         * #method
         * Resolve the genomic position, reference base, and codon/amino-acid under
         * a cursor at track-relative pixel `(offsetX, offsetY)`. Drives the hover
         * tooltip; returns undefined when no sequence is painted, off a fetched
         * region, or between rows.
         */
        hoverAt(offsetX: number, offsetY: number): SequenceHover | undefined {
          // rendersCanvas also rules out the zero-row case the division needs
          const bp = self.rendersCanvas ? self.view.pxToBp(offsetX) : undefined
          if (bp && !bp.oob) {
            // not bp.coord0, which on a reversed block names the base to the
            // right of the one drawn under the cursor
            const base = basePaintedAt(bp, bp.offset)
            const data = self.sequenceData.get(bp.index)
            const idx = data ? base - data.start : -1
            if (data && idx >= 0 && idx < data.seq.length) {
              const row = rowLayout(self.rowVisibility, !!bp.reversed)[
                Math.floor(offsetY / self.rowHeight)
              ]
              return {
                refName: bp.refName,
                coord: base + 1,
                detail: row
                  ? hoverDetailForRow(
                      row,
                      data.seq,
                      data.start,
                      base,
                      !!bp.reversed,
                      self.isDna,
                      getGeneticCode(data.geneticCodeId).codonTable,
                    )
                  : undefined,
              }
            }
          }
          return undefined
        },
        async renderSvg(opts?: ExportSvgDisplayOptions) {
          const { renderSvg } = await import('./renderSvg.tsx')
          return renderSvg(self, opts)
        },
        /**
         * #method
         */
        trackMenuItems() {
          if (!self.hasSequence) {
            return superTrackMenuItems()
          }
          return [
            ...superTrackMenuItems(),
            {
              label: LAUNCH_LABEL,
              type: 'subMenu' as const,
              subMenu: [
                {
                  label: 'Get sequence (visible region)...',
                  onClick: () => {
                    const { view } = self
                    // a fractional span comes back from fetchSeq the
                    // wrong length
                    const regions = view.visibleRegions
                    if (!regions.length) {
                      return
                    }
                    getDialogHost(self).queueDialog(handleClose => [
                      GetSequenceDialog,
                      { model: view, regions, handleClose },
                    ])
                  },
                },
              ],
            },
            ...makeShowSubMenu([
              checkboxItem(
                self.isDna ? 'Show forward strand' : 'Show residues',
                self.showForward,
                () => {
                  self.toggleShowForward()
                },
              ),
              ...(self.isDna
                ? [
                    checkboxItem(
                      'Show reverse strand',
                      self.showReverse,
                      () => {
                        self.toggleShowReverse()
                      },
                    ),
                    checkboxItem(
                      'Show translation',
                      self.showTranslation,
                      () => {
                        self.toggleShowTranslation()
                      },
                    ),
                  ]
                : []),
            ]),
          ]
        },
      }
    })
}

export type LinearReferenceSequenceDisplayStateModel = ReturnType<
  typeof modelFactory
>

declare module '@jbrowse/core/PluginManager' {
  interface DisplayTypeRegistry {
    LinearReferenceSequenceDisplay: LinearReferenceSequenceDisplayStateModel
  }
}

export type LinearReferenceSequenceDisplayModel =
  Instance<LinearReferenceSequenceDisplayStateModel>
