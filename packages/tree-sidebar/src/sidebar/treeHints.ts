import { listedNames } from '../rows/narrowRows.ts'
import { leafNames } from '../tree/newick.ts'

import type { NewickNode } from '@gmod/newick'

/** A `SidebarHintChip`'s line, and what its tooltip adds. */
export interface SidebarHint {
  text: string
  title: string
}

/** A clustering run's tree over rows it did not cluster. */
export const STALE_RUN_HINT = {
  text: 'Tree hidden — rows changed since clustering',
  title:
    'Re-run clustering, or reset the row order, to bring the tree back. Click to dismiss.',
}

/** A tree with no clade of exactly the rows of `hidden` of its bands. */
export function bandedTreeHint(
  hidden: number,
  bands: number,
  supplied: boolean,
) {
  const text = `Tree hidden for ${hidden} of ${bands} bands`
  return supplied
    ? {
        text,
        title:
          'A band draws the clade of the tree holding exactly its rows, and these have none. Click to dismiss.',
      }
    : {
        text: `${text} — re-run clustering`,
        title:
          'Re-run clustering to draw a tree in each band, or reset the row order. Click to dismiss.',
      }
}

/** A supplied tree under an order no rotation of it lists. */
export function splitTreeHint(noun: 'row' | 'lane') {
  return {
    text: `Tree hidden — the ${noun} order splits its clades`,
    title: `Undo the reorder, or keep each clade's ${noun}s together, to bring the tree back. Click to dismiss.`,
  }
}

/** A supplied tree whose leaves are not `rows`, one each. */
export function unmatchedTreeHint(
  tree: NewickNode,
  rows: readonly { name: string }[],
) {
  const leaves = new Set(leafNames(tree))
  const missing = rows.map(row => row.name).filter(name => !leaves.has(name))
  return {
    text: 'Tree hidden — its leaves do not match the rows',
    title: `${
      missing.length > 0
        ? `The tree has no leaf for ${listedNames(missing)}`
        : 'Two leaves of the tree name one row'
    }. Click to dismiss.`,
  }
}
