import { clamp } from '@jbrowse/core/util'
import { sidebarPanelWidth } from '@jbrowse/tree-sidebar'

import { locusViewportXFor } from '../shared/genomicViewportX.ts'

import type { CellDataResult } from '../VariantRPC/executeVariantCellData.ts'
import type { ConnectorCoord } from '../shared/ConnectorLines.tsx'
import type { VariantMatrixRenderBlock } from './matrix/variantMatrixRenderingBackendTypes.ts'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'
import type { SvgSidebarProps } from '@jbrowse/tree-sidebar'

type ConnectorView = Parameters<typeof locusViewportXFor>[0]['view']

/**
 * What the columns layout reads: the payload's variants, the view's content
 * width, deepest zoom and locus mapping, the scroll that places the content,
 * and the sidebar over its left.
 */
export interface MatrixLayoutHost extends IStateTreeNode {
  cellData: CellDataResult | undefined
  view: ConnectorView & {
    totalWidthPxWithoutBorders: number
    minBpPerPx: number
  }
  host: { offsetPx: number }
  svgSidebar: SvgSidebarProps | undefined
}

/**
 * The columns layout's geometry: one equal-width column per variant, centred
 * in the content, and the connector tying each to its genomic position, in
 * four layers, each reading the ones before it.
 */
export function matrixLayoutViews(self: MatrixLayoutHost) {
  return {
    /**
     * #getter
     * The width the columns are laid out in: the rounded **content**
     * width, so they still fill the drawn matrix when the genome doesn't
     * reach across the viewport. Not `canvasWidthPx`, the viewport box a
     * span maps bp into — the LD display's triangle takes the same width
     * for the same reason. Narrower when the variants are too few to fill
     * it at one base's width at the view's deepest zoom, so a lone SNP is
     * no wider than the genomic layout ever draws it.
     */
    get matrixWidth() {
      const contentWidth = self.view.totalWidthPxWithoutBorders
      const n = self.cellData?.simplifiedFeatures.length ?? 0
      return n ? Math.min(contentWidth, n / self.view.minBpPerPx) : contentWidth
    },
  }
}

export function matrixColumnGeometryViews(
  self: MatrixLayoutHost & ReturnType<typeof matrixLayoutViews>,
) {
  return {
    /**
     * #getter
     * Column pitch and origin in viewport pixels: `left` is where the
     * matrix starts, centred in the content right of the dendrogram and row
     * labels, and inside the content where that span is narrower than the
     * matrix. The content starts right of the viewport edge when it doesn't
     * reach it. The connector lines, their hit test and the crosshair
     * column all key off this, so columns, lines and clicks stay
     * pixel-aligned.
     */
    get columnGeometry() {
      const n = self.cellData?.simplifiedFeatures.length ?? 0
      const { matrixWidth, svgSidebar } = self
      const contentLeft = Math.max(0, -self.host.offsetPx)
      const contentRight = contentLeft + self.view.totalWidthPxWithoutBorders
      const freeLeft = Math.max(
        contentLeft,
        svgSidebar ? sidebarPanelWidth(svgSidebar) : 0,
      )
      return {
        n,
        columnWidth: n ? matrixWidth / n : 0,
        left: clamp(
          Math.floor((freeLeft + contentRight - matrixWidth) / 2),
          contentLeft,
          contentRight - matrixWidth,
        ),
      }
    },
  }
}

export function matrixColumnViews(
  self: MatrixLayoutHost &
    ReturnType<typeof matrixLayoutViews> &
    ReturnType<typeof matrixColumnGeometryViews>,
) {
  return {
    /**
     * #getter
     * The one block the column layout draws: the whole canvas, spanning
     * the column indices. One column wide when there are none, since the
     * GPU backend skips a block with no span and the canvas would never
     * count as painted.
     */
    get matrixBlocks(): VariantMatrixRenderBlock[] {
      return [
        {
          displayedRegionIndex: 0,
          start: 0,
          end: Math.max(self.columnGeometry.n, 1),
          screenStartPx: 0,
          screenEndPx: self.matrixWidth,
          reversed: false,
        },
      ]
    },
    /**
     * #getter
     * One connector per column, **by column**, in viewport pixels: `mx`
     * the column centre, `gx` the variant's position on the ruler,
     * `label` what the hover tooltip shows. `undefined` where the variant's
     * refName has left the view. Indexed rather than filtered, so the
     * crosshair can ask of one column what the drawn field asks of all.
     * Column and data index are one number: the worker ships the variants
     * in screen order.
     */
    get connectorCoordsByColumn(): (ConnectorCoord | undefined)[] {
      const features = self.cellData?.simplifiedFeatures ?? []
      const locusX = locusViewportXFor(self)
      const { columnWidth, left } = self.columnGeometry
      return features.map(({ data }, i) => {
        const gx = locusX(String(data.refName), Number(data.start))
        return gx === undefined
          ? undefined
          : {
              mx: left + (i + 0.5) * columnWidth,
              gx,
              label: typeof data.name === 'string' ? data.name : undefined,
            }
      })
    },
  }
}

export function matrixConnectorLineViews(
  self: ReturnType<typeof matrixColumnGeometryViews> &
    ReturnType<typeof matrixColumnViews>,
) {
  return {
    /**
     * #getter
     * The connector lines that draw: those with a genomic x.
     */
    get connectorLineCoords(): ConnectorCoord[] {
      return self.connectorCoordsByColumn.filter(coord => coord !== undefined)
    },
    /**
     * #method
     * The connector for the column under `screenX` (the crosshair), or
     * undefined off the ends and over a column with no genomic x.
     */
    connectorLineAtScreenX(screenX: number): ConnectorCoord | undefined {
      const { n, columnWidth, left } = self.columnGeometry
      const screenCol = Math.floor((screenX - left) / columnWidth)
      return screenCol >= 0 && screenCol < n
        ? self.connectorCoordsByColumn[screenCol]
        : undefined
    },
  }
}
