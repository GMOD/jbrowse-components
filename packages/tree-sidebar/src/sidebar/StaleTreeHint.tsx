import { observer } from 'mobx-react'

import { SidebarHintChip } from './SidebarHintChip.tsx'

import type { TreeSidebarModel } from '../types.ts'

/**
 * Says why the dendrogram isn't there (`staleTreeHint`), so a tree that no
 * longer describes the rows does not silently vanish. Rendered by
 * `TreeSidebar`, so every display with a sidebar gets it without wiring
 * anything up.
 *
 * Deliberately not a disabled control, a modal, or the centered `BlockMsg` the
 * blank-plot hints use: nothing is broken and nothing is lost — the rows are all
 * there, they are simply no longer in the order that was clustered, so the
 * message must not sit over the figure it is describing. Running clustering
 * again, or resetting the row order, brings a tree back.
 *
 * Click-to-dismiss because it does overlap the first row's label. Dismissal is
 * local to the chip — it comes back on remount, since the condition genuinely
 * still holds. That is also why it takes no line above the rows the way the
 * focus chip does: one click puts the label back and changes nothing else, and
 * a line held for a chip the reader dismissed would be a gap with no owner.
 */
export const StaleTreeHint = observer(function StaleTreeHint({
  model,
  top = 0,
}: {
  model: TreeSidebarModel
  // Top of the hint, matching the top of the tree canvas (the display's
  // `rowsTopOffset`), so it sits at the head of the sidebar rather than up in
  // whatever the display reserves above its rows — the variants matrix display's
  // connector zone is user-draggable, so at 0 the hint floated arbitrarily far
  // above the rows it is talking about. Same contract as `RowFocusHint`,
  // its sibling in that gutter.
  top?: number
}) {
  return (
    <SidebarHintChip
      top={top}
      testId="stale_tree_hint"
      hint={model.staleTreeHint}
    />
  )
})
