import { canonicalizeViewRefName } from '@jbrowse/core/util'
import { getSnapshot } from '@jbrowse/mobx-state-tree'
import {
  createMembershipMemo,
  drawnLabelTexts,
  featureHighlightInk,
  featuresNamedInk,
  labelCullBand,
  labelScrollBucket,
  placeDisplayLabels,
  resolveFeatureHighlights,
} from '@jbrowse/plugin-features/band'

import type { VariantTopBands } from './variantTopBands.ts'
import type { HighlightRect } from '@jbrowse/display-kit/highlightHost'
import type { IMSTArray, IStateTreeNode } from '@jbrowse/mobx-state-tree'
import type {
  FeatureDataResult,
  FeatureHighlightModel,
  FeatureInkHost,
  FeatureMatch,
  LabelPlacementContext,
  LayoutRegionData,
  RegionInstanceIndex,
  ResolvedHighlights,
} from '@jbrowse/plugin-features/band'
import type { RenderBlock } from '@jbrowse/render-core/renderBlock'

interface RecordsHighlightHost extends IStateTreeNode {
  selectedFeatureId: string | undefined
  featureHighlights: IMSTArray<typeof FeatureHighlightModel>
  recordsRenderDataMap: ReadonlyMap<number, LayoutRegionData>
  recordsLaidOutDataMap: ReadonlyMap<number, FeatureDataResult>
  renderBlocks: readonly RenderBlock[]
  canvasWidthPx: number
  topBands: Pick<VariantTopBands, 'reserved'>
  recordsScrollTop: number
  recordsRenderedLabels: LabelPlacementContext
  recordsRegionInstanceIndexes: ReadonlyMap<number, RegionInstanceIndex>
  view: { displayedRegions: readonly { refName: string }[] }
  host: { visibleBlocks: Parameters<typeof placeDisplayLabels>[0] }
}

/**
 * The records a search hit, a right-click or a session names, resolved as a
 * feature track resolves them, over the band's records; each lit as a
 * feature track lights one, over its glyph and its labels.
 */
export function recordsHighlightViews(self: RecordsHighlightHost) {
  const sameBoxed = createMembershipMemo()
  return {
    /**
     * #getter
     * The band's labels as it draws them, fitted to the view's right edge:
     * what its highlight boxes and its pointer hits.
     */
    get recordsLabelPlacement() {
      return placeDisplayLabels(
        self.host.visibleBlocks,
        self.recordsLaidOutDataMap,
        { ...self.recordsRenderedLabels, showSubfeatureLabels: false },
        self.canvasWidthPx,
        labelCullBand(
          labelScrollBucket(self.recordsScrollTop),
          self.topBands.reserved.records,
        ),
      )
    },
    /**
     * #getter
     * The band as plugin-features's ink reads a feature track: its stack,
     * its scroll and height, and the labels it drew.
     */
    get recordsInkHost(): FeatureInkHost {
      return {
        renderBlocks: self.renderBlocks,
        renderDataMap: self.recordsLaidOutDataMap,
        renderState: {
          scrollY: self.recordsScrollTop,
          canvasWidth: self.canvasWidthPx,
          canvasHeight: self.topBands.reserved.records,
          outlineColor: 0,
        },
        regionInstanceIndexes: self.recordsRegionInstanceIndexes,
        renderedLabels: self.recordsRenderedLabels,
        labelPlacement: this.recordsLabelPlacement,
      }
    },
    /**
     * #method
     * One box per region per record, over its glyph and the labels the
     * band drew for it, in the display's px, as LinearBasicDisplay boxes a
     * feature. No id reads nothing, so an empty selection or highlight list
     * neither builds the band's indexes nor follows a pan.
     */
    recordsInk(featureIds: Iterable<string>): HighlightRect[] {
      const ids = [...featureIds]
      return ids.length ? featureHighlightInk(this.recordsInkHost, ids) : []
    },
    /**
     * #method
     * The text of every label the band drew for a record, which its hover
     * tooltip leaves out, as a feature track's does.
     */
    recordsDrawnLabelTexts(featureId: string) {
      return drawnLabelTexts(this.recordsInkHost, [featureId])
    },
    /**
     * #method
     * The band's laid-out records this name or description labels, each
     * with the box its body drew, as a feature track answers it. Built only
     * when called.
     */
    featuresNamed(name: string): FeatureMatch[] {
      return featuresNamedInk(this.recordsInkHost, name)
    },
    /**
     * #getter
     * `HighlightHost`'s selection: the selected record's box on the band.
     */
    get selectionInk(): HighlightRect[] {
      const id = self.selectedFeatureId
      return this.recordsInk(id === undefined ? [] : [id])
    },
    /**
     * #getter
     * Which band records each stored highlight boxes. A record the band
     * holds no data for (outside the fetched regions) boxes nothing.
     */
    get resolvedHighlights(): ResolvedHighlights {
      const { displayedRegions } = self.view
      return resolveFeatureHighlights(
        [...self.recordsRenderDataMap].flatMap(([index, data]) => {
          const region = displayedRegions[index]
          return region ? [{ ...data, refName: region.refName }] : []
        }),
        self.featureHighlights.map(h => ({
          ...getSnapshot(h),
          refName: canonicalizeViewRefName(self, h.refName),
        })),
      )
    },
    /**
     * #getter
     * The band records any highlight boxes, what the Highlight row reads.
     */
    get highlightedFeatureIdSet(): ReadonlySet<string> {
      return sameBoxed(this.resolvedHighlights.box)
    },
    /**
     * #getter
     * `HighlightHost`'s pinned boxes: each highlighted record's box on the
     * band, as the hover box lights it.
     */
    get pinnedInk(): HighlightRect[] {
      return this.recordsInk(this.highlightedFeatureIdSet)
    },
  }
}
