import { ConfigurationSchema } from '@jbrowse/core/configuration'

import { rowAxisConfigSchema } from './rowAxisConfigSchema.ts'

/**
 * #config RowAxisWithGrid
 * #category display
 * A [RowAxis](../rowaxis) with `grid`, Vega-Lite's word for the lines an axis
 * carries across the plot: here a hairline between adjacent rows. `shade` tints
 * the bands of rows a `facet` makes.
 *
 * #example
 * ```js
 * { type: 'LinearWiggleDisplay', rows: { field: 'source', axis: { grid: true, labels: false } } }
 * ```
 * ```js
 * {
 *   type: 'LinearMultiRowFeatureDisplay',
 *   rows: { field: 'sample', axis: { shade: true } },
 *   facet: 'population',
 * }
 * ```
 */
export const rowAxisWithGridConfigSchema = ConfigurationSchema(
  'RowAxisWithGrid',
  {
    /**
     * #slot
     * Off by default: rows that differ in color already show a boundary.
     * Drawn only once rows are at least 4px tall, below which the line is as
     * thick as the row.
     */
    grid: {
      type: 'boolean',
      defaultValue: false,
      description:
        'draw a hairline between adjacent rows, once rows are at least 4px tall',
    },
    /**
     * #slot
     * A translucent tint under the marks of the first, third, fifth band of
     * rows and so on. It draws nothing where the rows are not banded: `facet`
     * on a row attribute bands them, on the mark, multi-row feature and variant
     * displays. In the variant display's matrix layout every cell is painted,
     * so no tint draws there.
     *
     * ```js
     * rows: { field: 'sample', axis: { shade: true } }
     * ```
     */
    shade: {
      type: 'boolean',
      defaultValue: false,
      description: 'tint every second band of rows',
    },
  },
  {
    /**
     * #baseConfiguration
     */
    baseConfiguration: rowAxisConfigSchema,
  },
)
