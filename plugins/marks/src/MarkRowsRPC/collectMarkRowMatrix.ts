import { getFeatureAdapterOrThrow } from '@jbrowse/core/data_adapters/getFeatureAdapter'
import { createStatusFanOut, updateStatus } from '@jbrowse/core/util'
import { selectRows } from '@jbrowse/core/util/featureTable'
import { layerTables } from '@jbrowse/core/util/featureTransforms'
import { encodeFeatures } from '@jbrowse/core/util/markEncoding'
import {
  binSpan,
  columnMeans,
  columnSegments,
} from '@jbrowse/tree-sidebar/binColumns'
import { toAxisSpace } from '@jbrowse/wiggle-core/normalize'

import { shownByKey } from '../LinearMarkDisplay/keyHides.ts'
import {
  MAX_CATEGORICAL_VALUES,
  categoryColumnWidth,
  coverSpan,
  markGaps,
} from './oneHotColumns.ts'

import type { MarkRowMatrixArgs } from './rpcTypes.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { RpcCallContext } from '@jbrowse/core/rpc/RpcRegistry'
import type {
  EncodedChannels,
  FacetSection,
} from '@jbrowse/core/util/markEncoding'
import type { MatrixScale } from '@jbrowse/wiggle-core/normalize'

/** Where each split row's matrix row starts in the flat matrix, -1 for none asked. */
function rowOffsets(
  sections: readonly FacetSection[],
  matrixRowOf: ReadonlyMap<string, number>,
  stride: number,
) {
  const last = sections.at(-1)
  const offsets = new Int32Array(last ? last.firstRow + last.rowCount : 0)
  offsets.fill(-1)
  for (const { key, firstRow, rowCount } of sections) {
    const r = matrixRowOf.get(key)
    if (r !== undefined) {
      offsets.fill(r * stride, firstRow, firstRow + rowCount)
    }
  }
  return offsets
}

interface EncodedRegion {
  encoded: EncodedChannels
  sections: readonly FacetSection[]
}

// Each instance's number binned into its row's columns by `binSpan`, the
// rule the quantitative display clusters by; a value no number is skipped.
function valueMatrix(
  regions: MarkRowMatrixArgs['regions'],
  bpPerPx: number,
  rows: readonly string[],
  encodedRegions: readonly EncodedRegion[],
  lane: 'y' | 'colorValue',
  empty: number,
  scale: MatrixScale | undefined,
) {
  const { segments, width } = columnSegments(regions, bpPerPx)
  const matrixRowOf = new Map(rows.map((name, r) => [name, r]))
  const sums = new Float64Array(rows.length * width)
  const counts = new Int32Array(rows.length * width)
  for (const [regionIndex, { encoded, sections }] of encodedRegions.entries()) {
    const { x, x2, row, count } = encoded
    const values = encoded[lane]
    const offsets = rowOffsets(sections, matrixRowOf, width)
    const segment = segments[regionIndex]!
    for (let i = 0; i < count; i++) {
      const offset = offsets[row![i]!] ?? -1
      const v = values![i]!
      if (offset !== -1 && !Number.isNaN(v)) {
        binSpan(sums, counts, offset, segment, x[i]!, x2[i]!, v)
      }
    }
  }
  return new Map(
    rows.map((name, r) => {
      const row = new Float32Array(width)
      columnMeans(sums, counts, r * width, row, empty)
      if (scale) {
        toAxisSpace(row, scale)
      }
      return [name, row]
    }),
  )
}

// Each instance's category one-hot over the columns it covers, the last
// covering winning, and a gap channel where none does; presence alone where
// the color paints no category or past `MAX_CATEGORICAL_VALUES` of them.
function categoryMatrix(
  regions: MarkRowMatrixArgs['regions'],
  bpPerPx: number,
  rows: readonly string[],
  encodedRegions: readonly EncodedRegion[],
) {
  const slotOf = new Map<string, number>()
  for (const { encoded } of encodedRegions) {
    const { scale } = encoded
    if (encoded.colorKey && scale && 'entries' in scale) {
      for (const { value } of scale.entries) {
        if (!slotOf.has(value)) {
          slotOf.set(value, slotOf.size)
        }
      }
    }
  }
  const categorical = slotOf.size > 0 && slotOf.size <= MAX_CATEGORICAL_VALUES
  const channels = categorical ? slotOf.size + 1 : 1
  const { segments, width } = columnSegments(
    regions,
    categoryColumnWidth(regions, bpPerPx, channels),
  )
  const stride = width * channels
  const matrixRowOf = new Map(rows.map((name, r) => [name, r]))
  const matrix = new Float32Array(rows.length * stride)
  for (const [regionIndex, { encoded, sections }] of encodedRegions.entries()) {
    const { x, x2, row, count, colorKey, scale } = encoded
    const slots =
      categorical && colorKey && scale && 'entries' in scale
        ? scale.entries.map(e => slotOf.get(e.value)!)
        : undefined
    const offsets = rowOffsets(sections, matrixRowOf, stride)
    const segment = segments[regionIndex]!
    for (let i = 0; i < count; i++) {
      const offset = offsets[row![i]!] ?? -1
      if (offset !== -1) {
        const slot = slots ? slots[colorKey![i]!]! : 0
        coverSpan(matrix, offset, channels, segment, x[i]!, x2[i]!, slot)
      }
    }
  }
  return new Map(
    rows.map((name, r) => {
      if (categorical) {
        markGaps(matrix, r * stride, width, channels)
      }
      return [name, matrix.slice(r * stride, (r + 1) * stride)]
    }),
  )
}

/**
 * The matrix over `rows`: each region fetched and split as the display
 * fetches it and the one mark encoded, each row's columns filled by what
 * `compare` says the rows compare on.
 */
export async function collectMarkRowMatrix({
  pluginManager,
  args,
}: {
  pluginManager: PluginManager
  args: MarkRowMatrixArgs & RpcCallContext
}) {
  const {
    regions,
    rows,
    transform,
    facet,
    bpPerPx,
    layer,
    compare,
    scale,
    hidden = [],
    regionOpts,
    signal,
    statusCallback,
  } = args
  const { jexl } = pluginManager
  const dataAdapter = await getFeatureAdapterOrThrow({ ...args, pluginManager })
  const slot = createStatusFanOut(statusCallback)
  const fetched = await updateStatus(
    'Downloading features',
    statusCallback,
    () =>
      Promise.all(
        regions.map((region, i) =>
          dataAdapter.getFeatureTable(region, {
            ...regionOpts?.[i],
            bpPerPx,
            statusCallback: slot(),
            signal,
          }),
        ),
      ),
    signal,
  )
  const encodedRegions = fetched.map((table, i) => {
    const { layers, sections } = layerTables(
      table,
      {
        transform,
        facet,
        layers: [{ transform: layer.transform }],
        clip: regions[i],
      },
      jexl,
    )
    const { table: all, row } = layers[0]!
    const shown = shownByKey(all, layer.encoding.color, hidden, jexl)
    const kept =
      shown &&
      Uint32Array.from({ length: all.length }, (_, k) => k).filter(shown)
    return {
      encoded: encodeFeatures(
        kept ? selectRows(all, kept) : all,
        {
          ...layer.encoding,
          row:
            kept && row instanceof Uint32Array ? kept.map(k => row[k]!) : row,
        },
        compare === 'presence' ? ['row'] : [compare, 'row'],
        { jexl },
      ),
      sections: sections ?? [],
    }
  })
  // Where the steps count features, a column none covers holds 0 of them;
  // elsewhere it holds nothing, which the clustering run imputes.
  const counted = [...transform, ...(layer.transform ?? [])].some(
    step =>
      step.type === 'coverage' ||
      (step.type === 'aggregate' && step.ops.some(({ op }) => op === 'count')),
  )
  return compare === 'y' || compare === 'colorValue'
    ? valueMatrix(
        regions,
        bpPerPx,
        rows,
        encodedRegions,
        compare,
        counted ? 0 : Number.NaN,
        scale,
      )
    : categoryMatrix(regions, bpPerPx, rows, encodedRegions)
}
