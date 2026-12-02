import PaletteIcon from '@mui/icons-material/Palette'

import { openRowArrangementDrawer } from '../rowArrangementDrawer/openRowArrangementDrawer.ts'
import { clusteringMenuItem, resetRowOrderMenuItems } from './treeMenuItems.ts'

import type { ClusteringMenuModel, RowOrderMenuModel } from './treeMenuItems.ts'
import type { MenuItem, NormalMenuItem } from '@jbrowse/core/ui'
import type { IAnyStateTreeNode } from '@jbrowse/mobx-state-tree'

export type RowOrderModel = IAnyStateTreeNode & {
  id: string
} & RowOrderMenuModel &
  ClusteringMenuModel

/**
 * The rows' order, in the one order every row display offers it: "Edit
 * colors/arrangement...", which opens the row arrangement drawer, "Reset row
 * order" once the order is custom, and "Clustering" where the display
 * clusters. `ready` is "has the row list arrived". Spread, don't insert.
 */
export function rowOrderMenuItems(
  model: RowOrderModel,
  {
    ready,
    cluster,
  }: {
    ready: boolean
    cluster?: { runItem: NormalMenuItem; rowCount: number }
  },
): MenuItem[] {
  return [
    {
      label: 'Edit colors/arrangement...',
      icon: PaletteIcon,
      disabled: !ready,
      disabledHelpText: 'Loading rows...',
      onClick: () => {
        openRowArrangementDrawer(model)
      },
    },
    ...resetRowOrderMenuItems(model),
    ...(cluster
      ? [clusteringMenuItem(model, cluster.runItem, cluster.rowCount)]
      : []),
  ]
}
