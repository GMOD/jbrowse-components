import { parseNewick } from '@gmod/newick'
import { types } from '@jbrowse/mobx-state-tree'
import {
  fillRectOps,
  recordingContext,
} from '@jbrowse/render-core/marks/drawAgainstHit'

import { computeClusterHierarchy, clusterLayout } from './hierarchy.ts'
import { leafNames } from './newick.ts'
import { setupTreeDrawingAutorun } from './treeDrawingAutorun.ts'

import type { ClusterHierarchyNode, HoveredTreeNode } from '../types.ts'

const nwk = '((a:1,b:1):1,(c:1,d:1):1):0;'

// jsdom returns null from getContext; the autorun draws nothing useful but we
// only care that it sizes the canvas, which happens after a non-null context.
const { ctx: recordingCtx, ops } = recordingContext()
const stubCtx = Object.assign(recordingCtx, {
  setTransform() {},
  clearRect() {},
})

const fillRects = () => fillRectOps(ops).map(r => [r.x, r.y, r.w, r.h])
const moveTos = () => ops.flatMap(o => (o.op === 'moveTo' ? [o.args] : []))
const lastBandFill = () => String(fillRectOps(ops).at(-1)?.fillStyle)
const lastStroke = () => ops.findLast(o => o.op === 'stroke')?.strokeStyle
const clearOps = () => {
  ops.length = 0
}

// Backing-store size is CSS px x devicePixelRatio (via render-core getDpr).
const DPR = 2

beforeAll(() => {
  globalThis.devicePixelRatio = DPR
  HTMLCanvasElement.prototype.getContext = (() =>
    stubCtx) as unknown as typeof HTMLCanvasElement.prototype.getContext
})

// `rowHeight: 0` is the fit-to-height sentinel that variants/maf default to;
// only `effectiveRowHeight` resolves it, which is what the autorun must read.
const Display = types
  .model('TestTreeDisplay', {
    height: types.optional(types.number, 40),
    treeAreaWidth: types.optional(types.number, 80),
    rowHeight: types.optional(types.number, 0),
    rowsTopOffset: types.optional(types.number, 0),
    banded: types.optional(types.boolean, false),
  })
  .volatile(() => ({
    treeCanvas: null as HTMLCanvasElement | null,
    mouseoverCanvas: null as HTMLCanvasElement | null,
    hoveredTreeNode: undefined as HoveredTreeNode | undefined,
  }))
  .views(self => ({
    get effectiveRowHeight() {
      return self.rowHeight === 0 ? self.height / 4 : self.rowHeight
    },
    get scrollTop() {
      return 0
    },
    get drawnRows() {
      return [{ name: 'a' }, { name: 'b' }, { name: 'c' }, { name: 'd' }]
    },
    get hierarchy(): ClusterHierarchyNode {
      return self.banded
        ? computeClusterHierarchy(
            parseNewick(nwk),
            this.drawnRows,
            self.height,
            self.treeAreaWidth,
            false,
            [
              { key: 'x', label: 'x', start: 0, end: 2 },
              { key: 'y', label: 'y', start: 2, end: 4 },
            ],
          )!
        : clusterLayout(parseNewick(nwk), self.height, self.treeAreaWidth)
    },
  }))
  .actions(self => ({
    setHeight(n: number) {
      self.height = n
    },
    setBanded(banded: boolean) {
      self.banded = banded
    },
    setTreeCanvasRef(ref: HTMLCanvasElement | null) {
      self.treeCanvas = ref
    },
    setMouseoverCanvasRef(ref: HTMLCanvasElement | null) {
      self.mouseoverCanvas = ref
    },
    setHoveredTreeNode(node?: HoveredTreeNode) {
      self.hoveredTreeNode = node
    },
  }))

const View = types
  .model('TestView', {
    id: types.identifier,
    width: types.optional(types.number, 800),
    initialized: types.optional(types.boolean, true),
    display: types.optional(Display, {}),
  })
  .actions(self => ({
    setWidth(n: number) {
      self.width = n
    },
  }))

// `getSession` duck-types on rpcManager + configuration; the draw autoruns read
// the palette off it — the branch-line stroke from `mode`, the hover mark from
// `highlight` as well, so the stub carries both halves of what they resolve.
// The one color the hover mark is built from, so a test can assert the alpha
// it was composited at rather than a literal.
const HIGHLIGHT = '#FFB11D'

const Session = types
  .model('TestSession', {
    view: View,
  })
  .volatile(() => ({
    rpcManager: {},
    configuration: {},
    palette: { mode: 'light', highlight: { main: HIGHLIGHT } },
  }))
  .actions(self => ({
    setMode(mode: 'light' | 'dark') {
      self.palette = { mode, highlight: { main: HIGHLIGHT } }
    },
  }))

function createDisplay(id: string) {
  return Session.create({ view: { id } })
}

test('autorun sizes the tree canvas itself, surviving a height change', () => {
  const { display } = createDisplay('view1').view
  setupTreeDrawingAutorun(display)

  const canvas = document.createElement('canvas')
  display.setTreeCanvasRef(canvas)

  // Backing store is DPR x CSS pixels (treeAreaWidth x contentHeight).
  expect(canvas.width).toBe(80 * DPR)
  expect(canvas.height).toBe(40 * DPR)

  // A subtree filter shrinks the row count -> height. The autorun must resize
  // the backing store itself rather than leaving a stale (or React-cleared)
  // canvas, which would blank the tree.
  display.setHeight(20)
  expect(canvas.width).toBe(80 * DPR)
  expect(canvas.height).toBe(20 * DPR)
})

test('autorun sizes the mouseover canvas to view width x content height', () => {
  const { display } = createDisplay('view2').view
  setupTreeDrawingAutorun(display)

  const canvas = document.createElement('canvas')
  display.setMouseoverCanvasRef(canvas)

  expect(canvas.width).toBe(800 * DPR)
  expect(canvas.height).toBe(40 * DPR)

  display.setHeight(20)
  expect(canvas.height).toBe(20 * DPR)
})

// Reading the raw `rowHeight` here painted zero-height rows, so hovering the
// tree highlighted nothing in fit-to-height mode (variants' default).
//
// One rect for the whole run, not one per row: the fill is translucent and the
// fit-to-height row height is fractional, so abutting rects blend twice over the
// pixel they share and draw a seam at every row boundary.
test('subtree hover highlights the rows as one rect at the resolved row height', () => {
  const { display } = createDisplay('view3').view
  setupTreeDrawingAutorun(display)
  display.setMouseoverCanvasRef(document.createElement('canvas'))

  clearOps()

  // The root's first child is the (a,b) subtree: rows 0 and 1.
  const node = display.hierarchy.children![0]!
  display.setHoveredTreeNode({ node, descendantNames: leafNames(node.data) })

  expect(fillRects()).toEqual([[0, 0, 800, 20]])
})

// A hover whose rows are NOT contiguous still has to mark each block where it
// really is. Reachable while the row set is mid-change: the tree is still drawn
// (the names all match) but a display decorating `drawnRows` can interleave them.
test('subtree hover paints one rect per contiguous block of rows', () => {
  const { display } = createDisplay('view5').view
  setupTreeDrawingAutorun(display)
  display.setMouseoverCanvasRef(document.createElement('canvas'))

  clearOps()

  // rows are a,b,c,d; highlight a and c
  display.setHoveredTreeNode({
    node: display.hierarchy,
    descendantNames: ['a', 'c'],
  })

  expect(fillRects()).toEqual([
    [0, 0, 800, 10],
    [0, 20, 800, 10],
  ])
})

// The panel and the stroke follow the session palette, so the sidebar is no
// bright rectangle on a dark-themed track.
test('branch lines take their ink from the session palette', () => {
  const session = createDisplay('view4')
  const { display } = session.view
  setupTreeDrawingAutorun(display)
  display.setTreeCanvasRef(document.createElement('canvas'))

  expect(lastStroke()).toBe('#0008')
  session.setMode('dark')
  expect(lastStroke()).toBe('#fff8')
})

// A translucent fill composites toward the background behind it, so a hover
// band alpha picked against a light track all but disappears on a dark one:
// the same failure `treeStroke`, beside it in the same module, exists for.
test('the hover mark follows the palette, and holds up in dark mode', () => {
  const session = createDisplay('view6')
  const { display } = session.view
  setupTreeDrawingAutorun(display)
  display.setMouseoverCanvasRef(document.createElement('canvas'))

  const node = display.hierarchy.children![0]!
  clearOps()
  display.setHoveredTreeNode({ node, descendantNames: leafNames(node.data) })
  const bandLight = lastBandFill()

  session.setMode('dark')
  const bandDark = lastBandFill()

  // built from the theme's highlight token, not a literal
  expect(bandLight).toContain('255, 177, 29')
  expect(bandDark).toContain('255, 177, 29')
  // and composited more strongly against a dark background, or it vanishes
  const alphaOf = (color: string) =>
    Number(/([\d.]+)\)$/.exec(color)?.[1] ?? '1')
  expect(alphaOf(bandDark)).toBeGreaterThan(alphaOf(bandLight))
})

// Each band's tree hangs off a root that only joins them, so its two links
// are the ones a whole-cohort drawing has and the band drawing does not.
test('a band forest draws its band trees and not the root joining them', () => {
  const { display } = createDisplay('view7').view
  setupTreeDrawingAutorun(display)
  clearOps()
  display.setTreeCanvasRef(document.createElement('canvas'))
  const whole = moveTos().length
  clearOps()
  display.setBanded(true)
  const root = display.hierarchy
  expect(whole).toBe(12)
  expect(moveTos()).toHaveLength(8)
  expect(moveTos()).not.toContainEqual([root.y, root.x])
})

// A new layout stands its nodes elsewhere, and the hover is written only on a
// pointer move, so the ring stayed where the old layout had the node.
test('a relayout drops the hover mark until the pointer picks a node again', () => {
  const { display } = createDisplay('view8').view
  setupTreeDrawingAutorun(display)
  display.setMouseoverCanvasRef(document.createElement('canvas'))
  const hover = () => {
    const node = display.hierarchy.children![0]!
    display.setHoveredTreeNode({ node, descendantNames: leafNames(node.data) })
  }
  hover()
  clearOps()
  display.setHeight(80)
  expect(display.hoveredTreeNode).toBeUndefined()
  hover()
  expect(fillRects()).toEqual([[0, 0, 800, 40]])
})
