import type { WiggleMarkObject, WiggleRendering } from '../../renderingTypes.ts'
import type { MarkSource } from '../../shared/buildSourceRenderData.ts'
import type { WigglePlotGeometry } from '../../shared/wiggleDisplayViews.ts'
import type { WiggleHoveredFeature } from '../../util.ts'
import type { WiggleContextInfo } from './findHit.ts'
import type { ContextMenuAnchor, MenuItem } from '@jbrowse/core/ui'
import type { SkippedFeatures } from '@jbrowse/display-kit/SkippedFeaturesIndicator'
import type {
  SvgSidebarProps,
  TreeSidebarMixinModel,
} from '@jbrowse/tree-sidebar'
import type {
  ScaleType,
  WiggleDataResult,
  WiggleGpuDisplayModel,
  YAxis,
} from '@jbrowse/wiggle-core'

export interface WiggleDisplayModel
  extends
    WiggleGpuDisplayModel,
    Pick<
      TreeSidebarMixinModel,
      | 'drawnRows'
      | 'discoveredRows'
      | 'rowsTopOffset'
      | 'rowFocusLineHeight'
      | 'hierarchy'
      | 'treeAreaWidth'
      | 'showTree'
      | 'sidebarBounds'
      | 'rowColumnLabels'
      | 'staleTreeHint'
      | 'rowFocus'
      | 'rowNarrowingHint'
      | 'rowNarrowingClears'
      | 'hoveredTreeNode'
      | 'treeCanvas'
      | 'mouseoverCanvas'
      | 'setTreeCanvasRef'
      | 'setMouseoverCanvasRef'
      | 'setHoveredTreeNode'
      | 'setTreeAreaWidth'
      | 'setRowFocus'
      | 'showAllRows'
    > {
  id: string
  // read by DisplayChrome, which publishes it as `data-display-id` — the stable
  // hook the browser tests use to target one track's display
  configuration: { displayId: string }
  rpcDataMap: ReadonlyMap<number, WiggleDataResult>
  notices: readonly string[]
  skippedFeatures: SkippedFeatures
  markSources: MarkSource[]
  sidebarPanel: SvgSidebarProps
  rowsField: string
  domain: [number, number] | undefined
  scaleType: ScaleType
  // where the plot canvas sits inside the display's height — the same value
  // `valueScales` and the SVG export are laid out against
  plotGeometry: WigglePlotGeometry
  tooltipShowsMinMax: boolean
  renderingType: WiggleRendering
  size: number
  lineWidth: number
  isRowLayout: boolean
  isOverlay: boolean
  isDensityMode: boolean
  isGroupedRows: boolean
  numRows: number
  effectiveRowHeight: number
  scrollableHeight: number
  axes: YAxis[]
  showRowSeparators: boolean
  hoveredFeature?: WiggleHoveredFeature
  setScrollTop: (scrollTop: number) => void
  setHoveredFeature: (feat?: WiggleHoveredFeature) => void
  clearHoveredFeature: () => void
  selectFeature: (feat: WiggleHoveredFeature) => void
  setPlot: (plot: { mark: WiggleMarkObject; rowsField: string }) => void
  contextMenuInfo?: ContextMenuAnchor & { hit: WiggleContextInfo }
  openContextMenu: (
    info: ContextMenuAnchor & { hit: WiggleContextInfo },
  ) => void
  closeContextMenu: () => void
  contextMenuItems: () => MenuItem[]
}
