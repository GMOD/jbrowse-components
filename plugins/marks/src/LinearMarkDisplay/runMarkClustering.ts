import { makeAbortError } from '@jbrowse/core/util/aborting'
import {
  applyClusterRun,
  clusterProvenanceFromRegions,
} from '@jbrowse/tree-sidebar'
import { matrixScale } from '@jbrowse/wiggle-core/normalize'

import { hiddenEntriesOf } from './keyHides.ts'

import type { MarkRowMatrixArgs } from '../MarkRowsRPC/rpcTypes.ts'
import type { ColorSource } from './markColor.ts'
import type { RowCompare } from './rowCompare.ts'
import type { Region, RpcStatus } from '@jbrowse/core/util'
import type {
  FacetSpec,
  LayerRequest,
  TransformStep,
} from '@jbrowse/core/util/markEncoding'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'
import type {
  ClusterRunModel,
  Row,
  RpcMethodCaller,
} from '@jbrowse/tree-sidebar'
import type { ScaleType } from '@jbrowse/wiggle-core'

export interface MarkClusterModel extends ClusterRunModel<Row> {
  shownRows: Row[]
  adapterConfig: Record<string, unknown>
  rowsField: string
  rowCompare: RowCompare | undefined
  rowCompareLabel: string
  emptyColumnIsZero: boolean
  clusterPartition: string[][] | undefined
  layerRequests: LayerRequest[]
  markColors: ColorSource[]
  host: { width: number }
  scaleType: ScaleType
  domain: [number, number] | undefined
  symlogConstant: number
  plotRequest: () => { transform: TransformStep[]; facet?: FacetSpec }
  adapterOptions: object | undefined
  resolveAdapterOptions: (
    options: object,
    region: Region,
    signal?: AbortSignal,
  ) => Promise<object | undefined>
}

export interface MarkClusterDialogModel
  extends IStateTreeNode, MarkClusterModel {
  autoClusterReady: boolean
}

/**
 * The matrix request: the display's own split, steps and adapter options over
 * `regions`, and the mark `rowCompare` names with what it compares, less the
 * categories its key hides, one matrix row per row clustered. The regions
 * share the view's width in columns, since a declared `clusterRegion` can be
 * far narrower or wider than the view.
 */
export async function markRowMatrixArgs(
  model: MarkClusterModel,
  regions: Region[],
  signal: AbortSignal,
): Promise<MarkRowMatrixArgs> {
  const { transform, facet } = model.plotRequest()
  const options = model.adapterOptions
  const { rowCompare } = model
  const layer = rowCompare && model.layerRequests[rowCompare.mark]
  if (!facet || !layer) {
    throw new Error(
      'Clustering compares the rows of a bar, point, line, rule or rect mark, and none draws at this zoom',
    )
  }
  const span = regions.reduce((sum, r) => sum + (r.end - r.start), 0)
  return {
    adapterConfig: model.adapterConfig,
    regions,
    rows: model.shownRows.map(row => row.name),
    transform,
    facet,
    bpPerPx: span / (model.host.width || 1),
    layer,
    compare: rowCompare.by,
    emptyColumnIsZero: model.emptyColumnIsZero,
    scale: rowCompare.by === 'y' ? matrixScale(model) : undefined,
    hidden: hiddenEntriesOf(model.markColors[rowCompare.mark]),
    ...(model.clusterPartition ? { partition: model.clusterPartition } : {}),
    ...(options
      ? {
          regionOpts: await Promise.all(
            regions.map(region =>
              model.resolveAdapterOptions(options, region, signal),
            ),
          ),
        }
      : {}),
  }
}

export async function runMarkClustering({
  model,
  regions,
  rpcManager,
  sessionId,
  signal,
  statusCallback,
  declared,
}: {
  model: MarkClusterModel
  regions: Region[]
  rpcManager: RpcMethodCaller<'MarkClusterRows'>
  sessionId: string
  signal: AbortSignal
  statusCallback: (status: RpcStatus) => void
  declared?: boolean
}) {
  const { shownRows: rows, rowsField } = model
  const args = await markRowMatrixArgs(model, regions, signal)
  await applyClusterRun({
    model,
    rows,
    declared,
    provenance: clusterProvenanceFromRegions(regions, [
      { name: 'rows', value: rowsField },
      args.compare === 'y'
        ? { name: 'y', value: String(args.layer.encoding.y ?? '') }
        : { name: 'compared on', value: model.rowCompareLabel },
      ...(args.scale ? [{ name: 'scale', value: model.scaleType }] : []),
    ]),
    matrix: async () => {
      const result = await rpcManager.call(sessionId, 'MarkClusterRows', {
        ...args,
        signal,
        statusCallback,
      })
      // The sort and tree name the values of the field the run started on
      if (model.rowsField !== rowsField) {
        throw makeAbortError()
      }
      return result
    },
  })
}
