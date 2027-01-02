import { ConfigurationReference } from '@jbrowse/core/configuration'
import { BaseDisplay } from '@jbrowse/core/pluggableElementTypes/models'
import {
  findParentThatIs,
  getContainingView,
  getSession,
} from '@jbrowse/core/util'
import { runLazyAfterAttach } from '@jbrowse/core/util/lazyAfterAttach'
import { stableIdentityComputed } from '@jbrowse/display-kit/stableIdentityComputed'
import { types } from '@jbrowse/mobx-state-tree'
import { sharedBackendKey } from '@jbrowse/render-core/sharedBackendKey'
import {
  ComparativeFetchMixin,
  LodTierInfoMixin,
  NO_CIGAR_OPS,
  bandGroundColor,
  bucketBpPerPx,
  coarseWalkIsApproximate,
  cappedMeanWidthPx,
  comparativeDisplayPhase,
  comparativeFilter,
  featureAttributes,
  getCoarseBpPerPxThreshold,
  fetchWindowSignature,
  lodTierAt,
  PICKED_OUT_REST,
  leftGreyOf,
  pickIn,
  refNamePositionFor,
  regionSignature,
  rowFetchRegions,
  swappedAssembliesWarning,
  floorZoom,
  isUntangled,
  noShortFloor,
  shortFloorOf,
  unreadFilterWarnings,
  widerEndPx,
  withShortFloor,
} from '@jbrowse/synteny-core'

import { admittedOffscreenMates } from '../LinearSyntenyRPC/collectOffscreenMates.ts'
import { computePresentCigarKinds } from '../LinearSyntenyRPC/presentCigarKinds.ts'
import { bandHeightBucket } from '../LinearSyntenyRPC/tileMerge.ts'
import { isSyntenyLevel } from '../LinearSyntenyViewHelper/parentViewDuck.ts'
import { alignmentAxesOf } from './alignmentAxes.ts'
import { categoryMarkColors } from './categoryMarkColors.ts'
import {
  getCigarOpsAt,
  getHoveredStretch,
  getStretchSides,
  getTooltipLines,
  sharedByOf,
} from './components/util.ts'
import { culledRibbonMateData } from './culledRibbonMates.ts'
import { withDrawnUnder } from './drawOrder.ts'
import { WHOLE_FEATURE } from './hoveredStretch.ts'
import { computeSyntenyColors } from './syntenyColors.ts'
import {
  featuresMatchingKeys,
  sameRecordKey,
  syntenyRecordKey,
} from './syntenyRecordKey.ts'

import type { SyntenyGeometry } from '../LinearSyntenyRPC/buildSyntenyGeometry.ts'
import type { FetchedOffscreenMates } from '../LinearSyntenyRPC/collectOffscreenMates.ts'
import type { ParentViewDuck } from '../LinearSyntenyViewHelper/parentViewDuck.ts'
import type { CategoryMarkPaint } from './categoryMarkColors.ts'
import type { ClickCoord } from './components/util.ts'
import type { LinearSyntenyDisplayConfigSchema } from './configSchemaF.ts'
import type { SyntenyRecordKey } from './syntenyRecordKey.ts'
import type {
  SyntenyCell,
  SyntenyPickWithin,
} from './syntenyRenderingBackendTypes.ts'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'
import type { Instance } from '@jbrowse/mobx-state-tree'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'
import type { DisplayStatusPhase } from '@jbrowse/render-core/displayPhase'
import type {
  AttributeRange,
  CigarOpMask,
  FilterExtras,
  LodTier,
  RefNamePosition,
  SyntenyFeatureLanes,
  ShortFloor,
} from '@jbrowse/synteny-core'

// The lane fields live on the generated `SyntenyFeatureLanes` — the table in
// synteny-core's `syntenyLaneSchema.ts` is where a lane is added, documented
// and marked for renaming. Only the irregular fields are declared here.
export interface SyntenyFeatureData extends SyntenyFeatureLanes {
  // Every numeric channel a continuous color-by mode can paint, keyed by
  // attribute name. Holds the presets (`PRESET_ATTRIBUTES`) plus whatever
  // columns the track declares, so switching between them recolors on the main thread with no
  // refetch. Float32 with NaN for missing, which is why there is no valid bitmap.
  attributes: Record<string, Float32Array>
  // What each channel actually spanned, ignoring the NaNs. The domain a
  // column's ramp scales to, and the numbers its legend is labelled
  // with; the presets have fixed domains and ignore this.
  attributeRanges: Record<string, AttributeRange>
  // True when at least one feature in this RPC response carried an alignment
  // string to walk — a CIGAR, or the coarse tier's fold of one. Used to gate
  // the walks and their menu items so they don't appear when nothing in the
  // response (a CIGAR-less PAF, a coarse tier built before the fold existed)
  // has per-row ops.
  hasCigar: boolean
  // The alignments this level FETCHED and could not draw a ribbon for, because
  // no region the facing row displays reaches their mate. Counted per contig
  // and placed on the query axis. Not a subset of anything above: no entry
  // here has a row in the per-feature lanes.
  offscreenMates: FetchedOffscreenMates
  // The same thing seen from the other row, and empty unless the view asked for
  // the second fetch: alignments anchored on a target-axis contig whose query
  // end no region of the row above reaches. The query-axis fetch
  // never requests these, so this is the one class the view cannot report from
  // one fetch. Placed on the TARGET axis.
  targetOffscreenMates: FetchedOffscreenMates
  // whether the lower row was queried for this payload, which is what lets its
  // strip be drawn: from one fetch the lower row's culled lane holds only what
  // fell inside the upper row's pan buffer
  targetQueried: boolean
  // the tier these ids were fetched at: a lookup by id at another tier misses,
  // or on a v2 PIF, whose tiers share ids, finds the other tier's CIGAR
  lodTier: LodTier
}

/** Whether the ribbon of a payload's feature index is drawn */
export type DrawnRows = (featureIdx: number) => boolean

export interface FeatPos {
  id: string
  // its payload's `lodTier`, which every lookup of `id` has to name
  lodTier: LodTier
  strand: number
  name: string
  refName: string
  start: number
  end: number
  assemblyName: string
  mate: {
    start: number
    end: number
    refName: string
    assemblyName: string
    // the ortholog an MCScan or ortholog-table row pairs `name` with; '' (the
    // packed `UNNAMED`) or absent where the source names none
    name?: string
  }
  // Every numeric channel this feature carried a value for, keyed by channel
  // name — not `identity` alone, which is what the tooltip and the feature
  // panel used to show while the fetch carried mapping quality, dN/dS and any
  // column the track declared. `featureAttributes` drops the NaN sentinel.
  attributes: Record<string, number | string>
}

// The feature an INSTANCE draws, which is what the pick, the hover and the
// click carry: a CIGAR-detailed ribbon is a base block plus a tile per indel.
// Undefined for -1 and for an index past the geometry.
function featureIndexOf(data: SyntenyGeometry | undefined, idx: number) {
  return idx >= 0 ? data?.instanceFeatureIdx[idx] : undefined
}

// Read where the row last settled, so a pan frame costs nothing
function settledFetchRegions(row: LinearGenomeViewModel, drawnOnly = false) {
  const { displayedRegions, minimumBlockWidth, width } = row
  return rowFetchRegions(
    {
      displayedRegions,
      minimumBlockWidth,
      width,
      bpPerPx: row.coarseBpPerPx,
      offsetPx: row.coarseOffsetPx,
    },
    drawnOnly,
  )
}

function featureIdOfUniqueId(
  data: SyntenyFeatureData | undefined,
  uniqueId: string | undefined,
) {
  return uniqueId === undefined || !data
    ? 0
    : data.featureIds.indexOf(uniqueId) + 1
}

// Exported for the synteny follow, which picks a feature by scanning the packed
// arrays itself and so holds a FEATURE index rather than the instance index
// `getFeature` below translates from.
export function getFeatureAtIndex(
  data: SyntenyFeatureData,
  i: number,
): FeatPos {
  return {
    id: data.featureIds[i]!,
    lodTier: data.lodTier,
    strand: data.strands[i]!,
    name: data.nameDict[data.nameIds[i]!]!,
    refName: data.refNameDict[data.refNameIds[i]!]!,
    start: data.starts[i]!,
    end: data.ends[i]!,
    assemblyName: data.assemblyNameDict[data.assemblyNameIds[i]!]!,
    mate: {
      start: data.mateStarts[i]!,
      end: data.mateEnds[i]!,
      refName: data.mateRefNameDict[data.mateRefNameIds[i]!]!,
      assemblyName: data.mateAssemblyNameDict[data.mateAssemblyNameIds[i]!]!,
      name: data.mateNameDict[data.mateNameIds[i]!]!,
    },
    attributes: featureAttributes(data.attributes, i, data.attributeRanges),
  }
}

/**
 * #stateModel LinearSyntenyDisplay
 * #displayFoundation ComparativeFetchMixin
 *
 * Pure-data model. The containing LinearSyntenyView owns the shared GPU
 * backend, the upload autorun (which watches every display's `instanceData`
 * and keys it by `displayKey`), and the render autorun. This display holds
 * only per-track state and the `renderParams` the view reads out.
 *
 * #example
 * A complete `SyntenyTrack` config to paste into `tracks`. The adapter needs
 * the query (first) and target (second) assembly names, matched by the track's
 * `assemblyNames`:
 * ```js
 * {
 *   type: 'SyntenyTrack',
 *   trackId: 'hg38_vs_mm10',
 *   name: 'hg38 vs mm10',
 *   assemblyNames: ['hg38', 'mm10'],
 *   adapter: {
 *     type: 'PAFAdapter',
 *     uri: 'https://example.com/hg38_vs_mm10.paf',
 *     queryAssembly: 'hg38',
 *     targetAssembly: 'mm10',
 *   },
 *   displays: [
 *     {
 *       type: 'LinearSyntenyDisplay',
 *       displayId: 'hg38_vs_mm10-LinearSyntenyDisplay',
 *     },
 *   ],
 * }
 * ```
 */
function stateModelFactory(configSchema: LinearSyntenyDisplayConfigSchema) {
  return types
    .compose(
      'LinearSyntenyDisplay',
      BaseDisplay,
      ComparativeFetchMixin(),
      LodTierInfoMixin(),
      types.model({
        /**
         * #property
         */
        type: types.literal('LinearSyntenyDisplay'),
        /**
         * #property
         */
        configuration: ConfigurationReference(configSchema),
        /**
         * #property
         * The records "Hide this feature" took out, each named by what it
         * states (`SyntenyRecordKey`) rather than by the adapter's feature id.
         * Every rendered piece of a matching record is hidden, so unnamed
         * records sharing both loci and a strand hide together.
         */
        hiddenFeatureKeys: types.stripDefault(
          types.array(types.frozen<SyntenyRecordKey>()),
          [],
        ),
      }),
    )
    .volatile(() => ({
      /**
       * #volatile
       */
      featureData: undefined as SyntenyFeatureData | undefined,
      /**
       * #volatile
       * GPU-instance geometry in the order the RPC produced it. The view
       * observes `instanceData`, this in paint order, on every display and
       * uploads it to the shared backend keyed by `displayKey`. Clearing it
       * (undefined) triggers backend eviction.
       */
      fetchedInstances: undefined as SyntenyGeometry | undefined,
      /**
       * #volatile
       * The `regionSignature` the fetch behind `instanceData` was laid out
       * under. Ribbon corners and mate marks are placed in that layout's cumBp
       * space, so they draw only while the rows still show it
       * (`geometryCurrent`); the feature lanes name loci in bp and stay usable
       * either way.
       */
      geometryRegionSignature: undefined as string | undefined,
      /**
       * #volatile
       * What the pointer is over, with the geometry its index is into
       */
      hovered: undefined as
        | {
            idx: number
            within: SyntenyPickWithin
            geometry: SyntenyGeometry | undefined
          }
        | undefined,
      /**
       * #volatile
       * Clicked twin of `hoveredInstanceIdx`, held as the adapter's own
       * feature id rather than an offset: the click opens the details drawer,
       * which resizes the view and refetches, and an offset cannot survive
       * that.
       */
      clickedFeatureUniqueId: undefined as string | undefined,
      contextMenuAnchor: undefined as ClickCoord | undefined,
    }))
    .views(self => ({
      /**
       * #getter
       * The level (row gap) this display's track sits on. Found by predicate
       * rather than by hop count — see isSyntenyLevel.
       */
      get parentHelper() {
        return findParentThatIs(self, isSyntenyLevel)
      },
      /**
       * #getter
       * Index of the level (row gap) this display draws in.
       */
      get level() {
        return this.parentHelper.level
      },
      /**
       * #getter
       * The LinearSyntenyView this display's level sits in. Duck-typed: this
       * getter is the last edge of the view -> level -> display -> view cycle,
       * and naming the view's model here made `levels` an `IAnyModelType` and
       * every read off a level `any`. `parentViewDuck.ts` has the rest, including why ADR-055's
       * interface form does not substitute on a four-node loop.
       */
      get view() {
        return getContainingView(self) as unknown as ParentViewDuck
      },
      /**
       * #getter
       * The field the view paints by, before the per-level 'reference' remap.
       * This is the user-facing answer — the legend title reads it, so a
       * 'reference' view reports 'reference' rather than the query/target each
       * level resolved it to.
       */
      get colorField(): string | undefined {
        return this.view.colorField
      },
      /**
       * #getter
       * Whether the view picks out chromosomes of a genome this level does not
       * draw. All its ribbons are then the rest, where `referenceSide` would
       * pick out another genome's chromosome of the same name.
       */
      get picksElsewhere(): boolean {
        const { pickedOut, anchorAssemblyName } = this.view
        const pair = this.parentHelper.rowPair
        return (
          this.colorField === 'reference' &&
          pickedOut.length > 0 &&
          pair !== undefined &&
          pair.v0.assemblyNames[0] !== anchorAssemblyName &&
          pair.v1.assemblyNames[0] !== anchorAssemblyName
        )
      },
      /**
       * #getter
       * `colorField` resolved for this specific level, for the renderer.
       * 'reference' colors every level by the shared anchor assembly's
       * chromosome names; each level maps it to 'query' or 'target' depending
       * on which of its two assemblies is the anchor, so the coloring stays
       * consistent across levels. Every other field passes through.
       *
       * A level touching NEITHER anchor side (the C-D level of an A-B-C-D
       * stack anchored on B) falls through to 'query': it cannot color by an
       * assembly it does not draw, so the cross-level color continuity stops at
       * that level while the legend still reads "reference".
       */
      get paintedField(): string | undefined {
        const field = this.colorField
        return field !== 'reference'
          ? field
          : this.picksElsewhere
            ? undefined
            : this.referenceSide
      },
      /**
       * #getter
       * Which of this level's two sequence lanes `reference` names: `target`
       * where only the target row is the view's anchor assembly, else `query`.
       * The color and the filter both read it.
       */
      get referenceSide(): 'query' | 'target' {
        const anchor = this.view.anchorAssemblyName
        const pair = this.parentHelper.rowPair
        const queryAsm = pair?.v0.assemblyNames[0]
        const targetAsm = pair?.v1.assemblyNames[0]
        return targetAsm === anchor && queryAsm !== anchor ? 'target' : 'query'
      },
      /**
       * #getter
       * Where a refName sits in whichever of this level's two assemblies
       * `paintedField` resolved to — `Assembly.getRefNamePosition`,
       * alias-aware — which the chromosome-painting modes hand the palette out
       * by. Undefined for every other mode, and while the assembly is still
       * loading — the color function falls back to its hash there.
       *
       * It has to come from the assembly rather than from the features, because
       * a color must not change with which chromosomes happen to be in view.
       */
      get paintedRefNamePosition(): RefNamePosition | undefined {
        const pair = this.parentHelper.rowPair
        return refNamePositionFor(
          this.paintedField,
          [pair?.v0.assemblyNames[0], pair?.v1.assemblyNames[0]],
          getSession(self).assemblyManager,
        )
      },
    }))
    .views(self => ({
      /**
       * #method
       * Which picked sequence each alignment of `lanes` lies on, or undefined
       * where this level picks none out. `picked` is all of them unless said
       */
      pickIn(
        lanes: Parameters<typeof pickIn>[2],
        picked: readonly string[] = self.view.pickedOut,
      ) {
        return self.picksElsewhere
          ? undefined
          : pickIn(
              self.paintedField,
              picked,
              lanes,
              self.paintedRefNamePosition,
            )
      },
    }))
    .views(self => ({
      /**
       * #getter
       * Which of the fetched alignments the view's pick leaves grey
       */
      get leftGrey() {
        return leftGreyOf(self.featureData && self.pickIn(self.featureData))
      },
      /**
       * #getter
       * The geometry as it draws: what was fetched, the ribbons a pick leaves
       * grey moved beneath the picked. Every reader of an instance index reads
       * this one.
       */
      get instanceData(): SyntenyGeometry | undefined {
        const { fetchedInstances } = self
        const grey = this.leftGrey
        return fetchedInstances && grey
          ? withDrawnUnder(fetchedInstances, grey)
          : fetchedInstances
      },
    }))
    .views(self => {
      // an index names an instance of the geometry it was picked in, and a pick
      // reorders them under a pointer that has not moved
      const hover = () =>
        self.hovered?.geometry === self.instanceData ? self.hovered : undefined
      return {
        /**
         * #getter
         * Index into `instanceData` of the GPU instance the pointer is over, or
         * -1. The INSTANCE, not the feature, even though the tooltip and the
         * highlight are both about the feature: a CIGAR-detailed ribbon is a base
         * block plus a tile per indel, and the operator under the cursor is
         * readable from nothing else (`getCigarOpAtInstance`). `getFeature`
         * translates to the feature. Same choice `DotplotDisplay` makes, where
         * the stored index is `hoveredSegmentIdx`.
         */
        get hoveredInstanceIdx() {
          return hover()?.idx ?? -1
        },
        /**
         * #getter
         * What of the hovered instance the pointer is over. See
         * `SyntenyPickWithin`.
         */
        get hoveredWithin(): SyntenyPickWithin {
          return hover()?.within ?? 'instance'
        },
      }
    })
    .actions(self => ({
      /**
       * #action
       * Set both feature and instance data in one MST action so downstream
       * autoruns (upload, render) fire once per RPC completion, not twice.
       *
       * The hover index and the context menu both describe the fetch being
       * replaced and are dropped. The clicked feature is not: it is a name, and
       * `clickedFeatureId` re-resolves it against whatever landed.
       */
      setRpcData(
        featureData: SyntenyFeatureData | undefined,
        instanceData: SyntenyGeometry | undefined,
        regionSignature: string,
      ) {
        self.featureData = featureData
        self.fetchedInstances = instanceData
        self.geometryRegionSignature = regionSignature
        self.hovered = undefined
        self.contextMenuAnchor = undefined
      },
      /**
       * #action
       */
      hideFeature(feature: FeatPos) {
        const key = syntenyRecordKey(feature)
        if (!self.hiddenFeatureKeys.some(k => sameRecordKey(k, key))) {
          self.hiddenFeatureKeys.push(key)
        }
        if (self.clickedFeatureUniqueId === feature.id) {
          self.clickedFeatureUniqueId = undefined
        }
      },
      /**
       * #action
       */
      showAllHidden() {
        self.hiddenFeatureKeys.clear()
      },
      /**
       * #action
       * Point the hover at one GPU instance, or -1 for none. The level's
       * `setHoveredFeature` calls this, from a pick hit.
       */
      setHoveredInstanceIdx(
        idx: number,
        within: SyntenyPickWithin = 'instance',
      ) {
        self.hovered =
          idx < 0 ? undefined : { idx, within, geometry: self.instanceData }
      },
      /**
       * #action
       * Point the click at one GPU instance, or -1 for none. Stores the
       * feature behind it, not the index.
       */
      setClickedInstance(idx: number) {
        const featureIdx = featureIndexOf(self.instanceData, idx)
        self.clickedFeatureUniqueId =
          featureIdx === undefined
            ? undefined
            : self.featureData?.featureIds[featureIdx]
      },
      openContextMenu(anchor: ClickCoord) {
        self.contextMenuAnchor = anchor
      },
      closeContextMenu() {
        self.contextMenuAnchor = undefined
      },
    }))
    .views(self => {
      // Compared by value: the pointer crosses a tile every pixel along a
      // ribbon, and a stretch that did not change must not redraw the band.
      const hoveredStretch = stableIdentityComputed(() => {
        const { instanceData, hoveredInstanceIdx, hoveredWithin } = self
        return instanceData && hoveredInstanceIdx >= 0
          ? getHoveredStretch(instanceData, hoveredInstanceIdx, hoveredWithin)
          : WHOLE_FEATURE
      })
      return {
        /**
         * #getter
         * The part of the hovered feature the pointer is on, which the shading
         * darkens while the rest of the feature only brightens.
         */
        get hoveredStretch() {
          return hoveredStretch.get()
        },
      }
    })
    .views(self => ({
      /**
       * #getter
       * Stable backend key under the view-shared backend.
       */
      get displayKey() {
        return sharedBackendKey(self.id)
      },
      /**
       * #getter
       */
      get height() {
        return self.parentHelper.height
      },
      /**
       * #getter
       */
      get numFeats() {
        return self.featureData?.featureIds.length ?? 0
      },
      /**
       * #getter
       * Every alignment this display drew geometry for, placed on both axes,
       * so either strip can mark the ones the band is currently culling. One
       * per row, since culling is symmetric. Lazy by construction: with the
       * marks off nothing observes it. Both perspectives are one walk; whether
       * the lower row's is drawn is `laneData`'s question. With any ribbon
       * hidden it reads the colors too, so a hidden ribbon leaves no mark.
       */
      get culledRibbonMates() {
        const { featureData, instanceData } = self
        if (!featureData || !instanceData || !this.geometryCurrent) {
          return undefined
        }
        const { onQueryAxis, onTargetAxis } = culledRibbonMateData(
          instanceData,
          featureData,
          this.drawnPredicates.length > 0 ||
            self.view.opacityField !== undefined ||
            self.hiddenFeatureKeys.length > 0
            ? this.computedColors
            : undefined,
          featureData.offscreenMates.ribbonFeatureIdx,
        )
        const colors = categoryMarkColors(
          featureData,
          instanceData.placementFeatureIdx ??
            Uint32Array.from(featureData.starts.keys()),
          this.markPaint,
        )
        return {
          onQueryAxis: { ...onQueryAxis, colors },
          onTargetAxis: { ...onTargetAxis, colors },
        }
      },
      /**
       * #getter
       * what an off-screen mark reads its ribbon's color by
       */
      get markPaint(): CategoryMarkPaint {
        const { view } = self
        return {
          field: self.paintedField,
          attributeRanges: view.attributeRanges,
          paint: view.colorPaint,
          opacity: view.opacityFade,
          level: view.opacityLevel,
        }
      },
      /**
       * #getter
       * Mean on-screen width (px, axis 0) of this display's alignment blocks with
       * every already-wide block counted as `FADE_WIDE_BLOCK_PX`, or 0 until a
       * fetch lands and both views connect. The fade only affects sub-pixel
       * ribbons (perpW < 1), so a capped mean well under 1 means thin ribbons
       * dominate the view — exactly what width-proportional fade declutters —
       * and `LinearSyntenyView.fadeThinAlignments` decides 'auto' from the
       * narrowest of these.
       *
       * O(numFeats) per zoom rather than per fetch, because the cap is a px
       * width: 4.2 ms over a million-block whole-genome PAF, where the answer is
       * nowhere near the threshold anyway, and 0.4 ms at a hundred thousand.
       */
      get cappedMeanAlignmentPx() {
        const { featureData } = self
        const connected = this.connectedViews
        return featureData && connected && connected.v0.width > 0
          ? cappedMeanWidthPx(
              featureData.starts,
              featureData.ends,
              connected.v0.bpPerPx,
            )
          : 0
      },
      /**
       * #getter
       * The upper row's zoom as the automatic floor reads it
       */
      get queryFloorZoom() {
        const connected = this.connectedViews
        return connected && connected.v0.width > 0
          ? floorZoom(connected.v0.bpPerPx)
          : undefined
      },
      /**
       * #getter
       * The lower row's zoom as the automatic floor reads it
       */
      get targetFloorZoom() {
        const connected = this.connectedViews
        return connected && connected.v1.width > 0
          ? floorZoom(connected.v1.bpPerPx)
          : undefined
      },
      /**
       * #getter
       * Each alignment's span on both rows at the zoom the floor reads
       */
      get alignmentAxes() {
        const { featureData } = self
        const { queryFloorZoom, targetFloorZoom } = this
        return featureData &&
          queryFloorZoom !== undefined &&
          targetFloorZoom !== undefined
          ? alignmentAxesOf(featureData, [queryFloorZoom, targetFloorZoom])
          : undefined
      },
      /**
       * #getter
       * The alignments hidden as too short to see at this zoom, of those the
       * view's `filter` and "Hide this feature" leave. A picked
       * sequence it would take half or more of draws whole
       */
      get shortFloor(): ShortFloor {
        const { featureData } = self
        const axes = self.view.declutter ? this.alignmentAxes : undefined
        return axes
          ? shortFloorOf(
              axes,
              this.drawnRows,
              featureData && self.pickIn(featureData),
            )
          : noShortFloor(
              this.connectedViews ? this.numFeats : 0,
              this.drawnRows,
            )
      },
      /**
       * #getter
       * Whether hiding them left few enough ribbons that none need fading
       */
      get untangled() {
        return isUntangled(this.shortFloor, this.connectedViews?.v0.width ?? 0)
      },
      /**
       * #getter
       * What `drawnPredicates` reads beyond the color inputs. It reads no zoom
       * while there is no floor, so a zoom then recolors nothing
       */
      get drawnExtras(): FilterExtras {
        const { featureData } = self
        const { px, whole } = this.shortFloor
        const axes = px > 0 ? this.alignmentAxes : undefined
        return axes
          ? {
              ...this.filterExtras,
              widerEndPxOf: i => widerEndPx(axes, i),
              floored: leftGreyOf(
                featureData && self.pickIn(featureData, whole),
              ),
            }
          : this.filterExtras
      },
      /**
       * #getter
       * What a ribbon must pass to be drawn: the view's `filter` and the
       * automatic floor
       */
      get drawnPredicates(): FieldPredicate[] {
        return withShortFloor(self.view.predicates, this.shortFloor.px)
      },
      /**
       * #getter
       * Which CIGAR indel ops are actually painted in the current geometry.
       * The worker only emits an indel instance for an op wide enough to draw
       * (sub-pixel indels are dropped), so a set bit means a visible-width op
       * of that kind is on screen. The legend keys its indel chips off this
       * rather than the coarse "file has any CIGAR" flag, so whole-genome zoom
       * (every indel sub-pixel) shows no dead insertion/deletion swatch.
       */
      get presentCigarKinds(): CigarOpMask {
        const { instanceData } = self
        return instanceData
          ? computePresentCigarKinds(
              instanceData.kinds,
              instanceData.instanceCount,
            )
          : NO_CIGAR_OPS
      },
      /**
       * #getter
       * Warnings surfaced in the view header. Flags a likely reversed assembly
       * row order, detected once at view load (only when the two assemblies have
       * distinct chromosome names).
       */
      get warnings() {
        return [
          ...(self.assembliesSwapped
            ? [
                swappedAssembliesWarning(
                  'The chromosome names in the file match the opposite row. Try re-opening the synteny import form with the assemblies in the opposite order.',
                ),
              ]
            : []),
          ...unreadFilterWarnings(
            self.view.predicates,
            self.featureData,
            this.filterExtras,
          ),
        ]
      },
      /**
       * #getter
       * `ComparativeFetchMixin`'s hook: a fetch has completed (data is present,
       * even if it mapped zero features). Not `numFeats > 0` — an
       * empty-but-finished fetch has landed, otherwise an empty result spins
       * the loading overlay forever.
       */
      get fetchLanded() {
        return self.featureData !== undefined
      },
      /**
       * #getter
       * Overrides `FetchMixin`'s default-false hook with the two states where
       * this display's fetch autorun deliberately never runs: minimized, or a
       * level whose two rows aren't both showing regions. A display in one of
       * them draws nothing (`renderParams` is undefined for exactly the same
       * pair) and has no data coming, so anything waiting on data has to treat
       * it as terminal rather than wait forever. One getter because four
       * places answer it — the autorun's own gate, the loading overlay, the
       * SVG export, and (through the mixin) `displaysSettled`.
       */
      get fetchInert() {
        return self.isMinimized || !this.connectedViews
      },
      /**
       * #getter
       * Contents, order and orientation of both connected views' displayed
       * regions — the inputs the worker's cumBp index is built from, so a change
       * in any of them makes held features stale. Its own getter, not inlined
       * into `currentFetchKey`: this is O(total regions) (a whole-genome view of
       * a scaffold-heavy assembly runs to thousands), while `currentFetchKey`'s
       * other deps flip on every pan past the buffer and every zoom bucket. Split
       * out, MobX memoizes it against `displayedRegions` alone instead of
       * rebuilding the whole string per zoom step.
       */
      get regionSignature() {
        const connected = this.connectedViews
        return connected
          ? [connected.v0, connected.v1]
              .map(v => regionSignature(v.displayedRegions))
              .join('_')
          : ''
      },
      /**
       * #getter
       * The held geometry was laid out under the regions the rows show now. A
       * flip, a mate-mark drop or the follow's locstring fallback rewrites the
       * regions ahead of the refetch, and one blank frame is honest where a
       * ribbon at a locus that no longer exists is not.
       */
      get geometryCurrent() {
        return self.geometryRegionSignature === this.regionSignature
      },
      /**
       * #getter
       * the payload's off-screen mate marks while `geometryCurrent`, which is
       * what the strip places them against, less what the view's `filter`
       * refuses and what the reader hid
       */
      get mateMarks() {
        const data = this.geometryCurrent ? self.featureData : undefined
        const predicates = this.drawnPredicates
        const { px, whole } = this.shortFloor
        const extras = {
          trackId: this.trackId,
          referenceSide: self.referenceSide,
          zooms: this.alignmentAxes?.map(a => a.bpPerPx),
          floorPx: px,
          wholeIn: (lanes: FetchedOffscreenMates) => self.pickIn(lanes, whole),
        }
        const colored = (mates: FetchedOffscreenMates) => ({
          ...mates,
          colors: categoryMarkColors(
            mates,
            Uint32Array.from(mates.starts.keys()),
            this.markPaint,
          ),
        })
        return data
          ? {
              offscreenMates: colored(
                admittedOffscreenMates(
                  data.offscreenMates,
                  predicates,
                  { ...extras, axis: 'query' },
                  this.hiddenFeatureIdx,
                ),
              ),
              targetOffscreenMates: colored(
                admittedOffscreenMates(data.targetOffscreenMates, predicates, {
                  ...extras,
                  axis: 'target',
                }),
              ),
              targetQueried: data.targetQueried,
            }
          : undefined
      },
      /**
       * #getter
       * Whether the fetch asks for the lower row's window as well as the upper
       * one's: for the off-screen marks, and for the follow, which reads the
       * lower row's alignments while that row leads. Not only while it leads,
       * so changing the anchor refetches nothing
       */
      get lowerRowQueried() {
        const { offscreenDrawn, followSynteny } = self.view
        return offscreenDrawn || followSynteny
      },
      /**
       * #getter
       * `KeyedFetchMixin`'s hook, this display's half of `currentFetchKey`:
       * the fetch-input signature (region set/order, snapped fetch window,
       * zoom bucket, CIGAR draw options, LOD tier) for the view's current
       * state — the same tracked deps the fetch autorun refetches on. The
       * mixin appends the settings and adapter axes. Reactive: flips the
       * instant any of them changes. Before both connected views are ready it
       * reduces to a degenerate signature (empty region sig, no
       * fetch-window/zoom keys) that no connected fetch can produce — a real
       * fetch requires non-empty displayedRegions — so `dataCurrent` reads
       * false until a real fetch lands. Non-nullable so it mirrors dotplot's.
       */
      get viewSignature(): string {
        const view = self.view
        return [
          this.fetchRegionsKey,
          this.bpPerPxBucketKey,
          this.regionSignature,
          // Drawing settings the worker reads: cigarMode gates the CIGAR
          // parse, and the band shape decides which match tiles merge.
          // `axis.grid` stays out, since `computedColors` paints the ticks.
          view.cigarMode,
          this.lowerRowQueried,
          this.fetchBand.heightPx,
          // the resolved tier, not view.resolution: in 'auto' the mode is constant
          // while the tier flips, and the tier is what the fetch differs by
          this.lodTier,
        ].join('|')
      },
      /**
       * #getter
       * The display's own mutually-exclusive state, the way every LGV display
       * publishes one — so `AppReadyMarker` counts this display's fetch, and the
       * app stops reporting itself ready over a ribbon that is still
       * working. Ranked by `comparativeDisplayPhase`, off the shared canvas's
       * `surfaceReadiness` and this display's own fetch state.
       *
       * `DisplayStatusPhase`, not `DisplayPhase`: the level owns the
       * rendering backend, so this display can never be the one to report a
       * backend failure.
       */
      get displayPhase(): DisplayStatusPhase {
        return comparativeDisplayPhase(self, self.parentHelper.surfaceReadiness)
      },
      /**
       * #method
       * The parent feature under an INSTANCE index, which the pick engine and
       * the hover and click state hold; `getFeatureAtIndex` takes a feature
       * index
       */
      getFeature(index: number) {
        const { featureData } = self
        const featureIdx = featureIndexOf(self.instanceData, index)
        return featureData &&
          featureIdx !== undefined &&
          featureIdx < featureData.featureIds.length
          ? getFeatureAtIndex(featureData, featureIdx)
          : undefined
      },
      /**
       * #getter
       */
      get hiddenFeatureIdx(): ReadonlySet<number> {
        return featuresMatchingKeys(self.featureData, self.hiddenFeatureKeys)
      },
      /**
       * #getter
       * The alignments whose ribbons the view's `filter` and "Hide this
       * feature" leave drawn, which are the ones the follow places a row by.
       * Not the automatic floor: it reads the zoom the follow moves, so a row
       * placed by it could chase itself.
       * Undefined while neither takes any out
       */
      get drawnRows(): DrawnRows | undefined {
        const { featureData } = self
        const hidden = this.hiddenFeatureIdx
        const passes =
          featureData &&
          comparativeFilter(
            self.view.predicates,
            featureData,
            this.filterExtras,
          )
        return passes || hidden.size > 0
          ? i => !hidden.has(i) && (!passes || passes(i))
          : undefined
      },
      /**
       * #getter
       * Main-thread-computed per-instance colors. Recomputes whenever
       * the view's `encoding.color`, featureData, or instanceData descriptors change — this is
       * the gpuProps half of the rpcProps/gpuProps split. Color changes
       * flow through here without touching the RPC.
       *
       * `axis.grid` goes through the same color lane: the worker always emits
       * the ticks, and a zero alpha here turns them off without a refetch.
       */
      get computedColors() {
        const { instanceData, featureData } = self
        if (!instanceData || !featureData) {
          return undefined
        }
        return computeSyntenyColors({
          instanceData,
          featureData,
          field: self.paintedField,
          trackColor: this.trackColor,
          valueColor: self.picksElsewhere
            ? self.view.colorPaint.unknown || PICKED_OUT_REST
            : self.view.colorValue,
          opacity: self.view.opacityFade,
          axisGrid: self.view.axisGrid,
          groundColor: this.groundColor,
          namePosition: self.paintedRefNamePosition,
          attributeRanges: self.view.attributeRanges,
          filter: this.drawnPredicates,
          filterExtras: this.drawnExtras,
          hiddenFeatures: this.hiddenFeatureIdx,
          paint: self.view.colorPaint,
        })
      },
      /**
       * #getter
       * The band this display paints into — see `bandGroundColor`. Read here as
       * well as on the level because the location ticks are packed into the
       * color lane, which is this display's, and the SVG export draws through
       * `renderSvg` without a level to ask.
       */
      get groundColor() {
        return bandGroundColor()
      },
      /**
       * #getter
       */
      get trackId(): string {
        return self.parentTrack.configuration.trackId
      },
      /**
       * #getter
       * This track's slot in the view's palette, used by the `track` field.
       * Assigned by the view, not locally: pinning a color on one track shifts
       * which automatic slots its siblings can take.
       */
      get trackColor(): string {
        return self.view.trackColorFor(this.trackId)
      },
      /**
       * #getter
       * The fields a `filter` reads beyond the color inputs: each
       * alignment's length on its own axis, and this track.
       */
      get filterExtras(): FilterExtras {
        const { featureData } = self
        return {
          trackId: this.trackId,
          referenceSide: self.referenceSide,
          lengthOf: featureData
            ? i => Math.abs(featureData.ends[i]! - featureData.starts[i]!)
            : undefined,
        }
      },
      /**
       * #getter
       * Instance data with main-thread-computed colors substituted in. The
       * view's upload autorun reads this, so any color change re-fires
       * upload without an RPC round-trip.
       */
      get renderInstanceData() {
        const { instanceData } = self
        const colors = this.computedColors
        if (!instanceData || !colors || !this.geometryCurrent) {
          return undefined
        }
        return { ...instanceData, colors }
      },
      /**
       * #method
       * Both sides of the stretch of matches under an INSTANCE index, or
       * undefined where the feature is drawn as one block or the pointer was on
       * an indel. The hover names it and a click centers on it.
       */
      getStretch(index: number, within: SyntenyPickWithin = 'instance') {
        const { instanceData } = self
        const feat = this.getFeature(index)
        const rows = this.geometryCurrent
          ? self.parentHelper.connectedRows
          : undefined
        return instanceData && feat && rows && within === 'instance'
          ? getStretchSides(instanceData, index, feat, rows)
          : undefined
      },
      /**
       * #getter
       * The hovered ribbon's tooltip, as lines, or undefined when nothing is
       * hovered. A gene with more than one partner has them named, as far as
       * the loaded links reach. Lines rather than an HTML string — see `getTooltipLines`, and
       * `DotplotDisplay.tooltipLines` for the twin.
       */
      get tooltipLines(): string[] | undefined {
        const { hoveredInstanceIdx, hoveredWithin, instanceData, featureData } =
          self
        if (hoveredInstanceIdx < 0) {
          return undefined
        }
        const feat = this.getFeature(hoveredInstanceIdx)
        if (!feat) {
          return undefined
        }
        const depth = feat.attributes.syntenicDepth
        return getTooltipLines({
          feat,
          cigarOps: instanceData
            ? getCigarOpsAt(instanceData, hoveredInstanceIdx, hoveredWithin)
            : undefined,
          sharedBy:
            featureData && typeof depth === 'number' && depth > 1
              ? sharedByOf(featureData, feat)
              : undefined,
          segment: this.getStretch(hoveredInstanceIdx, hoveredWithin),
        })
      },
      /**
       * #getter
       * The band shape a fetch merges sheared match tiles against: the height
       * rounded up to a power of two, so a resize refetches once per doubling
       * and the worker judges a gap at the tallest band the key admits.
       */
      get fetchBand() {
        return { heightPx: bandHeightBucket(this.height) }
      },
      /**
       * #getter
       * the level's `connectedRows`
       */
      get connectedViews() {
        return self.parentHelper.connectedRows
      },
      /**
       * #getter
       * Stable key over the log2 zoom bucket of both connected views. The
       * fetch autorun tracks this (a computed compares its string output)
       * instead of raw bpPerPx, so it only refetches when zoom crosses a
       * doubling rather than on every settled zoom within a bucket.
       */
      get bpPerPxBucketKey() {
        const connected = this.connectedViews
        return connected
          ? `${bucketBpPerPx(connected.v0.bpPerPx)}_${bucketBpPerPx(connected.v1.bpPerPx)}`
          : undefined
      },
      /**
       * #getter
       * The detail tier this level's fetch asks the adapter for, resolved here on
       * the main thread so it can enter `currentFetchKey`.
       *
       * It cannot be resolved adapter-side from `bpPerPx`: the refetch key contains
       * only `bpPerPxBucketKey`, a log2 bucket, and the default 10000 threshold
       * sits *inside* bucket 13 (8192..16384). Zooming across the threshold within
       * one bucket changes nothing the key can see, so the view would keep
       * drawing the coarse tier's gap-free ribbons while reporting itself current.
       *
       * The zoom fed in is `min` of both axes, because CIGAR detail is worth
       * drawing when the band is wide on EITHER axis — buildSyntenyGeometry's
       * MIN_CIGAR_PX_WIDTH gate uses `max(widthPx0, widthPx1)` — so dropping to
       * coarse is only safe once BOTH axes are past the threshold. Taking the
       * query axis alone would lose indel detail on a band whose query is zoomed
       * out but whose target is zoomed in.
       *
       * The tier the adapter will serve, once `lodTierInfo` has landed: a file
       * with no coarse tier is 'fine' at any zoom, and the threshold is clamped
       * up to the file's `--coarse` bound.
       */
      get lodTier(): LodTier {
        const connected = this.connectedViews
        // Nothing fetches before both views are ready; 'fine' is the neutral
        // answer there, and also what a non-tiered adapter resolves to.
        return connected
          ? lodTierAt(
              self,
              Math.min(connected.v0.bpPerPx, connected.v1.bpPerPx),
              self.view.resolution,
            )
          : 'fine'
      },
      /**
       * #getter
       * True while the served tier is the coarse one and the zoom is finer
       * than the fold's `--coarse` bound, which only a pinned "Alignment blocks
       * only" reaches. A walk through a coarse CIGAR is within that bound of
       * the alignment's real path, and the bound is sub-pixel at or past it
       * and visible below it, so the follow reports a placement walked there
       * as approximate.
       */
      get coarseWalkIsApproximate() {
        const connected = this.connectedViews
        return (
          connected !== undefined &&
          coarseWalkIsApproximate({
            bpPerPx: Math.min(connected.v0.bpPerPx, connected.v1.bpPerPx),
            lodTier: this.lodTier,
            coarseBpPerPxThreshold: getCoarseBpPerPxThreshold(self.parentTrack),
            tierInfo: self.lodTierInfo,
          })
        )
      },
      /**
       * #getter
       * The query axis's (v0) fetch window, and the regions the fetch actually
       * sends: the settled row widened by the pan buffer and snapped outward
       * to a grid of buffers (`rowFetchRegions`), so a pan within the buffer
       * neither refetches nor exposes an unfetched strip.
       * The worker emits geometry for exactly this window, so the two cannot
       * disagree. The target axis is not scoped — the fetch is one-dimensional
       * (query regions in, every mate out) — so its window is
       * `targetWindowRegions`.
       */
      get fetchRegions() {
        const connected = this.connectedViews
        return connected ? settledFetchRegions(connected.v0) : []
      },
      /**
       * #getter
       * The target axis's (v1) snapped window: what the LOWER row can pan
       * across before the fetch key rolls over, in the key and sent to the
       * worker either way, because `buildSyntenyGeometry` emits detail for it
       * exactly as it does for the query window. What the bidirectional setting
       * decides is only whether the worker also QUERIES it, recovering the
       * alignments anchored there whose query end is on a contig the row above
       * is not displaying.
       *
       * THE EMIT, not the projection: corners are stored base-relative and the
       * `panPx` uniforms compensate a pan at draw time, which is the whole
       * reason panning does not inherently need a refetch. And "the lower row"
       * rather than `v1`, which the worker spells the other way round —
       * `executeSyntenyFeaturesAndPositions` binds `v1 = queryView`.
       */
      get targetWindowRegions() {
        const connected = this.connectedViews
        return connected ? settledFetchRegions(connected.v1) : []
      },
      /**
       * #getter
       * What the worker queries the lower row for, when `lowerRowQueried`: the
       * contigs of `targetWindowRegions` wide enough for the row to draw. The
       * upper row's query already answers for a ribbon to a thinner one, which
       * goes without its off-screen marks and saves a lookup per contig
       */
      get lowerRowFetchRegions() {
        const connected = this.connectedViews
        return connected ? settledFetchRegions(connected.v1, true) : []
      },
      /**
       * #getter
       * Stable key over the *snapped* fetch window of both connected views. The
       * fetch autorun tracks this (through `currentFetchKey`) so a scroll/zoom
       * that moves either snapped window refetches, while a sub-buffer pan
       * (identical snapped windows) does not — a MobX computed only notifies
       * when its string output changes. Built from the same `fetchRegions` the
       * worker is handed, so the key can't describe a window the fetch didn't
       * use.
       */
      get fetchRegionsKey() {
        const connected = this.connectedViews
        return connected
          ? [this.fetchRegions, this.targetWindowRegions]
              .map(fetchWindowSignature)
              .join('_')
          : undefined
      },
      /**
       * #getter
       * The hovered instance as a 1-based featureId (0 = "no hit"), the id the
       * shaders and the painter compare against. Matches the
       * `instanceFeatureIdx[i] + 1` mapping in interleaveInstances and the pick
       * engine.
       */
      get hoveredFeatureId() {
        return (
          (featureIndexOf(self.instanceData, self.hoveredInstanceIdx) ?? -1) + 1
        )
      },
      /**
       * #getter
       * The clicked twin, re-resolved from the stored name; a payload that
       * dropped the feature answers 0. Its own computed rather than a field of
       * `renderParams`, which moves on every pan frame — the outline cell is
       * keyed on this, so that would re-upload it per pointermove.
       */
      get clickedFeatureId() {
        return featureIdOfUniqueId(
          self.featureData,
          self.clickedFeatureUniqueId,
        )
      },
      /**
       * #getter
       * Per-track render params consumed by the view's aggregator. yTop is 0
       * here: the level's canvas is the band, and only the multiway display
       * stacks tracks within one.
       */
      get renderParams() {
        // same spelling as the fetch autorun's gate, so "draws nothing" and
        // "never fetches" cannot come apart
        const connected = this.fetchInert ? undefined : this.connectedViews
        if (!connected) {
          return undefined
        }
        const view = self.view
        const { v0, v1 } = connected
        return {
          yTop: 0,
          height: this.height,
          alpha: view.opacityLevel,
          fadeThinAlignments: view.fadeThinAlignments,
          hoveredFeatureId: this.hoveredFeatureId,
          hoveredStretch: self.hoveredStretch,
          clickedFeatureId: this.clickedFeatureId,
          offsetPx0: v0.offsetPx,
          offsetPx1: v1.offsetPx,
          bpPerPx0: v0.bpPerPx,
          bpPerPx1: v1.bpPerPx,
          drawCurves: view.interpolate === 'bump',
        }
      },
    }))
    .views(self => ({
      /**
       * #getter
       * Stable key for this display's outline cell, beside the `displayKey` its
       * ribbons upload under. Two cells rather than one so a click re-uploads
       * the handful of records the outline traces instead of the track's whole
       * buffer — hashed from a separate name for the same reason `displayKey`
       * is hashed rather than indexed.
       */
      get outlineKey() {
        return sharedBackendKey(`${self.id}:outline`)
      },
      /**
       * #getter
       * This display's ribbons as the band's backend holds them. Built here
       * rather than in the level's map so the wrapper's identity is this
       * display's: a sibling's refetch rebuilds that map, and a fresh wrapper
       * per entry would re-upload every track on it.
       */
      get ribbonCell(): SyntenyCell | undefined {
        const data = self.renderInstanceData
        return data && { kind: 'ribbons', data }
      },
      /**
       * #getter
       * The clicked ribbon's outline cell, or nothing while no ribbon is
       * selected. Its identity changes on a selection, a refetch and a recolor,
       * which is when the packed bytes it copies out stop describing it. A pan
       * or a hover leaves it unchanged, because `clickedFeatureId` is a
       * separate computed.
       */
      get outlineCell(): SyntenyCell | undefined {
        const data = self.renderInstanceData
        const { clickedFeatureId } = self
        return data && clickedFeatureId > 0
          ? { kind: 'outline', data, featureId: clickedFeatureId }
          : undefined
      },
    }))
    .actions(self => ({
      afterAttach() {
        runLazyAfterAttach(
          self,
          async () => (await import('./afterAttach.ts')).doAfterAttach,
        )
      },
    }))
}

export type LinearSyntenyDisplayStateModel = ReturnType<
  typeof stateModelFactory
>

declare module '@jbrowse/core/PluginManager' {
  interface DisplayTypeRegistry {
    LinearSyntenyDisplay: LinearSyntenyDisplayStateModel
  }
}

export interface LinearSyntenyDisplayModel extends Instance<LinearSyntenyDisplayStateModel> {}

export default stateModelFactory
