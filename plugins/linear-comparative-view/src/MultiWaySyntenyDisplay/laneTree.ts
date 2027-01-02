import { getConf, setConf } from '@jbrowse/core/configuration'
import { persistTrackConfigNow } from '@jbrowse/core/util'
import { sameStrings } from '@jbrowse/core/util/sameStrings'
import { sameAsLast } from '@jbrowse/display-kit/stableIdentityComputed'
import {
  buildSpatialIndex,
  computeClusterHierarchy,
  splitTreeHint,
  treeSidebarOffset,
  treeSidebarRightEdge,
} from '@jbrowse/tree-sidebar'
import {
  cutTree,
  leafNames,
  leavesToRows,
  lengthsOf,
  newickNotice,
  readNewick,
  renameLeaves,
  rotateTree,
  treeLists,
} from '@jbrowse/tree-sidebar/newick'

import { laneGenome, readsCopies } from './copyLane.ts'
import { sortAfterDrop } from './laneDrag.ts'

import type { ConfigSlotSelf } from './configSlotViews.ts'
import type { LaneRowsField } from './copyLane.ts'
import type { LaneGeometry } from './laneStack.ts'
import type {
  ClusterHierarchyNode,
  ClusterNodeData,
  HoveredTreeNode,
  SidebarHint,
  SvgSidebarProps,
  TreeSpatialIndex,
} from '@jbrowse/tree-sidebar'

// interfaces, so the package's declarations name these and not the newick
// parser's types behind them
export interface LaneTreeNode extends ClusterNodeData {}
export interface LaneTreeLayout extends ClusterHierarchyNode {}

interface LaneSelection {
  kept: readonly string[]
  hidden: readonly string[] | undefined
}

/** a clade picked off the tree, and the lanes chosen and hidden before it */
export interface CladePick {
  kept: readonly string[]
  before: LaneSelection
}

export interface LaneTreeState {
  hoveredTreeNode: HoveredTreeNode | undefined
  treeCanvas: HTMLCanvasElement | null
  mouseoverCanvas: HTMLCanvasElement | null
}

export function laneTreeState(): LaneTreeState {
  return {
    /** #volatile */
    hoveredTreeNode: undefined,
    /** #volatile */
    treeCanvas: null,
    /** #volatile */
    mouseoverCanvas: null,
  }
}

/** the lines on a `rows.tree` that does not read as newick */
export function laneTreeProblems(newick: string | undefined) {
  const problem = newick ? readNewick(newick).problem : undefined
  return problem ? [newickNotice('rows.tree', problem)] : []
}

export type LaneTreeOrderHost = ConfigSlotSelf & {
  laneKey: (lane: string) => string
  anchorAssemblyName: string
  laneField: LaneRowsField
  domain: readonly string[]
}

export function laneTreeOrderViews(self: LaneTreeOrderHost) {
  const genomeKey = (lane: string) => self.laneKey(laneGenome(lane))
  const keepGenomes = sameAsLast<string[]>()
  return {
    /** #getter */
    get anchorKey(): string {
      return self.laneKey(self.anchorAssemblyName)
    },
    /**
     * #getter
     * whether `rows.sort` places the anchor, which only copy lanes let it; it
     * draws first otherwise
     */
    get sortPlacesAnchor(): boolean {
      return (
        self.laneField === 'refName' &&
        self.domain.some(lane => self.laneKey(lane) === this.anchorKey)
      )
    },
    /**
     * #getter
     * the genomes `rows.sort` orders, by canonical name: each once, or with
     * copy lanes once per run of its neighbouring copies. The anchor is among
     * them only where the sort places it
     */
    get sortedGenomes(): string[] {
      const genomes = self.domain
        .map(genomeKey)
        .filter(name => this.sortPlacesAnchor || name !== this.anchorKey)
      return keepGenomes(
        readsCopies(self.laneField)
          ? genomes.filter((name, i) => name !== genomes[i - 1])
          : [...new Set(genomes)],
      )
    },
    /**
     * #getter
     * `rows.tree` over canonical genome names, turned towards `rows.sort`;
     * undefined where it does not read
     */
    get sortedLaneTree(): LaneTreeNode | undefined {
      const newick = getConf(self, ['rows', 'tree', 'newick'])
      const tree = newick ? readNewick(newick).tree : undefined
      return (
        tree &&
        rotateTree(
          renameLeaves(tree, name =>
            name === undefined ? undefined : self.laneKey(name),
          ),
          this.sortedGenomes,
        )
      )
    },
    /**
     * #getter
     * `sortedLaneTree` turned to put the anchor first, where the sort does not
     * place it
     */
    get laneTree(): LaneTreeNode | undefined {
      const tree = this.sortedLaneTree
      return tree && !this.sortPlacesAnchor
        ? rotateTree(tree, [this.anchorKey, ...this.sortedGenomes])
        : tree
    },
    /** #getter */
    get treeNamesAnchor(): boolean {
      return (
        !!this.laneTree && leafNames(this.laneTree).includes(this.anchorKey)
      )
    },
    /**
     * #getter
     * whether `rows.sort` names the anchor below another lane though the anchor
     * draws first, as a sort written under another anchor does
     */
    get sortHasOtherAnchor(): boolean {
      return (
        !this.sortPlacesAnchor &&
        self.domain.findIndex(lane => self.laneKey(lane) === this.anchorKey) > 0
      )
    },
    /**
     * #getter
     * whether some rotation of the tree with the anchor first lists the lanes
     * as `rows.sort` does. A sort none lists places the lanes itself, and the
     * tree hides until the sort is reset; a genome lane sort written under
     * another anchor bends to this one instead, so re-anchoring keeps the tree
     */
    get laneTreeHolds(): boolean {
      const tree = this.sortHasOtherAnchor ? this.sortedLaneTree : this.laneTree
      const genomes = this.sortedGenomes
      return (
        !!tree &&
        new Set(genomes).size === genomes.length &&
        treeLists(tree, genomes) &&
        (this.treeNamesAnchor ||
          !this.sortPlacesAnchor ||
          genomes[0] === this.anchorKey)
      )
    },
    /**
     * #getter
     * the lanes placed ahead of the rest: the tree's leaves, each genome's
     * copies as `rows.sort` orders them, then the lanes it lacks as
     * `rows.sort` lists them; `rows.sort` alone where no tree holds
     */
    get placedLanes(): readonly string[] {
      const tree = this.laneTree
      const leads = !this.treeNamesAnchor || !this.sortPlacesAnchor
      return tree && this.laneTreeHolds
        ? [
            ...new Set([
              ...(leads ? [this.anchorKey] : []),
              ...leafNames(tree).flatMap(leaf => [
                ...self.domain.filter(lane => genomeKey(lane) === leaf),
                leaf,
              ]),
              ...self.domain,
            ]),
          ]
        : self.domain
    },
    /**
     * #method
     * whether the tree keeps two neighbouring lanes in their order whatever
     * `rows.sort` says: it stacks ahead of every lane it does not name. False
     * among copy lanes, where parting a genome's copies hides the tree and
     * `moveLanes` drops a move that parts none
     */
    treeKeepsApart(a: string, b: string): boolean {
      const tree = this.laneTree
      if (!tree || !this.laneTreeHolds || readsCopies(self.laneField)) {
        return false
      }
      const leaves = new Set(leafNames(tree))
      return leaves.has(genomeKey(a)) !== leaves.has(genomeKey(b))
    },
  }
}

export function laneTreeAxisViews(
  self: ConfigSlotSelf & ReturnType<typeof laneTreeOrderViews>,
) {
  return {
    /** #getter */
    get showTree(): boolean {
      return getConf(self, ['rows', 'axis', 'tree'])
    },
    /** #getter */
    get showBranchLength(): boolean {
      return getConf(self, ['rows', 'axis', 'branchLength'])
    },
    /** #getter */
    get treeAreaWidth(): number {
      return getConf(self, ['rows', 'axis', 'width'])
    },
    /**
     * #getter
     * the px the key row leaves the tree when it wraps, read off the config
     * alone: the tree drawn depends on the lanes, whose number depends on the
     * key row's height
     */
    get treeReservePx(): number {
      return this.showTree && self.laneTreeHolds ? this.treeAreaWidth : 0
    },
  }
}

export interface LaneSelectionState {
  laneChoice: readonly string[]
  hiddenLaneNames: readonly string[] | undefined
  cladePick: CladePick | undefined
}

export type LaneTreeSidebarHost = ConfigSlotSelf &
  ReturnType<typeof laneTreeOrderViews> &
  ReturnType<typeof laneTreeAxisViews> &
  LaneSelectionState & {
    hostHeight?: number
    laneKey: (lane: string) => string
    laneOrder: readonly string[]
    stackGeometry: LaneGeometry
  }

export function laneTreeSidebarViews(self: LaneTreeSidebarHost) {
  const keepRows = sameAsLast<{ start: number; lanes: readonly string[] }>()
  return {
    /**
     * #getter
     * the lanes top to bottom, the anchor's included, as the tree's tips name
     * them
     */
    get drawnRows(): { name: string }[] {
      return self.laneOrder.map(name => ({ name }))
    },
    /**
     * #getter
     * the lanes a clade pick can hide: every one but the anchor
     */
    get focusableRows(): { name: string }[] {
      return this.drawnRows.filter(
        ({ name }) => self.laneKey(name) !== self.anchorKey,
      )
    },
    /**
     * #getter
     * px from one lane's genes to the next lane's
     */
    get effectiveRowHeight(): number {
      const { rows, contentHeight } = self.stackGeometry
      return rows.length > 1
        ? rows[1]!.glyphTop - rows[0]!.glyphTop
        : contentHeight
    },
    /**
     * #getter
     * the stack px the first lane's row starts at, its tip level with its
     * genes
     */
    get firstRowTop(): number {
      const { rows, glyphHeight } = self.stackGeometry
      return rows[0]!.glyphTop + glyphHeight / 2 - this.effectiveRowHeight / 2
    },
    /**
     * #getter
     * the lanes the tree draws beside: the first run that follows its leaves.
     * A lane it does not name, or one the window places nothing of, stacks
     * below them with no tip
     */
    get treeRows(): { start: number; lanes: readonly string[] } {
      const tree = self.laneTreeHolds ? self.laneTree : undefined
      const leafAt = new Map(
        tree ? leafNames(tree).map((name, i) => [name, i] as const) : [],
      )
      const at = self.laneOrder.map(lane =>
        leafAt.get(self.laneKey(laneGenome(lane))),
      )
      const start = at.findIndex(i => i !== undefined)
      let end = Math.max(start, 0)
      let last = -1
      for (let i = at[end]; i !== undefined && i >= last; i = at[end]) {
        last = i
        end++
      }
      return keepRows({
        start,
        lanes: self.laneOrder.slice(Math.max(start, 0), end),
      })
    },
    /**
     * #getter
     * the tree cut to `treeRows`, its leaves the lanes' own names, a genome
     * drawing several lanes forking into them
     */
    get root(): LaneTreeNode | undefined {
      const tree = self.laneTree
      const { lanes } = this.treeRows
      const lanesOf = Map.groupBy(lanes, lane => self.laneKey(laneGenome(lane)))
      return tree && lanes.length > 1
        ? cutTree(
            leavesToRows(tree, leaf => lanesOf.get(leaf) ?? []),
            new Set(lanes),
          )
        : undefined
    },
    /**
     * #getter
     * the tree placed beside its lanes, in stack px
     */
    get hierarchy(): LaneTreeLayout | undefined {
      const { start, lanes } = this.treeRows
      const pitch = this.effectiveRowHeight
      return self.showTree && self.laneTreeHolds
        ? computeClusterHierarchy(
            this.root,
            lanes.map(name => ({ name })),
            lanes.length * pitch,
            self.treeAreaWidth,
            self.showBranchLength,
            [],
            start + this.firstRowTop / pitch,
          )
        : undefined
    },
    /** #getter */
    get spatialIndex(): TreeSpatialIndex | undefined {
      const { hierarchy } = this
      return hierarchy && buildSpatialIndex(hierarchy)
    },
    /** #getter */
    get treeHasBranchLengths(): boolean {
      return !!self.laneTree && lengthsOf(self.laneTree) !== undefined
    },
    /**
     * #getter
     * what the menu offers the tree's toggles on; undefined for a `rows.tree`
     * that does not read
     */
    get rowTree(): string | undefined {
      return self.laneTree && getConf(self, ['rows', 'tree', 'newick'])
    },
    /**
     * #getter
     * px the tree takes off the left of the lanes, which their headers and
     * the key start past; 0 with no tree drawn
     */
    get treeGutterPx(): number {
      return treeSidebarOffset({
        showTree: self.showTree,
        hierarchy: this.hierarchy,
        treeAreaWidth: self.treeAreaWidth,
      })
    },
    /**
     * #getter
     * the tree's right edge, its resize handle included, left of which no
     * lane answers the pointer
     */
    get treeRightEdge(): number {
      return treeSidebarRightEdge({
        showTree: self.showTree,
        hierarchy: this.hierarchy,
        treeAreaWidth: self.treeAreaWidth,
        hostHeight: self.hostHeight,
      })
    },
    /**
     * #getter
     * said where the tree hides: for a `rows.sort` it cannot list, or leaves
     * that do not name the lanes one to one. Nothing while fewer than two lanes
     * have a leaf, as before the lanes load
     */
    get staleTreeHint(): SidebarHint | undefined {
      return !self.showTree || !self.laneTree
        ? undefined
        : !self.laneTreeHolds
          ? splitTreeHint('lane')
          : this.root && !this.hierarchy
            ? {
                text: 'Tree hidden — its leaves do not match the lanes',
                title:
                  'Two leaves of rows.tree name one genome. Click to dismiss.',
              }
            : undefined
    },
    /**
     * #getter
     * the tree starts at the track's top, over the key row's band too, which
     * scrolls away with the lanes
     */
    get rowsTopOffset(): number {
      return 0
    },
    /** #getter */
    get rowFocusLineHeight(): number {
      return 0
    },
    /**
     * #getter
     * whether the lanes chosen are still a clade picked off the tree, which
     * "Show all rows" undoes; any later choice ends the pick
     */
    get rowNarrowingClears(): boolean {
      const pick = self.cladePick
      return !!pick && sameStrings(pick.kept, self.laneChoice)
    },
    /**
     * #getter
     * what the SVG export draws left of the lanes: the tree, whose lanes keep
     * their own headers
     */
    get svgSidebar(): SvgSidebarProps {
      return {
        showTree: self.showTree,
        hierarchy: this.hierarchy,
        rows: this.drawnRows,
        rowHeight: this.effectiveRowHeight,
        treeAreaWidth: self.treeAreaWidth,
        showLabels: false,
      }
    },
    /**
     * #method
     * px the SVG export reserves left of the track
     */
    svgSidebarWidth(): number {
      return this.treeGutterPx
    },
  }
}

export type LaneTreeActionsHost = ConfigSlotSelf &
  LaneTreeState &
  LaneSelectionState & {
    laneKey: (lane: string) => string
    anchorKey: string
    anchorAssemblyName: string
    domain: readonly string[]
    laneOrder: readonly string[]
    rowNarrowingClears: boolean
    chooseLanes: (names: string[]) => void
  }

export function laneTreeActions(self: LaneTreeActionsHost) {
  function showAllRows() {
    if (self.cladePick && self.rowNarrowingClears) {
      const { kept, hidden } = self.cladePick.before
      setConf(self, ['rows', 'kept'], [...kept])
      self.hiddenLaneNames = hidden
      self.cladePick = undefined
      persistTrackConfigNow(self)
    }
  }
  return {
    /**
     * #action
     * writes the `rows.sort` that stacks the lanes as `moved`, the anchor first
     * where it is not among them. An order the lanes do not take, such as one
     * lifting a lane the window places nothing of, writes nothing
     */
    moveLanes(moved: readonly string[]) {
      const anchor = self.anchorAssemblyName
      const before = self.laneOrder
      const written = [...getConf(self, ['rows', 'sort'])]
      setConf(
        self,
        ['rows', 'sort'],
        sortAfterDrop(
          self.domain,
          moved.includes(anchor) ? moved : [anchor, ...moved],
          anchor,
          self.laneKey,
        ),
      )
      if (sameStrings(self.laneOrder, before)) {
        setConf(self, ['rows', 'sort'], written)
      } else {
        persistTrackConfigNow(self)
      }
    },
    /** #action */
    setShowTree(flag: boolean) {
      setConf(self, ['rows', 'axis', 'tree'], flag)
    },
    /** #action */
    setShowBranchLength(flag: boolean) {
      setConf(self, ['rows', 'axis', 'branchLength'], flag)
    },
    /** #action */
    setTreeAreaWidth(width: number) {
      setConf(self, ['rows', 'axis', 'width'], width)
    },
    /** #action */
    setHoveredTreeNode(node?: HoveredTreeNode) {
      self.hoveredTreeNode = node
    },
    /** #action */
    setTreeCanvasRef(ref: HTMLCanvasElement | null) {
      self.treeCanvas = ref
    },
    /** #action */
    setMouseoverCanvasRef(ref: HTMLCanvasElement | null) {
      self.mouseoverCanvas = ref
    },
    /**
     * #action
     * draws the lanes of a clade picked off the tree, writing `rows.kept`;
     * the anchor draws whatever the clade. With no names, `showAllRows`
     */
    setRowFocus(names?: readonly string[]) {
      const lanes =
        names?.filter(name => self.laneKey(name) !== self.anchorKey) ?? []
      if (lanes.length > 0) {
        const before =
          self.cladePick && self.rowNarrowingClears
            ? self.cladePick.before
            : { kept: [...self.laneChoice], hidden: self.hiddenLaneNames }
        self.chooseLanes(lanes)
        self.cladePick = { kept: [...self.laneChoice], before }
      } else {
        showAllRows()
      }
    },
    /**
     * #action
     * the lanes drawn before a clade was picked
     */
    showAllRows,
  }
}
