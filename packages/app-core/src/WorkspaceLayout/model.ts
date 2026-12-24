import { createElementId } from '@jbrowse/core/util/types/mst'
import { addDisposer, cast, getSnapshot, types } from '@jbrowse/mobx-state-tree'
import { autorun } from 'mobx'

import { arrangeAuthoredLayout } from './arrangeAuthoredLayout.ts'
import {
  resolveLayoutSpec,
  tileLayoutSpec,
  treeFromSpec,
  viewIdsInSpec,
} from './spec.ts'
import {
  activeTabIn,
  addTab,
  addViewToTab,
  closeView,
  findTab,
  homeViews,
  moveTabToPanel,
  normalize,
  panelContainingView,
  panels,
  pruneEmptyPanel,
  pruneEmptyTab,
  removePanel,
  removeTab,
  removeView,
  renameTab,
  setActiveTab,
  setSizes,
  splitPanel,
  tabContainingView,
  tabs,
} from './tree.ts'

import type { LayoutSpecNode, PendingMove, TileMode } from './spec.ts'
import type {
  LayoutTree,
  NodeKind,
  PanelNode,
  TabHome,
  TabNode,
} from './tree.ts'
import type { IStateTreeNode, Instance } from '@jbrowse/mobx-state-tree'

/**
 * Duck-typed because `views` comes from MultipleViewsSessionMixin, which only
 * composition joins to this one; a host without it exists only in tests.
 */
interface LayoutHostSelf extends IStateTreeNode {
  views?: { id: string }[]
  orderViews?: (ids: string[]) => void
  removeView?: (view: { id: string }) => void
}
function sessionViewIds(self: LayoutHostSelf) {
  return self.views?.map(v => v.id)
}

const LayoutTab = types.model('LayoutTab', {
  id: types.identifier,
  viewIds: types.array(types.string),
  /** set only by an explicit rename; otherwise the name is derived from views */
  title: types.maybe(types.string),
})

const LayoutPanel = types.model('LayoutPanel', {
  id: types.identifier,
  size: types.optional(types.number, 1),
  tabs: types.array(LayoutTab),
  activeTabId: types.maybe(types.string),
})

const LayoutBranch = types.model('LayoutBranch', {
  id: types.identifier,
  size: types.optional(types.number, 1),
  direction: types.enumeration('LayoutDirection', ['row', 'column']),
  children: types.array(
    types.late((): typeof LayoutPanel => LayoutNode as never),
  ),
})

// only a branch has `direction`, so the dispatcher is never ambiguous
const LayoutNode = types.union(
  {
    dispatcher: (snapshot: { direction?: string }) =>
      snapshot.direction ? LayoutBranch : LayoutPanel,
  },
  LayoutBranch,
  LayoutPanel,
)

/**
 * Random, not a counter: a counter restarts on page load while a restored
 * snapshot still holds its old ids, and these are `types.identifier`s.
 */
function nextId(kind: NodeKind) {
  return `${kind}-${createElementId()}`
}

function emptyPanel(): PanelNode {
  const tabId = nextId('tab')
  return {
    id: nextId('panel'),
    size: 1,
    tabs: [{ id: tabId, viewIds: [] }],
    activeTabId: tabId,
  }
}

/**
 * #stateModel WorkspaceLayoutMixin
 *
 * The whole workspace as one MST tree:
 *
 *   branch (a split)  >  panel (a grid cell)  >  tab  >  views (stacked)
 *
 * Every action is `tree -> tree` through the pure functions in `tree.ts`, so
 * undo is `applySnapshot` on this node.
 */
export function WorkspaceLayoutMixin() {
  return (
    types
      .model({
        layout: types.optional(LayoutNode, emptyPanel),
        activePanelId: types.maybe(types.string),
        /**
         * Show only this cell, at the size of the whole workspace. Kept here
         * rather than as a flag on `PanelNode` so no `tree.ts` operation has to
         * say what it does to it.
         */
        maximizedPanelId: types.maybe(types.string),
      })
      .views(self => ({
        /**
         * Referentially stable, since `getSnapshot` is cached. Uncast on
         * purpose: this assignment is what checks the models above agree with
         * the interfaces in `tree.ts`.
         */
        get tree(): LayoutTree {
          return getSnapshot(self.layout)
        },
      }))
      .views(self => ({
        get panels(): PanelNode[] {
          return panels(self.tree)
        },
        get tabs(): TabNode[] {
          return tabs(self.tree)
        },
        hasPanel(panelId: string) {
          return panels(self.tree).some(p => p.id === panelId)
        },
        findTab(tabId: string) {
          return findTab(self.tree, tabId)
        },
        tabContainingView(viewId: string) {
          return tabContainingView(self.tree, viewId)
        },
        panelContainingView(viewId: string) {
          return panelContainingView(self.tree, viewId)
        },
        /**
         * The maximized cell alone, or the whole tree. The cell is resized to 1
         * because CSS hands out free space by grow factor only up to a total of
         * 1, so a third-of-a-row cell would draw a third of the window.
         */
        get visibleTree(): LayoutTree {
          const maximized = panels(self.tree).find(
            p => p.id === self.maximizedPanelId,
          )
          return maximized ? { ...maximized, size: 1 } : self.tree
        },
      }))
      .views(self => ({
        /**
         * Whether the view's tab is not the one showing, or another cell is
         * maximized over it. A view no tab holds yet is not hidden.
         */
        isViewHidden(viewId: string) {
          return (
            self.tabContainingView(viewId) !== undefined &&
            !panels(self.visibleTree).some(p =>
              activeTabIn(p)?.viewIds.includes(viewId),
            )
          )
        },
      }))
      .actions(self => {
        /**
         * Both panel ids held outside the tree must name a live cell. A lost
         * active cell falls back to the first; a lost maximized cell leaves the
         * mode.
         */
        function livePanelIds() {
          if (
            self.activePanelId !== undefined &&
            !self.hasPanel(self.activePanelId)
          ) {
            self.activePanelId = panels(self.tree)[0]?.id
          }
          if (
            self.maximizedPanelId !== undefined &&
            !self.hasPanel(self.maximizedPanelId)
          ) {
            self.maximizedPanelId = undefined
          }
        }

        // a maximized cell is the active one, so activating any other leaves
        // the mode rather than putting new views where nobody can see them
        function activate(panelId: string) {
          self.activePanelId = panelId
          if (self.maximizedPanelId !== panelId) {
            self.maximizedPanelId = undefined
          }
        }

        /** Every write to the tree, so the one place `livePanelIds` runs. */
        function apply(next: LayoutTree) {
          const before = panels(self.tree).length
          self.layout = cast(normalize(next) as never)
          // a new cell would appear where maximize hides it
          if (panels(self.tree).length > before) {
            self.maximizedPanelId = undefined
          }
          livePanelIds()
        }

        function home(tree: LayoutTree, viewIds: string[]) {
          return homeViews(tree, viewIds, self.activePanelId, () =>
            nextId('tab'),
          )
        }

        /**
         * Homes every view first: the homing autorun waits for the outermost
         * action, so a view added in the same action has no tab yet. Returns
         * where the view came from, or `undefined` if it is not in the
         * session, in which case nothing is applied.
         */
        function rehomeView(
          viewId: string,
          place: (tree: LayoutTree, from: TabHome) => LayoutTree,
        ) {
          const ids = sessionViewIds(self)
          const tree = ids ? home(self.tree, ids) : self.tree
          const from = tabContainingView(tree, viewId)
          if (!from) {
            return undefined
          }
          const placed = place(removeView(tree, viewId), from)
          apply(
            pruneEmptyPanel(pruneEmptyTab(placed, from.tab.id), from.panel.id),
          )
          return from
        }

        function removeSessionViews(viewIds: string[]) {
          const host: LayoutHostSelf = self
          if (host.views && host.removeView) {
            const closing = new Set(viewIds)
            for (const view of host.views.filter(v => closing.has(v.id))) {
              host.removeView(view)
            }
          }
        }

        /**
         * The panel a dropped tab is leaving, or `undefined` if the tab or the
         * target is missing. Every drop gesture checks this before touching the
         * tree.
         */
        function dropSource(tabId: string, targetPanelId: string) {
          const source = findTab(self.tree, tabId)?.panel
          return source && self.hasPanel(targetPanelId) ? source : undefined
        }

        // `apply` stays private: as an action it would be a public "set layout"
        return {
          setActivePanelId(panelId: string | undefined) {
            if (panelId === undefined) {
              self.activePanelId = undefined
            } else {
              activate(panelId)
            }
          },
          /**
           * Show one cell at the size of the workspace, or go back; naming a
           * different cell moves the mode. Unmounts every other cell's views
           * rather than hiding them, to stay under the WebGL2 context ceiling
           * (`agent-docs/reference/ARCHITECTURAL_LIMITS.md`).
           */
          toggleMaximizedPanel(panelId: string) {
            if (!self.hasPanel(panelId)) {
              return
            }
            self.maximizedPanelId =
              self.maximizedPanelId === panelId ? undefined : panelId
            if (self.maximizedPanelId !== undefined) {
              self.activePanelId = panelId
            }
          },
          restorePanels() {
            self.maximizedPanelId = undefined
          },
          setActiveTab(panelId: string, tabId: string) {
            apply(setActiveTab(self.tree, panelId, tabId))
            activate(panelId)
          },
          renameTab(tabId: string, title: string | undefined) {
            apply(renameTab(self.tree, tabId, title))
          },
          /** Split a grid cell; the new cell gets one empty tab. */
          splitPanel(
            panelId: string,
            direction: 'row' | 'column',
            before = false,
          ) {
            const panel = emptyPanel()
            apply(splitPanel(self.tree, panelId, direction, panel, before))
            // a split of a missing cell inserts nothing, and homing falls back
            // on activePanelId
            if (!self.hasPanel(panel.id)) {
              return undefined
            }
            activate(panel.id)
            return panel
          },
          /** Close a grid cell, and every view in its tabs leaves the session. */
          closePanel(panelId: string) {
            const viewIds =
              panels(self.tree)
                .find(p => p.id === panelId)
                ?.tabs.flatMap(t => t.viewIds) ?? []
            apply(removePanel(self.tree, panelId))
            removeSessionViews(viewIds)
          },
          /** "New empty tab": a tab in an existing cell, showing the launcher. */
          addTab(panelId: string, viewIds: string[] = []) {
            if (!self.hasPanel(panelId)) {
              return undefined
            }
            const tab: TabNode = { id: nextId('tab'), viewIds }
            apply(addTab(self.tree, panelId, tab))
            activate(panelId)
            return tab
          },
          /**
           * Close a tab, and its views leave the session. Its cell goes too if
           * that was the last tab and not the workspace's last cell: a tabless
           * cell renders nothing at all.
           */
          closeTab(tabId: string) {
            const found = findTab(self.tree, tabId)
            if (found) {
              apply(
                pruneEmptyPanel(removeTab(self.tree, tabId), found.panel.id),
              )
              removeSessionViews(found.tab.viewIds)
            }
          },
          addViewToTab(tabId: string, viewId: string) {
            apply(addViewToTab(self.tree, tabId, viewId))
          },
          // NO `removeView` here: composed into the session it would replace
          // `session.removeView`, and homing already drops a removed view
          /**
           * A view's own close button: the view leaves the session, and the
           * tab or cell it empties goes with it. `session.removeView` keeps
           * them, for callers that put another view in the same place.
           */
          closeView(viewId: string) {
            const host: LayoutHostSelf = self
            if (host.views && host.removeView) {
              const view = host.views.find(v => v.id === viewId)
              if (view) {
                const ids = host.views.map(v => v.id)
                apply(closeView(home(self.tree, ids), viewId))
                host.removeView(view)
              }
            }
          },
          /** Drop a dragged tab into an existing panel, as a tab. */
          dropTabInPanel(tabId: string, targetPanelId: string, index?: number) {
            const source = dropSource(tabId, targetPanelId)
            if (!source) {
              return
            }
            // a drop on the body of the tab's own cell asks for nothing
            if (source.id === targetPanelId && index === undefined) {
              return
            }
            let next = moveTabToPanel(self.tree, tabId, targetPanelId, index)
            if (source.id !== targetPanelId) {
              next = pruneEmptyPanel(next, source.id)
            }
            apply(next)
            activate(targetPanelId)
          },
          /** Drop a dragged tab on a panel edge: split, and put the tab in the new half. */
          dropTabInNewSplit(
            tabId: string,
            targetPanelId: string,
            direction: 'row' | 'column',
            before: boolean,
          ) {
            const source = dropSource(tabId, targetPanelId)
            if (!source) {
              return undefined
            }
            const panel: PanelNode = {
              id: nextId('panel'),
              size: 1,
              tabs: [],
            }
            let next = splitPanel(
              self.tree,
              targetPanelId,
              direction,
              panel,
              before,
            )
            next = moveTabToPanel(next, tabId, panel.id)
            // a panel's only tab dropped on its own edge collapses the split
            next = pruneEmptyPanel(next, source.id)
            apply(next)
            activate(panel.id)
            return panel.id
          },
          setSizes(branchId: string, sizes: number[]) {
            apply(setSizes(self.tree, branchId, sizes))
          },
          /**
           * Arrange the workspace as a spec states, in the shape a session
           * spec's `layout` takes: a leaf's `views` names views by index into
           * `session.views` or by id. A malformed leaf, an index past the end or
           * an unknown id throws. A view the spec leaves out joins the first
           * cell.
           */
          applyLayoutSpec(spec: LayoutSpecNode) {
            const ids = sessionViewIds(self)
            const resolved = resolveLayoutSpec(spec, ids)
            const tree = treeFromSpec(resolved, nextId)
            apply(ids ? home(tree, ids) : tree)
            self.activePanelId = panels(self.tree)[0]?.id
            return viewIdsInSpec(resolved)
          },
          /**
           * ViewMenu's "move to new tab": the view leaves its tab for a new one.
           */
          moveViewToNewTab(viewId: string) {
            const tab: TabNode = { id: nextId('tab'), viewIds: [viewId] }
            const from = rehomeView(viewId, (tree, at) =>
              addTab(tree, at.panel.id, tab),
            )
            if (!from) {
              return undefined
            }
            activate(from.panel.id)
            return tab.id
          },
          /**
           * ViewMenu's "move to split": the view moves to a new cell to the
           * right (`row`) or below (`column`) of its current cell.
           */
          moveViewToSplit(viewId: string, direction: 'row' | 'column') {
            const tabId = nextId('tab')
            const panel: PanelNode = {
              id: nextId('panel'),
              size: 1,
              tabs: [{ id: tabId, viewIds: [viewId] }],
              activeTabId: tabId,
            }
            const from = rehomeView(viewId, (tree, at) =>
              splitPanel(tree, at.panel.id, direction, panel),
            )
            if (!from) {
              return undefined
            }
            activate(panel.id)
            return panel.id
          },
          /**
           * ViewMenu's "move to tab": the view joins an existing tab, which
           * becomes the one shown.
           */
          moveViewToTab(viewId: string, tabId: string) {
            const target = findTab(self.tree, tabId)
            if (!target || target.tab.viewIds.includes(viewId)) {
              return
            }
            const from = rehomeView(viewId, tree =>
              addViewToTab(tree, tabId, viewId),
            )
            const landed = findTab(self.tree, tabId)
            if (from && landed) {
              apply(setActiveTab(self.tree, landed.panel.id, tabId))
              activate(landed.panel.id)
            }
          },
          homeUnassignedViews(viewIds: string[]) {
            apply(home(self.tree, viewIds))
          },
        }
      })
      // a separate block so these reach the actions they wrap through `self`,
      // where a later override still gets called
      .actions(self => ({
        /**
         * Move one view to a new tab or a split beside its cell, keeping the
         * rest of the arrangement. PUBLIC API: protein3d and msaview call it
         * with the move alone. The second argument is an old plugin signature;
         * the session's own views are read instead.
         */
        setPendingMove(move: PendingMove | undefined, _allViewIds?: string[]) {
          const ids = sessionViewIds(self)
          if (!move || !ids?.includes(move.viewId)) {
            return
          }
          if (ids.length === 1) {
            self.homeUnassignedViews(ids)
          } else if (move.type === 'newTab') {
            self.moveViewToNewTab(move.viewId)
          } else {
            self.moveViewToSplit(move.viewId, 'row')
          }
        },
        /**
         * Re-arrange the whole workspace, one view per cell, in one of four
         * shapes, in `session.views` order.
         */
        tileViews(mode: TileMode) {
          self.applyLayoutSpec(tileLayoutSpec(sessionViewIds(self) ?? [], mode))
        },
        /**
         * #action
         * Arrange the session's views into panels: `applyLayoutSpec`, then
         * `session.views` ordered to the spec's top-to-bottom order, which tabs
         * read their order from. Leaves take view ids or indexes into
         * `session.views`; a layout that seats no view throws rather than
         * leaving a blank tab. A session spec's `layout` and an agent's live
         * re-layout both call it.
         */
        layoutViews(spec: LayoutSpecNode) {
          const host: LayoutHostSelf = self
          if (!host.orderViews) {
            throw new Error(
              'This session has no view list to arrange: layoutViews needs a host composed with MultipleViewsSessionMixin',
            )
          }
          const seated = viewIdsInSpec(
            resolveLayoutSpec(spec, sessionViewIds(self)),
          )
          if (seated.length === 0) {
            throw new Error(
              'The layout seats no views: a leaf names its views with "views" (view ids, or indexes into session.views) and a container nests "children"',
            )
          }
          const ids = self.applyLayoutSpec(spec)
          host.orderViews(ids)
          return ids
        },
      }))
      .actions(self => ({
        /**
         * #action
         * Arrange the session as a `layout` written in a session spec's shape
         * states, as a config's `defaultSession` may. `viewIds[i]` is what the
         * document's i-th view was given for ids; one that did not open is left
         * out of the arrangement.
         */
        arrangeAuthoredLayout(layout: LayoutSpecNode, viewIds: string[][]) {
          const open = new Set(sessionViewIds(self))
          arrangeAuthoredLayout(
            self,
            layout,
            viewIds.map(ids => ids.filter(id => open.has(id))),
          )
        },
        afterAttach() {
          addDisposer(
            self,
            autorun(
              function homeUnassignedViewsAutorun() {
                const host: LayoutHostSelf = self
                if (host.views) {
                  self.homeUnassignedViews(host.views.map(v => v.id))
                }
              },
              { name: 'HomeUnassignedViews' },
            ),
          )
        },
      }))
      // A session saved with workspaces off showed its views stacked whatever
      // layout it carried, so it opens as one cell holding them all
      .preProcessSnapshot(snap => {
        if (
          (snap as { useWorkspaces?: unknown } | undefined)?.useWorkspaces !==
          false
        ) {
          return snap
        }
        const { layout, activePanelId, maximizedPanelId, ...rest } = snap
        return rest
      })
  )
}

export type WorkspaceLayoutMixinType = ReturnType<typeof WorkspaceLayoutMixin>
export interface WorkspaceLayout extends Instance<WorkspaceLayoutMixinType> {}
