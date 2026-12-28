import { toggleItem, withHint } from '@jbrowse/core/ui/menuItems'
import AccountTreeIcon from '@mui/icons-material/AccountTree'
import RestartAltIcon from '@mui/icons-material/RestartAlt'
import SwapVertIcon from '@mui/icons-material/SwapVert'

import { MIN_CLUSTER_ROWS } from '../clustering/clusterMatrix.ts'
import { describeClusterProvenance } from '../clustering/clusterProvenance.ts'
import { MIN_SEPARATOR_ROW_PX } from '../sidebar/RowSeparatorLines.tsx'

import type { ClusterProvenance } from '../clustering/clusterProvenance.ts'
import type { MenuItem, NormalMenuItem } from '@jbrowse/core/ui'

// The tree toggle's label. Exported because the website's figure recipes name
// it in a click path and must not re-spell it.
const TREE_SIDEBAR_LABEL = 'Show tree'

interface BranchLengthMenuModel {
  showTree: boolean
  showBranchLength: boolean
  treeHasBranchLengths: boolean
  setShowBranchLength: (arg: boolean) => void
}

// Shared "Show tree branch lengths" toggle, there only while a shown tree carries
// merge heights, so it is never a no-op.
function treeBranchLengthMenuItems(self: BranchLengthMenuModel): MenuItem[] {
  return self.showTree && self.treeHasBranchLengths
    ? [
        toggleItem(
          'Show tree branch lengths',
          self.showBranchLength,
          self.setShowBranchLength,
        ),
      ]
    : []
}

interface RowLabelsMenuModel {
  showRowLabels: boolean
  setShowRowLabels: (arg: boolean) => void
}

/**
 * Shared "Show row labels" toggle, one slot and one row on every display with
 * a sidebar, shown whether or not the tree is (`SvgRowLabels` falls back to a
 * `rowColor` stripe below `MIN_TEXT_ROW_HEIGHT` whoever is drawing).
 *
 * The labels draw with or without a tree on every display: `RowLabelsOverlay`
 * is mounted unconditionally and takes a zero offset when no dendrogram is
 * showing, so this toggle always has something to toggle.
 */
export function showRowLabelsMenuItem(self: RowLabelsMenuModel): MenuItem {
  return toggleItem(
    'Show row labels',
    self.showRowLabels,
    self.setShowRowLabels,
    {
      helpText:
        'Below the height a name fits in, the labels become color swatches',
    },
  )
}

interface RowSeparatorsMenuModel {
  showRowSeparators: boolean
  effectiveRowHeight: number
  setShowRowSeparators: (arg: boolean) => void
}

/**
 * Shared "Show row separators" toggle, for the same reason
 * {@link showRowLabelsMenuItem} is shared: the canvas multi-row painting and
 * the multi-wiggle display offer the same row, hint text and
 * `MIN_SEPARATOR_ROW_PX` threshold.
 *
 * Stays clickable below the height the lines draw at — the toggle is a setting,
 * and fewer rows or a taller track bring it back — but says so, rather than
 * silently doing nothing on a dense painting.
 */
export function showRowSeparatorsMenuItem(
  self: RowSeparatorsMenuModel,
): MenuItem {
  return toggleItem(
    withHint(
      'Show row separators',
      self.effectiveRowHeight < MIN_SEPARATOR_ROW_PX
        ? `needs rows ${MIN_SEPARATOR_ROW_PX}px or taller`
        : undefined,
    ),
    self.showRowSeparators,
    self.setShowRowSeparators,
  )
}

interface RowShadeMenuModel {
  showRowShade: boolean
  rowBands: readonly unknown[]
  setShowRowShade: (arg: boolean) => void
}

/** The `rows.axis.shade` toggle, there only while the rows are banded. */
export function showRowShadeMenuItems(self: RowShadeMenuModel): MenuItem[] {
  return self.rowBands.length
    ? [
        toggleItem(
          'Shade every other group',
          self.showRowShade,
          self.setShowRowShade,
        ),
      ]
    : []
}

interface TreeSidebarMenuModel
  extends BranchLengthMenuModel, RowFocusMenuModel {
  rowTree?: string
  setShowTree: (arg: boolean) => void
}

// Shared "Show tree" toggle, there only once there is a tree to show — a
// clustering run's, or the guide phylogeny a MAF adapter supplies.
function showTreeSidebarMenuItems(self: TreeSidebarMenuModel): MenuItem[] {
  return self.rowTree
    ? [toggleItem(TREE_SIDEBAR_LABEL, self.showTree, self.setShowTree)]
    : []
}

/**
 * The tree controls and "Show all rows", as one group every row display opens
 * its "Show" submenu with, so a reader who finds one on one track finds it in
 * the same place on the next. They are visibility settings, and "Show" is
 * where those live; Clustering is the operation.
 *
 * Spread into the submenu rather than returned as one item, so a display with
 * a rendering mode that has no row axis (multi-wiggle's overlays) can leave
 * them out along with its other row-only toggles.
 */
export function treeSidebarShowMenuItems(
  self: TreeSidebarMenuModel,
): MenuItem[] {
  return [
    ...showTreeSidebarMenuItems(self),
    ...treeBranchLengthMenuItems(self),
    ...clearRowFocusMenuItems(self),
  ]
}

interface RowFocusMenuModel {
  rowNarrowingClears: boolean
  showAllRows: () => void
  setScrollTop: (scrollTop: number) => void
}

// "Show all rows", or nothing while "Show all" has nothing to clear — spread,
// don't insert. The same `showAllRows` the track chip and the drawer call.
// Every display that can focus a clade needs this escape hatch and needs it to
// survive the tree: the filter is a set of row names, so it keeps hiding rows
// after a reorder has invalidated the dendrogram whose node-click set it, and
// the tree's own context menu is gone with the tree.
export function clearRowFocusMenuItems(self: RowFocusMenuModel): MenuItem[] {
  return self.rowNarrowingClears
    ? [
        {
          label: 'Show all rows',
          onClick: () => {
            self.showAllRows()
            self.setScrollTop(0)
          },
        },
      ]
    : []
}

export interface RowOrderMenuModel {
  rowArrangementIsCustom: boolean
  resetRowArrangement: () => void
}

// "Reset row order", or nothing when the rows are still in discovered order —
// spread, don't insert.
//
// Gated on `rowArrangementIsCustom` rather than on `rowTree`, and so not in
// the clustering submenu: a clustering run, the arrangement dialog and the
// right-click sort all write the order, only the first leaves a tree, and
// `resetRowArrangement` undoes any of them.
export function resetRowOrderMenuItems(self: RowOrderMenuModel): MenuItem[] {
  return self.rowArrangementIsCustom
    ? [
        {
          label: 'Reset row order',
          icon: RestartAltIcon,
          onClick: () => {
            self.resetRowArrangement()
          },
        },
      ]
    : []
}

/**
 * The right-click "Sort rows by ... here" row: the interactive twin of the
 * declarative `sortRowsBy`. The label names what the display reads at the
 * column (the color painted there, the score, the base, the genotype) and
 * `onClick` is the display's own sort; what is shared is the gate and its
 * wording. Disabled rather than dropped below two rows, and says so — the rows
 * are discovered from loaded data on two of these displays, so a track panned
 * off its features is an ordinary state, not a defensive branch.
 */
export function sortRowsHereMenuItem({
  label,
  rowCount,
  onClick,
}: {
  label: string
  // `arrangedRows.length`: the list the sort orders, unfiltered by the
  // subtree, so a clade focused to one row still has rows to sort
  rowCount: number
  onClick: () => void
}): NormalMenuItem {
  return {
    label,
    icon: SwapVertIcon,
    disabled: rowCount < 2,
    disabledHelpText: 'Needs at least two rows to sort',
    onClick,
  }
}

interface ClusterProvenanceMenuModel {
  rowTreeProvenance?: ClusterProvenance
}

// "Clustered on <locus>", or nothing when the tree was supplied rather than
// computed (maf's `.nh`) — spread, don't insert. The only place the locus
// shows; nothing draws it over the track.
//
// Disabled because it is a fact and not an action; `disabledHelpText` carries
// the full sentence (`describeClusterProvenance`) that the label abbreviates.
export function clusterProvenanceMenuItems(
  self: ClusterProvenanceMenuModel,
): MenuItem[] {
  const provenance = self.rowTreeProvenance
  return provenance
    ? [
        {
          label: describeClusterProvenance(provenance),
          disabled: true,
          disabledHelpText:
            'Clustering reads only the region in view, so this tree describes that region and not the whole track',
          onClick: () => {},
        },
      ]
    : []
}

export interface ClusteringMenuModel extends ClusterProvenanceMenuModel {}

// A run row the display has already disabled passes through with its own text:
// the reason it states is the more specific one — rows still loading, a
// rendering type with no row axis — and both of those also read as "fewer than
// two rows" from here.
function withRowCountGate(runItem: NormalMenuItem, rowCount: number) {
  return runItem.disabled
    ? runItem
    : {
        ...runItem,
        disabled: rowCount < MIN_CLUSTER_ROWS,
        disabledHelpText: 'Needs at least two rows to cluster',
      }
}

// One "Clustering" submenu shape for every display that clusters its rows. Each
// display's own run item differs — it names what is being clustered — so it's
// passed in; what follows a run (the provenance) is identical and lives here, so
// the four menus can't drift into four layouts for one concept.
//
// The tree-display toggles are deliberately NOT here: they are visibility
// settings and sit in "Show" with the rest (`treeSidebarShowMenuItems`).
// Nor is undoing a run, which is `resetRowOrderMenuItems`, top-level.
//
// `rowCount` is the list the run would cluster, and the run row's "needs at
// least two rows" gate comes from here — the way `sortRowsHereMenuItem` owns
// its own. It is one rule and the four displays each spelled it, one of them
// admitting a single row. Required rather than optional so a fifth display
// cannot quietly go without it; a display with a reason of its own states that
// one on the row it passes in and keeps it (`withRowCountGate`).
export function clusteringMenuItem(
  self: ClusteringMenuModel,
  runItem: NormalMenuItem,
  rowCount: number,
): MenuItem {
  return {
    label: 'Clustering',
    icon: AccountTreeIcon,
    type: 'subMenu',
    subMenu: [
      withRowCountGate(runItem, rowCount),
      ...clusterProvenanceMenuItems(self),
    ],
  }
}
