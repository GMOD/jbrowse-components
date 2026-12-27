import type { RowCompareBy } from '../LinearMarkDisplay/rowCompare.ts'
import type {
  FacetSpec,
  LayerRequest,
  TransformStep,
} from '@jbrowse/core/util/markEncoding'
import type { MatrixScale } from '@jbrowse/wiggle-core/normalize'

// No `byteLimit`: the gate stops an incidental viewport fetch, and clustering
// is asked for by name over a locus the reader chose.
export interface MarkRowMatrixArgs {
  adapterConfig: Record<string, unknown>
  regions: {
    refName: string
    start: number
    end: number
    assemblyName: string
  }[]
  // the matrix keys its rows in this order, which `order` indexes back into
  rows: string[]
  // the display's own request less its region, so the split is the one drawn
  transform: TransformStep[]
  facet: FacetSpec
  bpPerPx: number
  // the mark whose instances fill each row, and what of them
  layer: LayerRequest
  compare: RowCompareBy
  // whether a column no instance covers compares as 0, or as missing, which
  // the run fills with the other rows' mean
  emptyColumnIsZero: boolean
  // a log or symlog y axis, which `y` values are placed up
  scale?: MatrixScale
  hidden?: readonly (string | number)[]
  // the rows of each band, which cluster apart
  partition?: string[][]
  // the adapter options each region's fetch carries, as the display's own
  // does, so the matrix reads the features the plot draws
  regionOpts?: (object | undefined)[]
}

export interface MarkClusterRowsResult {
  order: number[]
  tree: string
}
