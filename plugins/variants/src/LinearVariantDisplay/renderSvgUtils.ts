import type { Source } from '../shared/types.ts'
import type { VariantTopBands } from './variantTopBands.ts'
import type { LgvSvgExportable } from '@jbrowse/display-kit/renderDisplaySvg'
import type { RowBand, SvgSidebarProps } from '@jbrowse/tree-sidebar'

// Hand-written rather than the model type, since renderSvg loads lazily and
// importing the model there is a circular reference. The rows' viewport is
// `availableHeight`, not the display `height` `LgvSvgExportable` brings: the
// rows sit below the bands stacked above them.
export interface RenderSvgBaseModel extends LgvSvgExportable {
  scrollTop: number
  availableHeight: number
  effectiveRowHeight: number
  drawnRows: Source[]
  showRowSeparators: boolean
  showRowShade: boolean
  atGenomicPositions: boolean
  rowBands: readonly RowBand[]
  recordsOnly: boolean
  canvasWidthPx: number
  // Px the rows sit below on screen: the records band, the chips, the
  // columns layout's connector-line zone and the focus chip's line. See
  // variantTopBands.ts.
  rowsTopOffset: number
  topBands: VariantTopBands
  svgSidebar: SvgSidebarProps
}
