import { getConf, setConf } from '@jbrowse/core/configuration'
import { toggleItem } from '@jbrowse/core/ui/menuItems'
import { types } from '@jbrowse/mobx-state-tree'
import { oneCell } from '@jbrowse/render-core/installUpload'
import { canvasWideBlocks } from '@jbrowse/render-core/renderBlock'

import { onTrackAssembly } from './foundationView.ts'
import { heightModeLabel } from './heightMode.ts'
import {
  computeTriangleYScalar,
  triangleDataToScreen,
  triangleScreenToData,
  triangleViewTransform,
} from './triangleTransform.ts'

import type { HeightMode } from './heightMode.ts'
import type { RegionHost } from './regionHost.ts'
import type { ConfigModelForFields } from '@jbrowse/core/configuration'
import type { MenuItem } from '@jbrowse/core/ui'
import type { ContentBlock } from '@jbrowse/core/util/blockTypes'

/** The feature display's `heightMode` without `grow`: a triangle's height is its base's. */
const TRIANGLE_HEIGHT_MODES = [
  'fixed',
  'fit',
] as const satisfies readonly HeightMode[]

export type TriangleHeightMode = (typeof TRIANGLE_HEIGHT_MODES)[number]

/** The slots a triangle display declares for this mixin. */
export const triangleMatrixConfigSchemaFields = {
  /**
   * #slot
   */
  heightMode: {
    type: 'stringEnum',
    model: types.enumeration('TriangleHeightMode', [...TRIANGLE_HEIGHT_MODES]),
    defaultValue: 'fixed',
    description:
      "fixed draws square cells at the triangle's natural half-width height; fit squashes it to fill the display height",
  },
} as const

type TriangleMatrixConfigModel = ConfigModelForFields<
  typeof triangleMatrixConfigSchemaFields
>

interface TriangleMatrixHost {
  configuration: TriangleMatrixConfigModel
  host: RegionHost
  height: number
  showLegend: boolean
}

// Composed beside TrackHeightMixin, GlobalFetchMixin and LegendMixin, which
// supply these; the mixin's own `self` cannot see them.
const hostOf = (self: object) => self as TriangleMatrixHost

/** What a triangle payload carries for the view transform. */
export interface TrianglePayload {
  originBp: number
}

/** The per-frame geometry every triangle mark reads. */
export interface TriangleFrame {
  yScalar: number
  viewScale: number
  viewOffsetX: number
  canvasWidth: number
  canvasHeight: number
}

/**
 * #stateModel TriangleMatrixMixin
 * #category display
 * #crossCuttingMixin A matrix drawn as a triangle over the view's axis (Hi-C, LD): the fetched payload (`rpcData`), the canvas box (`canvasWidth`, `matrixHeight` under the `matrixTop` hook), the rotate-and-squash transform and its inverse (`cellToScreen`, `screenToCell`), the frame the marks read (`triangleFrame`), the one-cell region map and canvas-wide block the mark backend draws (`matrixRegions`, `matrixBlocks`), and the `heightMode` slot. Composes after `TrackHeightMixin`, `GlobalFetchMixin` and `LegendMixin`
 */
export default function TriangleMatrixMixin<D extends TrianglePayload>() {
  return types
    .model('TriangleMatrixMixin', {})
    .volatile(() => ({
      /**
       * #volatile
       */
      rpcData: null as D | null,
    }))
    .views(self => ({
      /**
       * #method
       * The blocks of `blocks` on the first of them the track is on, which the
       * matrix is fetched over: a request is about one genome, and a view can
       * show more.
       */
      trackBlocks(blocks: ContentBlock[]): ContentBlock[] {
        const onTrack = onTrackAssembly(self)
        const own = blocks.find(b => onTrack(b.assemblyName))?.assemblyName
        return blocks.filter(b => b.assemblyName === own)
      },
      /**
       * #getter
       * `GlobalFetchMixin`'s, over the track's own genomes: with none on
       * screen there is no matrix to fetch, so nothing to wait for.
       */
      get viewportEmpty(): boolean {
        const { host } = hostOf(self)
        return (
          host.initialized &&
          this.trackBlocks(host.dynamicBlocks.contentBlocks).length === 0
        )
      },
      /**
       * #getter
       */
      get heightMode(): TriangleHeightMode {
        return getConf(hostOf(self), 'heightMode')
      },
      /**
       * #getter
       * Overridable hook (default 0): px reserved above the matrix.
       */
      get matrixTop(): number {
        return 0
      },
      /**
       * #getter
       * Overridable hook (default 1): the share of the full triangle's depth
       * the payload reaches, which a banded matrix sets below 1 so fit mode
       * stretches its strip over the display.
       */
      get depthFraction(): number {
        return 1
      },
      /**
       * #getter
       * The canvas spans the scrolled content, boundary padding included.
       */
      get canvasWidth(): number {
        return hostOf(self).host.totalWidthPx
      },
      /**
       * #getter
       */
      get viewTransform() {
        return triangleViewTransform(hostOf(self).host, self.rpcData)
      },
      /**
       * #getter
       * The one payload under key 0, absent until the fetch lands. An empty
       * matrix keeps the key: the cleared canvas is its picture.
       */
      get matrixRegions(): ReadonlyMap<number, D> {
        return oneCell(0, self.rpcData)
      },
    }))
    .views(self => ({
      /**
       * #getter
       */
      get matrixHeight(): number {
        return Math.max(1, hostOf(self).height - self.matrixTop)
      },
      /**
       * #getter
       */
      get matrixBlocks() {
        return canvasWideBlocks([0], self.canvasWidth)
      },
    }))
    .views(self => ({
      /**
       * #getter
       * The squash takes the content's base, without the boundary padding a
       * scroll past either end adds.
       */
      get yScalar(): number {
        return computeTriangleYScalar({
          squashToHeight: self.heightMode === 'fit',
          displayHeight: self.matrixHeight,
          triangleWidth: hostOf(self).host.totalWidthPxWithoutBorders,
          depthFraction: self.depthFraction,
        })
      },
    }))
    .views(self => ({
      /**
       * #getter
       */
      get triangleTransform() {
        return {
          ...self.viewTransform,
          yScalar: self.yScalar,
          yOffsetPx: self.matrixTop,
        }
      },
      /**
       * #getter
       */
      get triangleFrame(): TriangleFrame {
        return {
          ...self.viewTransform,
          yScalar: self.yScalar,
          canvasWidth: self.canvasWidth,
          canvasHeight: self.matrixHeight,
        }
      },
    }))
    .views(self => ({
      /**
       * #method
       * Pre-rotation cell coordinates to display px.
       */
      cellToScreen(x: number, y: number) {
        return triangleDataToScreen(x, y, self.triangleTransform)
      },
      /**
       * #method
       * The exact inverse of `cellToScreen`.
       */
      screenToCell(x: number, y: number) {
        return triangleScreenToData(x, y, self.triangleTransform)
      },
    }))
    .actions(self => ({
      /**
       * #action
       */
      setRpcData(data: D) {
        self.rpcData = data
      },
      /**
       * #action
       * `GlobalFetchMixin`'s hook: the matrix is placed from its `originBp`,
       * a position along the displayed regions, so it goes when they change.
       */
      clearDisplaySpecificData() {
        self.rpcData = null
      },
      /**
       * #action
       */
      setHeightMode(mode: TriangleHeightMode) {
        setConf(hostOf(self), 'heightMode', mode)
      },
    }))
}

/** The "Fit to track height" row both triangle menus list. */
export function fitToHeightCheckboxItem(self: {
  heightMode: TriangleHeightMode
  setHeightMode: (mode: TriangleHeightMode) => void
}): MenuItem {
  return toggleItem(heightModeLabel('fit'), self.heightMode === 'fit', fit => {
    self.setHeightMode(fit ? 'fit' : 'fixed')
  })
}
