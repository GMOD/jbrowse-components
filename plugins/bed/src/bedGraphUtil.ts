import { SimpleFeature } from '@jbrowse/core/util'
import { getSamplesTsvSources } from '@jbrowse/core/util/samplesTsv'

import type PluginManager from '@jbrowse/core/PluginManager'
import type { BaseOptions } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { Feature, FileLocation } from '@jbrowse/core/util'

// A bedGraph row's features, one per numeric value column. A wide file names
// each value column's source in its header; a tidy one has a `source` column
// naming each row's instead. Shared by BedGraphAdapter and
// BedGraphTabixAdapter.
export function bedGraphRowFeatures(names: string[]) {
  const sourceColumn = names.indexOf('source')
  return ({
    uniqueId,
    refName,
    start,
    end,
    values,
  }: {
    uniqueId: string
    refName: string
    start: number
    end: number
    values: string[]
  }) => {
    const rowSource = values[sourceColumn]
    const features: Feature[] = []
    for (let j = 0; j < values.length; j++) {
      const value = values[j]!
      const score = +value
      if (j !== sourceColumn && value.trim() && !Number.isNaN(score)) {
        features.push(
          new SimpleFeature({
            id: `${uniqueId}-${j}`,
            data: {
              refName,
              start,
              end,
              score,
              source: rowSource ?? (names[j] || `col${j}`),
            },
          }),
        )
      }
    }
    return features
  }
}

// A tidy file's `source` column names its rows only row by row
export function wideSourceNames(names: string[]) {
  return names.length === 0 || names.includes('source')
    ? undefined
    : names.map((name, j) => name || `col${j}`)
}

export async function bedGraphSamplesTsvSources({
  location,
  names,
  pluginManager,
  opts,
}: {
  location: FileLocation | undefined
  names: string[]
  pluginManager?: PluginManager
  opts?: BaseOptions
}) {
  return location
    ? getSamplesTsvSources({
        location,
        names: wideSourceNames(names),
        namesLabel: 'the bedGraph header',
        pluginManager,
        opts,
      })
    : undefined
}
