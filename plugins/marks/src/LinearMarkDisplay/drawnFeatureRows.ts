import { layerRootRows } from '@jbrowse/core/util/featureTransforms'
import { rowPlaces } from '@jbrowse/core/util/markEncoding'

import { shownByKey } from './keyHides.ts'

import type { Feature } from '@jbrowse/core/util'
import type { FeatureTable } from '@jbrowse/core/util/featureTable'
import type { JexlInstance } from '@jbrowse/core/util/jexlStrings'
import type {
  FacetSpec,
  LayerRequest,
  TransformStep,
} from '@jbrowse/core/util/markEncoding'

/** What decides which features a mark display draws, as it crosses the wire. */
export interface DrawnPlot {
  request: {
    layers: readonly LayerRequest[]
    transform: readonly TransformStep[]
    facet?: FacetSpec
  }
  /** The marks drawing at the view's zoom. */
  drawing: readonly number[]
  /** The categories each mark's color key hides. */
  hiddenEntries: readonly (readonly (string | number)[])[]
  hiddenSections: readonly string[]
  /** The sections drawn as rows, for a display drawing rows. */
  rows?: readonly string[]
}

/**
 * The rows of `input` a mark display draws: each one a mark drawing at this
 * zoom reaches through the steps the worker runs (`layerRootRows`), in a
 * section or row shown, outside the categories its color's key hides, and with
 * a value where the mark plots one.
 */
export function drawnFeatureRows(
  input: readonly Feature[] | FeatureTable,
  { request, drawing, hiddenEntries, hiddenSections, rows }: DrawnPlot,
  jexl: JexlInstance,
) {
  const layers = layerRootRows(
    input,
    {
      ...request,
      layers: request.layers.map(l => ({
        transform: l.transform,
        row: l.encoding.row,
      })),
    },
    jexl,
  )
  const hidden = new Set(hiddenSections)
  const kept = rows && new Set(rows)
  const drawn = new Uint8Array(input.length)
  for (const l of drawing) {
    const { table, inputRow, section, whole } = layers[l]!
    // a bin's or a depth's value is not a field of the rows it is made of
    const places = whole
      ? rowPlaces(table, request.layers[l]!, jexl)
      : undefined
    const shown = shownByKey(
      table,
      request.layers[l]!.encoding.color,
      hiddenEntries[l] ?? [],
      jexl,
    )
    for (let i = 0; i < table.length; i++) {
      const key = section?.(i)
      if (
        (key === undefined || (!hidden.has(key) && (kept?.has(key) ?? true))) &&
        (shown?.(i) ?? true) &&
        (places?.(i) ?? true)
      ) {
        const row = inputRow(i)
        if (row !== undefined) {
          drawn[row] = 1
        }
      }
    }
  }
  return [...drawn.keys()].filter(i => drawn[i])
}
