import { ConfigurationSchema } from '@jbrowse/core/configuration'

import {
  colorDomainSlot,
  colorRangeSlot,
  colorScaleOptions,
} from './colorConfigSchema.ts'

const RANGE =
  'the CSS color each value in domain takes, in the same order; past them, the palette colors the other values take'

/**
 * A row color channel's `scale`, named `name` and `path` in what it refuses:
 * which color each value of the field takes, `domain` paired with `range`,
 * and `unknown` for the values it leaves out. `rows.color` and each
 * `rows.annotations` entry declare one.
 */
export function rowColorScaleConfigSchema({
  name,
  path,
  domain,
  range = RANGE,
  unknown,
}: {
  name: string
  path: string
  domain: string
  range?: string
  unknown: string
}) {
  return ConfigurationSchema(
    name,
    {
      ...colorDomainSlot({ domain }),
      ...colorRangeSlot({ range }),
      /**
       * #slot scale.unknown
       * The color every row the scale leaves out takes; `''` for none. It
       * skips a row with no value of the field: a missing value is what a
       * mark scale's `scale.invalid` paints, a separate setting.
       */
      unknown: {
        type: 'maybeColor',
        description: unknown,
      },
    },
    colorScaleOptions(path),
  )
}

/**
 * #config RowColor
 * #category display
 * `scale.unknown: ''` colors no row but those `rows.colors` pins: the "None"
 * of the Color rows by menu and dialog.
 *
 * `rows.color`, the row displays' rows colored by an attribute: one ordinal
 * color channel on the row axis. `field` names the row attribute whose values
 * take the colors, a samples table column or a subtrack's group, and
 * `scale.domain` and `scale.range` pair its values with CSS colors, the rest
 * each taking a palette color. By default (`field: 'name'`) each row is its
 * own value. Overlaid rows, as in a wiggle overlay, each take a palette color
 * (`scale.range`, then the row palette); stacked rows take none, since their
 * labels identify them. A `scale.unknown` color goes to every row instead,
 * and `''` to none. Under `name` a row's own color from its file wins over
 * both. A color pinned on one row is `rows.colors`, which wins over this, so
 * under `name` this takes no `scale.domain` and no `colors`. A string is the
 * field. `domain` and `range` are the palette its author designed; `colors`
 * changes one value and leaves the rest, the key's order included, as they are.
 *
 * Each display paints a row's color on the element that identifies a row: the
 * quantitative display's plot, or the tint beside its label while a score
 * gradient paints; the multi-row feature display's blocks; the variant
 * display's label tint; the MAF display's label tint, over the adapter's
 * `samples[].color`; the mark display's label tint, over a listed source's
 * color. Not `encoding.color`, which on wiggle and the mark display paints by
 * value.
 *
 * #example
 * ```js
 * { type: 'LinearVariantDisplay', rows: { color: 'population' } }
 * ```
 * ```js
 * {
 *   type: 'LinearVariantDisplay',
 *   rows: {
 *     color: {
 *       field: 'population',
 *       scale: { domain: ['EUR', 'AFR'], range: ['#1f77b4', '#ff7f0e'] },
 *     },
 *   },
 * }
 * ```
 * ```js
 * {
 *   type: 'LinearMultiRowFeatureDisplay',
 *   rows: { color: { scale: { unknown: '' } }, colors: { mom: '#b2182b' } },
 * }
 * ```
 */
export const rowColorConfigSchema = ConfigurationSchema(
  'RowColor',
  {
    /**
     * #slot field
     * The row attribute whose values take the colors, or `name`, each row
     * its own value. Under `name` with no `scale.unknown`, stacked rows keep
     * only a file's own colors and the colors `rows.colors` pins, since the
     * palette colors rows only where they share one panel.
     */
    field: {
      type: 'string',
      defaultValue: 'name',
      description:
        "the row attribute whose values take the colors: name, each row its own value, or an attribute of the rows, such as a column of a multi-sample variant adapter's samplesTsvLocation, e.g. population, or a subtrack's group; a color pinned on one row is rows.colors",
    },
    /**
     * #slot scale
     * Which color each value of the field takes. Under `name` it takes no
     * `domain`: a row's own color is `rows.colors`.
     */
    scale: rowColorScaleConfigSchema({
      name: 'RowColorScale',
      path: 'rows.color.scale',
      /**
       * #slot scale.domain
       * The field's values that get a color, in order; none under `name`.
       */
      domain:
        "the field's values that get a color, in order; none under name, where a row's own color is rows.colors",
      /**
       * #slot scale.range
       * The CSS color each value in `domain` takes, in the same order; past
       * them, the palette colors the other values take.
       */
      unknown:
        '"" colors no row but those rows.colors pins: the menu\'s None. A color: every row the scale leaves out takes it. Unset: under name each row takes a palette color where the rows share one panel, and under an attribute each value takes the next palette color; a row left without one keeps the color its file gives it',
    }),
    /**
     * #slot colors
     * The color of one value, by value, over what `scale` gives it, as
     * `rows.colors` is one row's: ggplot2's
     * `scale_*_manual(values = c(EUR = ...))`. The arrangement drawer's value
     * swatches write it. None under `name`.
     */
    colors: {
      type: 'stringMap',
      defaultValue: {},
      description:
        "a color set on one value of the field, { EUR: 'red' }, over the color scale gives it, moving and recoloring no other value; none under name, where a row's own color is rows.colors",
    },
  },
  {
    shorthand: 'field',
    writes: 'whole',
    plot: true,
    closed: true,
    description:
      "the rows colored by an attribute, 'population' or { field, scale }; a color pinned on a row by name is rows.colors, { HG002: 'red' }",
    refuses: [
      {
        id: 'row-colors-by-name',
        when: { field: ['name', ''] },
        slots: ['scale.domain', 'colors'],
        message:
          "under field name a row's own color is rows.colors, the map beside rows.color, so scale.domain and colors take only an attribute's values",
      },
    ],
  },
)
