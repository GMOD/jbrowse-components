import type { VariantRowsField } from './constants.ts'
import type { ProcessedSource } from './types.ts'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'
import type { ClusterRunModel } from '@jbrowse/tree-sidebar'

export interface ReducedModel
  extends IStateTreeNode, ClusterRunModel<{ name: string }> {
  // The rows the display is showing, at the mode's granularity and narrowed to
  // the focus: what both clustering paths cluster, so a re-run inside a
  // focused clade resolves that clade rather than the whole cohort.
  shownRows: ProcessedSource[]
  // The display filter's site fields, so both clustering entry points forward
  // the display's own rather than restating "off" defaults of their own.
  siteFilter: FieldPredicate[]
  filters: FieldPredicate[]
  adapterConfig: Record<string, unknown>
  rowsField: VariantRowsField
  samplePloidy?: Readonly<Record<string, number>>
  // Whether the fetched inputs have landed and two or more rows are on screen.
  // Haplotype rows need `samplePloidy`, which rides with `cellData`: run before
  // it, the matrix is sample-level and its tree's leaves ("HG001") never match
  // the rows ("HG001 HP1").
  autoClusterReady: boolean
  // The clustered rows by band, which cluster apart; undefined unbanded.
  clusterPartition?: string[][]
}
