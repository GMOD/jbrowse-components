import { ConfigurationSchema, keyedBase } from '@jbrowse/core/configuration'

import {
  ROW_ARRANGEMENT_MEMBERS,
  rowArrangementConfigSchema,
  stringList,
} from './rowArrangementConfigSchema.ts'
import { rowAxisWithGridConfigSchema } from './rowAxisWithGridConfigSchema.ts'
import { rowFilterList } from './rowPredicateConfigSchema.ts'

/**
 * The members of `Rows` naming a row by its name: the arrangement's, and
 * `hidden`, which only `Rows` declares.
 */
export const ROWS_MEMBERS = [...ROW_ARRANGEMENT_MEMBERS, 'hidden'] as const

/**
 * How `rows` is written: the members naming rows name the values of
 * `field`, so a write changing it clears them.
 */
export const ROWS_WRITES = {
  keyedBy: 'field',
  keyed: ROWS_MEMBERS,
} as const

/**
 * #config Rows
 * #category display
 * The `rows` setting of the displays that draw one row per value of a field,
 * with the dendrogram sidebar beside them: a [RowArrangement](../rowarrangement)
 * plus the `field`, `filter`, which narrows the rows by attribute, `hidden`,
 * the rows hidden by name, and an axis with `grid`. A string is the field; the
 * arrangement members name rows by value of the field, so a write changing it
 * clears them.
 *
 * #example
 * ```js
 * { type: 'LinearWiggleDisplay', rows: 'source' }
 * ```
 * ```js
 * { type: 'LinearMultiRowFeatureDisplay', rows: 'sample' }
 * ```
 * ```js
 * {
 *   type: 'LinearWiggleDisplay',
 *   rows: { field: 'source', sort: ['tumor', 'normal'], labels: { tumor: 'Tumor' } },
 * }
 * ```
 */
export const rowsConfigSchema = ConfigurationSchema(
  'Rows',
  {
    /**
     * #slot field
     * The field whose values each take a row. Writing
     * `rows: "source"` sets this slot. Empty, the default, draws one row; the
     * multi-row feature display defaults to `type` instead
     * ([MultiRowRows](../multirowrows)).
     */
    field: {
      type: 'featureField',
      defaultValue: '',
      description: 'the field whose values each take a row',
    },
    /**
     * #slot filter
     * The rows shown by attribute: a list of [RowPredicate](../rowpredicate)
     * entries over a row attribute, each one a row must pass: a samples
     * table column on the variant display (`[{ field: 'population', oneOf: ['EUR',
     * 'AFR'] }]`), a subtrack's field such as `group` on wiggle, and `group`,
     * which `rows.groups` derives, on the mark displays. A row missing the
     * attribute fails every test but `valid: false`. It narrows the rows
     * before `kept`, and a write changing `field` keeps it, since it names no
     * row by its value; a row's name goes in `kept`.
     */
    filter: rowFilterList(),
    /**
     * #slot hidden
     * The rows hidden, by name, whatever `filter` and `kept` say: a row
     * shows when `filter` admits it, `kept` is empty or names it, and
     * `hidden` does not name it. A sample's name hides its haplotype rows.
     * Keyed: a write changing `field` clears it.
     */
    hidden: {
      type: 'stringArray',
      defaultValue: [],
      description:
        'the rows hidden, by name, whatever filter and kept say; a sample name hides its haplotype rows',
    },
    /**
     * #slot axis
     * The guide down the left of the rows, a
     * [RowAxisWithGrid](../rowaxiswithgrid): whether the tree and the row
     * names draw, the sidebar's width, and a line between rows. What it draws
     * is `rows.tree` and `rows.labels`.
     */
    axis: rowAxisWithGridConfigSchema,
  },
  {
    /**
     * #baseConfiguration
     */
    baseConfiguration: rowArrangementConfigSchema,
    shorthand: 'field',
    writes: ROWS_WRITES,
    preProcessSnapshot: snap => ({
      ...snap,
      ...stringList(snap, 'hidden', 'rows'),
    }),
  },
)

/**
 * The rows a pick of `field` writes over `current`, by the keyed rule
 * (ADR-257): the field in force keeps its arrangement, and another drops it,
 * since kept it would relabel, hide or draw a tree over the new field's rows
 * wherever the two share a value. A pick over no field keeps it.
 */
export function rowsForField(
  current: Record<string, unknown>,
  field: string,
): Record<string, unknown> {
  return field === (current.field ?? '')
    ? current
    : { ...keyedBase(ROWS_WRITES, current, { field }), field }
}
