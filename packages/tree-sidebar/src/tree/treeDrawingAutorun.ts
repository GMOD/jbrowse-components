import { getPaletteHost } from '@jbrowse/core/util'
import { installClearHoverOnSurfaceMove } from '@jbrowse/core/util/installClearHoverOnSurfaceMove'
import { addDisposer, isAlive } from '@jbrowse/mobx-state-tree'
import { containingLgv } from '@jbrowse/plugin-linear-genome-view'
import { getPreparedCanvas2D } from '@jbrowse/render-core/canvas2dUtils'
import { autorun } from 'mobx'

import { rowRuns } from '../rows/rowRuns.ts'
import { treeContentHeight } from '../sidebar/treeSidebarGeometry.ts'
import { eachTreeSegment, treeHoverColors, treeStroke } from './hierarchy.ts'

import type { TreeDrawingModel } from '../types.ts'

// `getPreparedCanvas2D` (render-core) owns the backing-store size + dpr scaling
// + clear: sizing and drawing happen in the same reaction so a later
// React-driven resize can't wipe freshly drawn content, and the returned
// context is dpr-scaled so we draw in CSS pixels without blurring on Retina.

export function setupTreeDrawingAutorun(self: TreeDrawingModel) {
  // the hovered node is one of this layout's, so a new layout leaves it
  // standing where the tree no longer is
  installClearHoverOnSurfaceMove(self, {
    transform: () => self.hierarchy,
    clear: () => {
      self.setHoveredTreeNode(undefined)
    },
    name: 'TreeClearHoverOnRelayout',
  })

  addDisposer(
    self,
    autorun(
      function treeDrawAutorun() {
        if (!isAlive(self) || self.isMinimized) {
          return
        }
        const { treeCanvas, hierarchy, treeAreaWidth, scrollTop = 0 } = self

        if (!treeCanvas || !hierarchy) {
          return
        }

        const contentHeight = treeContentHeight(self)
        const ctx = getPreparedCanvas2D(
          treeCanvas,
          treeAreaWidth,
          contentHeight,
        )
        if (!ctx) {
          return
        }

        ctx.translate(0, -scrollTop)
        // `getPaletteHost(self).palette`, not a React theme: this is a model
        // autorun, and the read makes a theme switch repaint the tree
        ctx.strokeStyle = treeStroke(getPaletteHost(self).palette)
        ctx.lineWidth = 1

        ctx.beginPath()
        eachTreeSegment(hierarchy, (x0, y0, x1, y1) => {
          ctx.moveTo(x0, y0)
          ctx.lineTo(x1, y1)
        })
        ctx.stroke()
      },
      { name: 'TreeDraw' },
    ),
  )

  addDisposer(
    self,
    autorun(
      function treeHoverAutorun() {
        if (!isAlive(self) || self.isMinimized) {
          return
        }
        const {
          mouseoverCanvas,
          hierarchy,
          effectiveRowHeight,
          firstRowTop = 0,
          hoveredTreeNode,
          scrollTop = 0,
          drawnRows,
        } = self
        if (!mouseoverCanvas) {
          return
        }

        const view = containingLgv(self)
        if (!view.initialized) {
          return
        }
        const viewWidth = view.width
        const contentHeight = treeContentHeight(self)
        const ctx = getPreparedCanvas2D(
          mouseoverCanvas,
          viewWidth,
          contentHeight,
        )
        if (!ctx) {
          return
        }

        if (hierarchy && hoveredTreeNode) {
          const colors = treeHoverColors(getPaletteHost(self).palette)
          ctx.save()
          ctx.translate(0, -scrollTop)

          ctx.fillStyle = colors.band
          // One rect per contiguous BLOCK of highlighted rows, not one per row:
          // this fill is translucent and the row height is fractional in
          // fit-to-height mode, so a rect per row blends twice over each shared
          // pixel and seams the highlight at every row boundary. See `rowRuns`.
          // A hovered subtree is contiguous whenever the tree is drawn at all
          // (`treeDescribesRows`), so this is normally a single rect.
          const descendantSet = new Set(hoveredTreeNode.descendantNames)
          const runs = rowRuns(drawnRows, row =>
            descendantSet.has(row.name) ? true : undefined,
          )
          for (const { start, end } of runs) {
            ctx.fillRect(
              0,
              firstRowTop + start * effectiveRowHeight,
              viewWidth,
              (end - start) * effectiveRowHeight,
            )
          }

          const { node } = hoveredTreeNode
          ctx.fillStyle = colors.node
          ctx.beginPath()
          ctx.arc(node.y, node.x, 4, 0, 2 * Math.PI)
          ctx.fill()

          ctx.strokeStyle = colors.nodeRing
          ctx.lineWidth = 1
          ctx.stroke()

          ctx.restore()
        }
      },
      { name: 'TreeHover' },
    ),
  )
}
