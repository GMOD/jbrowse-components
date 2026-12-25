import { amendStep } from '@jbrowse/core/util/TimeTraveller'

import { placedRows } from '../rows/arrangeRows.ts'
import { rotateClusterRun } from './rotateClusterRun.ts'

import type { RowAlias } from '../rows/arrangeRows.ts'
import type { ClusterProvenance } from './clusterProvenance.ts'

export interface ClusterRunModel<S extends { name: string }> {
  arrangedRows: S[]
  rowSort: string[]
  rowAlias: RowAlias | undefined
  setRowOrder: (
    rows: S[],
    run?: { tree?: string; provenance?: ClusterProvenance },
  ) => void
}

/**
 * Run a clustering matrix over `rows` and land the layout and tree together.
 * The row lists are read before the run, so a filter change while the worker
 * is busy cannot pair the order it hands back with a different row list.
 *
 * The run composes with the config `sort` rather than overwriting it:
 * `rotateClusterRun` turns the dendrogram towards the declared order and reads
 * the row order back off it, so a sort-seeded track keeps its leading rows as
 * early as the topology allows and still draws the tree. A sort written against
 * samples leads with their haplotype rows (`placedRows`).
 *
 * A `declared` run's order joins the undo step before it
 * (`ClusterRunArgs.declared`).
 */
export async function applyClusterRun<S extends { name: string }>({
  model,
  rows,
  provenance,
  declared,
  matrix,
}: {
  model: ClusterRunModel<S>
  rows: S[]
  provenance: ClusterProvenance
  declared?: boolean
  matrix: () => Promise<{ order: number[]; tree?: string }>
}) {
  const { arrangedRows, rowAlias, rowSort } = model
  const { order, tree } = rotateClusterRun({
    rows,
    domain: placedRows(rows, rowSort, rowAlias),
    ...(await matrix()),
  })
  const write = () => {
    model.setRowOrder(clusteredCladeLayout({ rows, arrangedRows, order }), {
      tree,
      provenance,
    })
  }
  if (declared) {
    amendStep(model, write)
  } else {
    write()
  }
}

// An order that skipped or repeated a row would drop or double it, silently and
// with a dendrogram that still draws. `order` is 0-based.
function assertCoversRows(order: number[], length: number) {
  const seen = new Set(order.filter(idx => idx >= 0 && idx < length))
  if (seen.size !== length || order.length !== length) {
    throw new Error(
      `Invalid clustering order: ${order.length} entries naming ${seen.size} of ${length} rows`,
    )
  }
}

/**
 * A clustering run's `order` turned into the display's next row order.
 *
 * `rows` is the row set the run CLUSTERED, and it is what the order indexes:
 * the same array whose names went to the worker. Under an active row focus
 * that is the focused clade, so a run resolves the structure WITHIN it rather
 * than handing back the whole-cohort tree — both the more useful answer and the
 * only one `computeClusterHierarchy` will draw, since it refuses a tree whose
 * leaves are not exactly the drawn rows in order (per band, under bands).
 *
 * **Undecorated rows, not `drawnRows`.** Every display decorates on the
 * way to the painting — multi-wiggle synthesizes a palette, the multi-row
 * feature display tags `rows.groups` groups — and
 * the arrangement holds whatever it is handed, which is meant to be only what
 * the user chose. `arrangedRows` narrowed by the focus is the list.
 *
 * The rows the focus is hiding are re-appended rather than dropped:
 * `rows.sort` records every row's position, so losing them here would erase
 * them for good the moment the focus is cleared. They land after
 * the clustered block, which is a no-op with no focus active.
 */
export function clusteredCladeLayout<S extends { name: string }>({
  rows,
  arrangedRows,
  order,
}: {
  rows: readonly S[]
  arrangedRows: readonly S[]
  order: number[]
}): S[] {
  assertCoversRows(order, rows.length)
  const clustered = order.map(idx => rows[idx]!)
  const clusteredNames = new Set(clustered.map(s => s.name))
  return [
    ...clustered,
    ...arrangedRows.filter(s => !clusteredNames.has(s.name)),
  ]
}
