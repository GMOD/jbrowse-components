import { clusterData, toNewick } from '@gmod/hclust'
import { isAbortException } from '@jbrowse/core/util'

import { renameNewickLeaves } from '../tree/newick.ts'
import { gpuDistanceMatrix } from './gpuDistanceMatrix.ts'

import type { ClusterNode, ClusterProgress } from '@gmod/hclust'
import type { RpcStatus, StatusCallback } from '@jbrowse/core/util'

// One matrix row. Both halves of the clustering path read it and they read it
// differently — hclust indexes it, the R-script and TSV serializers iterate it —
// so the contract is the intersection rather than whichever half a caller
// happened to be written against. `number[]` and every TypedArray satisfy both;
// a bare generator does not, and it could not have been handed to hclust anyway.
export type NumericRow = ArrayLike<number> & Iterable<number>

// A Map, not a Record, because the row order IS the contract: `order` comes back
// as indices into it and every caller maps those straight into its own row
// list. A plain object cannot carry that — it hoists integer-like keys ahead of
// the rest, so rows named "1", "2", "10" (numbered bigWigs, numeric VCF sample
// IDs, a numeric partition field) arrived at the clusterer in numeric order and
// the indices it returned pointed at the wrong rows. What made that expensive
// to notice is that it fails twice over: the rows reorder to the wrong
// identities, and the tree's leaf names then disagree with them, so
// `treeDescribesRows` refuses to draw the dendrogram that would have shown it.
export type ClusterMatrix = Map<string, NumericRow>

/**
 * Fewest rows a hierarchical clustering can be asked for. One row has no
 * neighbour to merge with, so there is no tree and no order to return; the
 * dendrogram is then either absent or a single leaf drawn over a row that was
 * never moved.
 *
 * The refusal lives at the one point all four RPCs pass through; the menu
 * rows, dialog gates and `ready()` predicates upstream keep the user from
 * reaching it rather than being the only thing that does.
 */
export const MIN_CLUSTER_ROWS = 2

function holdsValue(row: NumericRow) {
  for (const value of row) {
    if (value) {
      return true
    }
  }
  return false
}

/**
 * The tail every clustering RPC shares: hand a name→values matrix to hclust,
 * forward its progress onto the status channel, and return the row `order` plus
 * the tree as newick. What differs between the multi-sample-variant, multi-wiggle
 * and multi-row-feature RPCs is only how the matrix is built.
 *
 * At population-panel sizes the run is the sample-by-sample distance build, so
 * that goes to a WebGPU kernel first and hclust gets the matrix; below the work
 * gate, without a device, or if the dispatch fails or reads back wrong, hclust
 * builds it itself. `gpuDistanceMatrix.ts` has the numbers.
 *
 * `order` is indices into the matrix's key order, which is what
 * `clusteredCladeLayout` maps back through — so a caller must build `data` in
 * its own row order. A Map because that is the only container that keeps it: see
 * `ClusterMatrix` for what a plain object does to rows named "1", "2", "10".
 *
 * Leaf names arrive here as arbitrary strings from somebody's data file, so
 * they have to be escaped before they go into a newick string. `toNewick` owns
 * that (@gmod/hclust 4.0.3 on), and quoting here as well would be worse than
 * quoting on neither.
 *
 * `partition` names the rows of each band, and each band clusters apart: the
 * tree is one forest whose root joins the band trees at the tallest one's
 * height, a one-row band a bare leaf, and `order` their leaves in turn.
 */
export async function clusterMatrix({
  data,
  partition,
  statusCallback,
  signal,
}: {
  data: ClusterMatrix
  partition?: readonly (readonly string[])[]
  statusCallback?: StatusCallback
  signal?: AbortSignal
}) {
  if (data.size < MIN_CLUSTER_ROWS) {
    throw new Error(
      `Clustering needs at least ${MIN_CLUSTER_ROWS} rows, got ${data.size}`,
    )
  }
  if (![...data.values()].some(holdsValue)) {
    throw new Error('Nothing in this region tells the rows apart')
  }
  const slices = partition ? sliceMatrix(data, partition) : [data]
  if (slices.length === 1) {
    const { order, tree } = await clusterRows(data, statusCallback, signal)
    return withNamedLeaves(data, { order, tree: toNewick(tree) })
  }
  const index = new Map([...data.keys()].map((name, i) => [name, i]))
  const order: number[] = []
  const trees: ClusterNode[] = []
  for (const [i, slice] of slices.entries()) {
    const names = [...slice.keys()]
    if (slice.size < MIN_CLUSTER_ROWS) {
      trees.push({ name: names[0]!, height: 0 })
      order.push(index.get(names[0]!)!)
    } else {
      const run = await clusterRows(
        slice,
        statusCallback,
        signal,
        `Band ${i + 1} of ${slices.length}: `,
      )
      trees.push(run.tree)
      for (const j of run.order) {
        order.push(index.get(names[j]!)!)
      }
    }
  }
  return withNamedLeaves(data, {
    order,
    tree: toNewick({
      name: '',
      height: Math.max(...trees.map(tree => tree.height)),
      children: trees,
    }),
  })
}

// hclust takes parallel arrays, so the map is walked once into both rather
// than spread twice. This is the only place the two are ever separated.
async function clusterRows(
  data: ClusterMatrix,
  statusCallback: StatusCallback | undefined,
  signal: AbortSignal | undefined,
  prefix = '',
) {
  const rows: NumericRow[] = []
  const sampleLabels: string[] = []
  for (const [name, row] of data) {
    sampleLabels.push(name)
    rows.push(row)
  }
  let distances: Float32Array | undefined
  try {
    statusCallback?.(`${prefix}Computing distance matrix`)
    distances = (await gpuDistanceMatrix(rows, signal)) ?? undefined
  } catch (e) {
    if (isAbortException(e)) {
      throw e
    }
    console.warn('GPU distance matrix failed, falling back to hclust', e)
  }
  const common = {
    sampleLabels,
    onProgress: (p: ClusterProgress) => {
      statusCallback?.(
        clusterProgressStatus({ ...p, message: prefix + p.message }),
      )
    },
    signal,
  }
  return distances
    ? clusterData({ distances, ...common })
    : clusterData({ data: rows, ...common })
}

/**
 * The matrix split into one matrix per band, each in the band's order, the
 * bands in `partition`'s. A row no band names fails the run rather than
 * dropping out of it.
 */
function sliceMatrix(
  data: ClusterMatrix,
  partition: readonly (readonly string[])[],
) {
  const slices = partition.flatMap(names => {
    const slice: ClusterMatrix = new Map()
    for (const name of names) {
      const row = data.get(name)
      if (row) {
        slice.set(name, row)
      }
    }
    return slice.size ? [slice] : []
  })
  const sliced = slices.reduce((sum, slice) => sum + slice.size, 0)
  if (sliced !== data.size) {
    throw new Error(
      `Clustering by band needs every row in one band: ${data.size} rows, ${sliced} in bands`,
    )
  }
  return slices
}

// hclust writes a row named `''` bare, which parses back as a leaf with no
// name; the multi-row display's no-value row is that row.
function withNamedLeaves(
  data: ClusterMatrix,
  run: { order: number[]; tree: string },
) {
  return data.has('')
    ? { ...run, tree: renameNewickLeaves(run.tree, name => name ?? '') }
    : run
}

/**
 * Replace every NaN with its column's mean across the rows that have a value,
 * so a missing value contributes nothing to that column's term in the
 * distance, which hclust needs since it rejects non-finite input. This is the
 * standard treatment of a no-call in genotype PCA / GRM work, and a score
 * column no feature covered gets the same. A column with no values at all
 * imputes to 0, i.e. drops out entirely.
 */
export function imputeMissingToSiteMean(rows: Map<string, Float32Array>) {
  const arrays = [...rows.values()]
  const numRows = arrays.length
  const numSites = arrays[0]?.length ?? 0
  if (numRows === 0 || numSites === 0) {
    return rows
  }
  const sums = new Float64Array(numSites)
  const counts = new Uint32Array(numSites)
  for (let r = 0; r < numRows; r++) {
    const row = arrays[r]!
    for (let s = 0; s < numSites; s++) {
      const v = row[s]!
      if (!Number.isNaN(v)) {
        sums[s] = sums[s]! + v
        counts[s] = counts[s]! + 1
      }
    }
  }
  const means = new Float32Array(numSites)
  for (let s = 0; s < numSites; s++) {
    const count = counts[s]!
    means[s] = count === 0 ? 0 : sums[s]! / count
  }
  for (let r = 0; r < numRows; r++) {
    const row = arrays[r]!
    for (let s = 0; s < numSites; s++) {
      if (Number.isNaN(row[s]!)) {
        row[s] = means[s]!
      }
    }
  }
  return rows
}

/**
 * Maps an hclust progress report onto the RPC status channel, giving each phase
 * half the bar: the distance matrix spans 0-50% and the clustering merge loop
 * 50-100%. Both phases count 0→100% independently upstream, so forwarding their
 * counts raw makes the bar fill, snap back to zero, and fill again. 'init' has
 * no denominator, so it stays a plain (indeterminate) message.
 */
export function clusterProgressStatus({
  phase,
  message,
  current,
  total,
}: ClusterProgress): RpcStatus {
  return phase === 'init'
    ? message
    : {
        message,
        current: phase === 'distance' ? current : total + current,
        total: total * 2,
      }
}
