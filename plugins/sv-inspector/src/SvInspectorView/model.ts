import { withAdapterId } from '@jbrowse/core/data_adapters/dataAdapterCache'
import { BaseViewModel } from '@jbrowse/core/pluggableElementTypes/models'
import { clamp, getSession, selectedFeatureIdFor } from '@jbrowse/core/util'
import { SV_TYPE_FIELD } from '@jbrowse/core/util/categoricalField'
import {
  pendingLaunch,
  withLaunchInput,
} from '@jbrowse/core/util/withLaunchInput'
import { addDisposer, types } from '@jbrowse/mobx-state-tree'
import { autorun } from 'mobx'

import { featureRefNames } from './featureRefNames.ts'
import { svInspectorLaunchKeys } from './launchKeys.ts'
import { sameCircularRegions } from './sameCircularRegions.ts'
import { CHORD_ALPHA } from './svChordColor.ts'

import type { SvInspectorViewCommands } from './types.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { MenuItem } from '@jbrowse/core/ui'
import type { SimpleFeatureSerialized } from '@jbrowse/core/util'
import type { LaunchInput } from '@jbrowse/core/util/withLaunchInput'
import type { Instance } from '@jbrowse/mobx-state-tree'
import type { ChordVariantDisplayModel } from '@jbrowse/plugin-circular-view'
// getViewType's registry entry for the spreadsheet view, which the esm build
// needs; the circular view's comes with the import above
/* eslint-disable unicorn/require-module-specifiers */
import type {} from '@jbrowse/plugin-spreadsheet-view'
/* eslint-enable unicorn/require-module-specifiers */

function trackConfId(configuration: unknown) {
  return typeof configuration === 'string'
    ? configuration
    : typeof configuration === 'object' &&
        configuration !== null &&
        'trackId' in configuration &&
        typeof configuration.trackId === 'string'
      ? configuration.trackId
      : undefined
}

// what a saved session leaves out of the circle stays reachable from that very
// snapshot, which undo applies, or undo would take the chords off it
const strippedTracks = new WeakMap<object, unknown>()

function variantTrackIdFor(viewId: string) {
  return `sv-inspector-variant-track-${viewId}`
}

function rowFeatures(rows?: { feature?: SimpleFeatureSerialized }[]) {
  return rows?.flatMap(({ feature }) => (feature ? [feature] : [])) ?? []
}

// the ChordVariantDisplay the inspector's circular view draws its rows with
interface InspectorChordDisplay extends Pick<
  ChordVariantDisplayModel,
  | 'setHighlightedFeatureIds'
  | 'setVisibleFeatureIds'
  | 'paintedColorField'
  | 'paintedColorValues'
  | 'displayPhase'
> {}

function isInspectorChordDisplay<D extends object>(
  display: D,
): display is D & InspectorChordDisplay {
  return (
    'setHighlightedFeatureIds' in display &&
    'setVisibleFeatureIds' in display &&
    'paintedColorValues' in display &&
    'displayPhase' in display
  )
}

/**
 * #stateModel SvInspectorView
 * #category view
 * Shows a file of structural variants as a table beside a circular view that
 * draws them as chords. The model holds a
 * [SpreadsheetView](../spreadsheetview) and a
 * [CircularView](../circularview) side by side, without extending either.
 *
 * #example
 * ```js
 * {
 *   type: 'SvInspectorView',
 *   assembly: 'hg38',
 *   uri: 'https://example.com/sv.vcf.gz',
 *   fileType: 'VCF',
 * }
 * ```
 */
function SvInspectorViewF(pluginManager: PluginManager) {
  const SpreadsheetViewType = pluginManager.getViewType('SpreadsheetView')
  const CircularViewType = pluginManager.getViewType('CircularView')

  const SpreadsheetModel = SpreadsheetViewType.stateModel
  const CircularModel = CircularViewType.stateModel

  const minHeight = 400
  const defaultHeight = 500
  const dividerWidth = 4
  const minWidthFraction = 0.2
  const maxWidthFraction = 0.8
  const model = types
    .compose(
      'SvInspectorView',
      BaseViewModel,
      types.model({
        /**
         * #property
         */
        type: types.literal('SvInspectorView'),

        /**
         * #property
         * height of the whole view in pixels
         */
        height: types.stripDefault(types.number, defaultHeight),
        /**
         * #property
         * draw only the chromosomes the visible rows touch
         */
        onlyDisplayRelevantRegionsInCircularView: types.stripDefault(
          types.boolean,
          false,
        ),
        /**
         * #property
         * share of the view's width given to the spreadsheet
         */
        spreadsheetWidthFraction: types.stripDefault(types.number, 0.66),
        /**
         * #property
         */
        spreadsheetView: types.optional(SpreadsheetModel, () =>
          SpreadsheetModel.create({
            type: 'SpreadsheetView',
            resizeHandle: { show: false },
          }),
        ),
        /**
         * #property
         */
        circularView: types.optional(CircularModel, () =>
          CircularModel.create({
            type: 'CircularView',
            resizeHandle: { show: false },
            importForm: { show: false },
          }),
        ),
        /**
         * #property
         * transient launch keys, forwarded to the sheet on attach and cleared;
         * author them directly on the view
         */
        launch: types.frozen<
          LaunchInput<SvInspectorViewCommands> | undefined
        >(),
      }),
    )
    .volatile(() => ({
      /**
       * #volatile
       */
      SpreadsheetViewReactComponent: SpreadsheetViewType.ReactComponent,
      /**
       * #volatile
       */
      CircularViewReactComponent: CircularViewType.ReactComponent,
    }))
    .views(self => ({
      /**
       * #getter
       */
      get pendingLaunch() {
        return pendingLaunch(self.launch)
      },
      /**
       * #getter
       */
      get currentAssembly() {
        const name = self.spreadsheetView.spreadsheet?.assemblyName
        return name ? getSession(self).assemblyManager.get(name) : undefined
      },
      /**
       * #getter
       */
      get assemblyName() {
        return this.currentAssembly?.name
      },
      /**
       * #getter
       * the sheet's file, which titles the view
       */
      get fileName() {
        return self.spreadsheetView.fileName
      },
      /**
       * #getter
       * false while the sheet shows its import form
       */
      get showCircularView() {
        return !!self.spreadsheetView.spreadsheet?.initialized
      },
      /**
       * #getter
       * both halves' loading state; the circle counts only while shown
       */
      get showLoading() {
        return (
          self.spreadsheetView.showLoading ||
          (this.showCircularView && self.circularView.showLoading)
        )
      },
      /**
       * #getter
       * an unshown circle never initializes, so it would read as loading
       * forever
       */
      get ownViews() {
        return [
          self.spreadsheetView,
          ...(this.showCircularView ? [self.circularView] : []),
        ]
      },
      /**
       * #getter
       * the records of the rows the sheet's filters leave
       */
      get features() {
        return rowFeatures(self.spreadsheetView.spreadsheet?.visibleRows)
      },
      /**
       * #getter
       * every record of the sheet, which the chord track holds; filters narrow
       * it through visibleChordIds rather than rebuilding the track
       */
      get allFeatures() {
        return rowFeatures(self.spreadsheetView.spreadsheet?.rows)
      },
      /**
       * #getter
       * undefined while no filter narrows the sheet
       */
      get visibleChordIds() {
        return this.features.length === this.allFeatures.length
          ? undefined
          : this.features.map(f => f.uniqueId)
      },
      /**
       * #getter
       * every canonical refName the visible features' chords end on, both
       * ends included
       */
      get canonicalFeatureRefNameSet() {
        return this.canonicalRefNamesOf(this.features)
      },
      /**
       * #method
       */
      canonicalRefNamesOf(features: SimpleFeatureSerialized[]) {
        const asm = this.currentAssembly
        return new Set(
          asm?.initialized
            ? features
                .flatMap(f => featureRefNames(f))
                .filter(r => r !== undefined)
                .map(r => asm.getCanonicalRefName2(r))
            : [],
        )
      },
      /**
       * #getter
       * the assembly's whole genome (`Assembly.wholeGenomeRegions`), or the
       * regions any feature names when narrowed to those, which may include a
       * contig the whole genome leaves out. With no visible feature to name
       * any, a circle already narrowed to contigs of this sheet keeps them, so
       * a search that matches nothing on the way to one that does leaves it
       * alone
       */
      get circularDisplayedRegions() {
        const assembly = this.currentAssembly
        const regions = assembly?.regions
        if (!regions || !self.onlyDisplayRelevantRegionsInCircularView) {
          return regions ? assembly.wholeGenomeRegions : undefined
        }
        const relevant = this.canonicalFeatureRefNameSet
        const narrowed = regions.filter(r => relevant.has(r.refName))
        if (narrowed.length) {
          return narrowed
        }
        const drawn = self.circularView.displayedRegions
        const inSheet = this.canonicalRefNamesOf(this.allFeatures)
        return drawn.length &&
          drawn.every(
            r => r.assemblyName === assembly.name && inSheet.has(r.refName),
          )
          ? drawn
          : assembly.wholeGenomeRegions
      },
      /**
       * #getter
       */
      get effectiveSpreadsheetWidthFraction() {
        return clamp(
          self.spreadsheetWidthFraction,
          minWidthFraction,
          maxWidthFraction,
        )
      },
      /**
       * #getter
       * the strip the key takes under the circle: two rows, past which it
       * scrolls. Fixed rather than measured, since the circle's height is
       * undoable and a remeasure would write it
       */
      get legendHeight() {
        return 40
      },
      /**
       * #getter
       */
      get subviewWidths() {
        const available = self.width - dividerWidth
        const spreadsheet = Math.round(
          available * this.effectiveSpreadsheetWidthFraction,
        )
        return { spreadsheet, circular: available - spreadsheet }
      },
      /**
       * #getter
       * the records of the selected record's event, which the circle keeps at
       * full strength while it dims the rest
       */
      get highlightedChordIds() {
        const id = selectedFeatureIdFor(getSession(self), this.variantTrackId)
        return id === undefined
          ? undefined
          : self.spreadsheetView.spreadsheet?.svEventFor({ uniqueId: id })
              ?.featureIds
      },
      /**
       * #getter
       */
      get variantTrackId() {
        return variantTrackIdFor(self.id)
      },
      /**
       * #getter
       * the display drawing the sheet's rows as chords, once its track is open
       */
      get chordDisplay() {
        const { variantTrackId } = this
        return self.circularView.tracks
          .find(t => t.configuration.trackId === variantTrackId)
          ?.displays.find(isInspectorChordDisplay)
      },
      /**
       * #getter
       * false while the chords color by something else, when the legend's
       * swatches would name colors the circle does not draw
       */
      get chordsColorBySvType() {
        return this.chordDisplay?.paintedColorField?.field === SV_TYPE_FIELD
      },
      /**
       * #getter
       * the SV classes a chord paints at this zoom, which leaves out a class
       * whose records all end under a pixel apart; undefined until the chords
       * have drawn
       */
      get drawnSvTypes() {
        const display = this.chordDisplay
        return this.chordsColorBySvType && display?.displayPhase === 'ready'
          ? new Set(display.paintedColorValues.keys())
          : undefined
      },
      /**
       * #getter
       * the legend's rows, one per SV class in the sheet. `count` is the
       * class's rows on screen, undefined for a class the type filter leaves
       * out; `swatch` is undefined while the chords do not color by SV type,
       * and `hollow` for a shown class the drawn circle has no chord of
       */
      get svTypeLegend() {
        const sheet = self.spreadsheetView.spreadsheet
        const filter = sheet?.effectiveSvTypeFilter ?? []
        const counts = new Map(
          sheet?.visibleSvTypes.map(t => [t.type, t.count]),
        )
        const drawn = this.drawnSvTypes
        return (sheet?.svTypeOptions ?? []).map(({ type, label }) => {
          const shown = filter.length === 0 || filter.includes(type)
          return {
            type,
            label,
            count: shown ? (counts.get(type) ?? 0) : undefined,
            swatch: this.chordsColorBySvType
              ? shown && drawn && !drawn.has(type)
                ? ('hollow' as const)
                : ('filled' as const)
              : undefined,
          }
        })
      },
      /**
       * #getter
       */
      get featuresCircularTrackConfiguration() {
        const { assemblyName, variantTrackId: trackId } = this
        return assemblyName
          ? {
              type: 'VariantTrack',
              trackId,
              name: 'features from tabular data',
              adapter: withAdapterId({
                type: 'FromConfigAdapter',
                features: this.allFeatures,
              }),
              assemblyNames: [assemblyName],
              displays: [
                {
                  type: 'ChordVariantDisplay',
                  displayId: `${trackId}-chord-display`,
                  onChordClick: 'jexl:defaultOnChordClick(feature, track)',
                  // the sheet's rows are in memory, with no index to measure
                  forceLoad: true,
                  encoding: {
                    color: { field: SV_TYPE_FIELD },
                    opacity: CHORD_ALPHA,
                  },
                },
              ],
            }
          : undefined
      },
    }))
    .actions(self => ({
      /**
       * #action
       */
      setHeight(newHeight: number) {
        self.height = Math.max(newHeight, minHeight)
        return self.height
      },
      /**
       * #action
       */
      setOnlyDisplayRelevantRegionsInCircularView(val: boolean) {
        self.onlyDisplayRelevantRegionsInCircularView = val
      },
      /**
       * #action
       * accumulates onto the fraction, not the rounded spreadsheetView.width,
       * so the divider doesn't creep a pixel per drag frame
       */
      resizeSpreadsheetWidth(distance: number) {
        self.spreadsheetWidthFraction = clamp(
          self.effectiveSpreadsheetWidthFraction +
            distance / (self.width - dividerWidth),
          minWidthFraction,
          maxWidthFraction,
        )
      },
      /**
       * #action
       */
      setLaunch(launch?: LaunchInput<SvInspectorViewCommands>) {
        self.launch = launch
      },
    }))
    .views(self => ({
      /**
       * #method
       * the sheet's own items
       */
      menuItems(): MenuItem[] {
        return self.spreadsheetView.menuItems()
      },
      /**
       * #method
       * the circular pane's own menu: the inspector's setting for it, then
       * the circular view's items, without Show legend while the inspector's
       * own legend names every color the circle paints
       */
      circularViewMenuItems(): MenuItem[] {
        const keyed =
          self.chordsColorBySvType && self.circularView.tracks.length === 1
        return [
          {
            label: 'Show only regions with data',
            type: 'checkbox',
            checked: self.onlyDisplayRelevantRegionsInCircularView,
            onClick: () => {
              self.setOnlyDisplayRelevantRegionsInCircularView(
                !self.onlyDisplayRelevantRegionsInCircularView,
              )
            },
          },
          { type: 'divider' },
          ...self.circularView
            .menuItems()
            .filter(
              item =>
                !(keyed && 'label' in item && item.label === 'Show legend'),
            ),
        ]
      },
    }))
    .actions(self => ({
      /**
       * #action
       */
      resizeHeight(distance: number) {
        const oldHeight = self.height
        return self.setHeight(oldHeight + distance) - oldHeight
      },
      afterAttach() {
        self.spreadsheetView.setRowsTrackId(self.variantTrackId)
        addDisposer(
          self,
          autorun(
            () => {
              const { pendingLaunch } = self
              if (pendingLaunch) {
                const { drilldownTracks, ...sheetLaunch } = pendingLaunch
                if (drilldownTracks) {
                  self.spreadsheetView.setDrilldownTracks(drilldownTracks)
                }
                self.spreadsheetView.setLaunch(sheetLaunch)
                self.setLaunch(undefined)
              }
            },
            { name: 'SvInspectorViewInit' },
          ),
        )
        addDisposer(
          self,
          autorun(
            () => {
              if (self.showCircularView) {
                const { spreadsheet, circular } = self.subviewWidths
                self.spreadsheetView.setWidth(spreadsheet)
                self.circularView.setWidth(circular)
              } else {
                self.spreadsheetView.setWidth(self.width)
              }
            },
            { name: 'SvInspectorView width binding' },
          ),
        )
        addDisposer(
          self,
          autorun(
            () => {
              self.spreadsheetView.setHeight(self.height)
              self.circularView.setHeight(
                self.height -
                  self.circularView.controlsHeight -
                  self.legendHeight,
              )
            },
            { name: 'SvInspectorView height binding' },
          ),
        )
        addDisposer(
          self,
          autorun(
            () => {
              self.circularView.setHostLinearTrackIds(
                self.spreadsheetView.drilldownTrackIds,
              )
            },
            { name: 'SvInspectorView linear tracks binding' },
          ),
        )
        addDisposer(
          self,
          autorun(
            () => {
              const { circularView, circularDisplayedRegions } = self
              // setDisplayedRegions re-fits the circle, losing pan and zoom.
              // Don't also gate on circularView.initialized: a circle holding
              // regions from a removed assembly never initializes
              if (
                circularDisplayedRegions &&
                !sameCircularRegions(
                  circularView.displayedRegions,
                  circularDisplayedRegions,
                )
              ) {
                // MST would deep-freeze the assembly's own array
                circularView.setDisplayedRegions(
                  structuredClone(circularDisplayedRegions),
                )
              }
            },
            { name: 'SvInspectorView displayed regions bind' },
          ),
        )
        addDisposer(
          self,
          autorun(
            () => {
              const { circularView, variantTrackId } = self
              const conf = self.featuresCircularTrackConfiguration
              circularView.hideTrack(variantTrackId)
              if (conf) {
                circularView.addTrackConf(conf)
              }
            },
            { name: 'SvInspectorView track configuration binding' },
          ),
        )

        addDisposer(
          self,
          autorun(
            () => {
              const { chordDisplay, highlightedChordIds, visibleChordIds } =
                self
              chordDisplay?.setHighlightedFeatureIds(highlightedChordIds)
              chordDisplay?.setVisibleFeatureIds(visibleChordIds)
            },
            { name: 'SvInspectorView chord display state binding' },
          ),
        )
      },
    }))
    .preProcessSnapshot((snap: { circularView?: object } | undefined) => {
      const tracks = snap?.circularView && strippedTracks.get(snap.circularView)
      return tracks
        ? { ...snap, circularView: { ...snap.circularView, tracks } }
        : snap
    })
    .postProcessSnapshot(snap => {
      // the chord track holds every row inline and the autorun rebuilds it
      const { circularView, ...rest } = snap
      const { tracks, ...circular } = circularView
      const generatedId = variantTrackIdFor(snap.id)
      const kept = tracks.filter(
        t => trackConfId(t.configuration) !== generatedId,
      )
      const stripped = kept.length ? { ...circular, tracks: kept } : circular
      if (kept.length < tracks.length) {
        strippedTracks.set(stripped, tracks)
      }
      return { ...rest, circularView: stripped }
    })

  return withLaunchInput(model, svInspectorLaunchKeys, {
    registry: pluginManager,
    materialized: () => true,
  })
}

export type SvInspectorViewStateModel = ReturnType<typeof SvInspectorViewF>

declare module '@jbrowse/core/PluginManager' {
  interface ViewTypeRegistry {
    SvInspectorView: SvInspectorViewStateModel
  }
}
export type SvInspectorViewModel = Instance<SvInspectorViewStateModel>

export default SvInspectorViewF
