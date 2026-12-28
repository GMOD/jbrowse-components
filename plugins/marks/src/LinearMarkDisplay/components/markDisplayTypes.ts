import type { MarkType } from '../configSchema.ts'
import type { FacetLayout } from '../facet.ts'
import type { MarkHitInfo } from '../findMarkHit.ts'
import type { MarkLegendSection } from '../legend.ts'
import type {
  DisplayMark,
  MarkRegionData,
  MarkRenderState,
  TextMarkEntry,
} from '../markList.ts'
import type { MarkRenderingBackend } from '../model.ts'
import type { ContextMenuAnchor, MenuItem } from '@jbrowse/core/ui'
import type { SkippedFeatures } from '@jbrowse/display-kit/SkippedFeaturesIndicator'
import type { SectionHost } from '@jbrowse/display-kit/sectionHost'
import type { SidebarBounds } from '@jbrowse/display-ui'
import type { RenderBlock } from '@jbrowse/render-core/renderBlock'
import type {
  ClusterProvenance,
  Row,
  RowBand,
  SvgSidebarProps,
  TreeSidebarModel,
} from '@jbrowse/tree-sidebar'
import type { WiggleGpuDisplayModel, YAxis } from '@jbrowse/wiggle-core'

export type MarkDisplayContextMenuInfo = ContextMenuAnchor & {
  hit: MarkHitInfo
}

// The slice of the model the component and the SVG export read. Hand-rolled
// because `renderSvg.tsx` is imported from an action of the model, so naming
// the inferred model type there closes a type cycle.
export interface MarkDisplayModel
  extends
    WiggleGpuDisplayModel<MarkRenderingBackend, MarkRegionData>,
    TreeSidebarModel,
    SectionHost {
  configuration: { displayId: string }
  renderBlocks: RenderBlock[]
  markList: DisplayMark[]
  textMarkEntries: TextMarkEntry[]
  markTypes: MarkType[]
  renderState: MarkRenderState
  sameAssemblyName: (a: string, b: string) => boolean
  hoveredFeature: MarkHitInfo | undefined
  legendSections: MarkLegendSection[]
  skippedFeatures: SkippedFeatures
  cornerNotices: string[]
  openMarkPlotDialog: () => void
  facetLayout: FacetLayout
  showsGroupLabels: boolean
  axes: YAxis[]
  drawsRows: boolean
  sidebarBounds: SidebarBounds
  svgSidebar: SvgSidebarProps | undefined
  drawnRows: Row[]
  effectiveRowHeight: number
  nrow: number
  rowsTopOffset: number
  plotBox: { yTop: number; plotHeight: number }
  scrollTop: number
  scrollableHeight: number
  scrollViewportHeight: number
  setRowHeight: (n: number) => void
  rowSidebarProps: SvgSidebarProps
  showRowSeparators: boolean
  showFacetShade: boolean
  facetBands: readonly RowBand[]
  rowTreeProvenance?: ClusterProvenance
  showLegend: boolean
  setHoveredFeature: (hit: MarkHitInfo | undefined) => void
  clearHoveredFeature: () => void
  selectFeature: (hit: MarkHitInfo) => void
  setShowLegend: (val: boolean) => void
  contextMenuInfo?: MarkDisplayContextMenuInfo
  openContextMenu: (info: MarkDisplayContextMenuInfo) => void
  closeContextMenu: () => void
  contextMenuItems: () => MenuItem[]
}
