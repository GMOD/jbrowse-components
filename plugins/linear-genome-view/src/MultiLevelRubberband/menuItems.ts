import { rowLabels } from './rowLabel.ts'

import type { LinearGenomeViewModel } from '../LinearGenomeView/model.ts'
import type { MenuItem } from '@jbrowse/core/ui'

export function multiLevelRowMenuItems(
  views: LinearGenomeViewModel[],
): MenuItem[] {
  return rowLabels(views).map((label, idx) => ({
    label,
    subMenu: views[idx]!.rubberBandMenuItems(),
  }))
}

export function multiLevelRowClickMenuItems(
  views: LinearGenomeViewModel[],
  px: number,
): MenuItem[] {
  return rowLabels(views).flatMap((label, idx) => {
    const view = views[idx]!
    // `pxToBp` throws on a view with no regions, so this must precede it
    if (!view.displayedRegions.length) {
      return []
    }
    return [{ label, subMenu: view.rubberbandClickMenuItems(view.pxToBp(px)) }]
  })
}
