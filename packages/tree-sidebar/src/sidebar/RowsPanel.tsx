import { useId, useState } from 'react'

import { VerticalScrollbar } from '@jbrowse/core/ui'
import { useRowVirtualScroll } from '@jbrowse/core/util/useRowVirtualScroll'
import { containingLgv } from '@jbrowse/plugin-linear-genome-view'
import { observer } from 'mobx-react'

import { RowLabelsOverlay } from './RowLabelsOverlay.tsx'
import TreeSidebar from './TreeSidebar.tsx'

import type { TreeSidebarMixinModel } from '../TreeSidebarMixin.ts'
import type { TreeSidebarModel } from '../types.ts'
import type { VirtualScrollModel } from '@jbrowse/core/util/useRowVirtualScroll'
import type { ReactNode } from 'react'

/**
 * A display that can also pin a row height (`RowResizeTarget`) gets
 * `shift`+wheel row resizing. An always-fit display's rows never overflow,
 * so the wheel over them is the view's.
 */
export interface RowsPanelModel
  extends
    TreeSidebarModel,
    VirtualScrollModel,
    Pick<TreeSidebarMixinModel, 'rowSidebarProps'> {
  scrollTop: number
  canvasWidthPx: number
}

/**
 * A row display's scrolled rows viewport, from `rowsTopOffset` down
 * `scrollViewportHeight`: the panel the wheel binds to, holding whatever the
 * display draws over its rows (`children`) and the sidebar's inline half, so a
 * wheel over the dendrogram or an overlay scrolls the rows it sits on. Beside
 * it, the portaled row labels and the scrollbar, which `aria-controls` the
 * panel. The labels take the wheel too: a band's name and a cut label answer
 * the pointer outside the panel.
 */
export const RowsPanel = observer(function RowsPanel({
  model,
  testIdPrefix,
  cursor,
  children,
}: {
  model: RowsPanelModel
  // names the panel `<prefix>-rows` and the labels `<prefix>-row-labels`
  testIdPrefix: string
  cursor?: string
  children?: ReactNode
}) {
  const id = useId()
  const [panel, setPanel] = useState<HTMLDivElement | null>(null)
  const [labels, setLabels] = useState<SVGSVGElement | null>(null)
  const { scrollZoom } = containingLgv(model)
  useRowVirtualScroll(panel, model, scrollZoom)
  useRowVirtualScroll(labels, model, scrollZoom)
  const {
    rowsTopOffset: top,
    scrollViewportHeight: height,
    canvasWidthPx: width,
  } = model
  return (
    <>
      <div
        ref={setPanel}
        id={id}
        data-testid={`${testIdPrefix}-rows`}
        style={{ position: 'absolute', top, left: 0, width, height, cursor }}
      >
        {children}
        <TreeSidebar model={model} top={top} />
      </div>
      <RowLabelsOverlay
        ref={setLabels}
        testId={`${testIdPrefix}-row-labels`}
        sidebar={model.rowSidebarProps}
        width={width}
        height={height}
        top={top}
        scrollTop={model.scrollTop}
      />
      <VerticalScrollbar model={model} controlsId={id} top={top} />
    </>
  )
})
