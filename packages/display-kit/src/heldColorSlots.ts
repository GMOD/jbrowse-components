import { heldSlotsOf } from '@jbrowse/core/util/categoricalField'
import { isSessionModel } from '@jbrowse/core/util/types'
import { findParent, getRoot, isStateTreeNode } from '@jbrowse/mobx-state-tree'

import type { HeldSlots } from '@jbrowse/core/ui/colors'
import type { ColorEncoding } from '@jbrowse/core/util/markEncoding'

/**
 * The slots a categorical color deals its values into (ADR-205), kept by the
 * session and shared by every track coloring by the same field, domain,
 * range and scheme, so a gene symbol paints one color down every panel and a color
 * edit deals afresh. `palette` is what a display deals over in place of the
 * wide palette where the encoding names no range; a slot is an index into the
 * colors dealt over, so displays share slots only over the same ones.
 * Undefined under any other scale.
 */
export function heldColorSlots(
  node: object,
  encoding: ColorEncoding | undefined,
  palette: readonly string[] = [],
): HeldSlots | undefined {
  if (typeof encoding !== 'object' || encoding.scale !== 'ordinal') {
    return undefined
  }
  const owner =
    isStateTreeNode(node) && !isSessionModel(node)
      ? (findParent(node, isSessionModel) ?? getRoot<object>(node))
      : node
  const { field, domain = [], range = palette, scheme } = encoding
  return heldSlotsOf(owner, JSON.stringify([field, domain, range, scheme]))
}
