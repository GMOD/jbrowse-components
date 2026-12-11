import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { sectionFacetConfigSchema } from '@jbrowse/display-kit/sectionFacetConfigSchema'
import { types } from '@jbrowse/mobx-state-tree'
import {
  DISPLAY_MODES,
  featureDescriptionLabelConfigSchema,
  featureGateConfigSchemaFields,
  featureMarkConfigSchema,
  featureNameLabelConfigSchema,
  featureTooltipFieldSlot,
} from '@jbrowse/plugin-features'

/**
 * #config RecordsBand
 * #category display
 * The variant display's `records` band: the VCF's records, stacked as a
 * feature track stacks them, so a nested SV sits under the one holding it.
 *
 * Over genotype rows the band holds every record the filter admits, above
 * the rows; it and the chip strip come out of the track's `height`, and the
 * rows take the rest. A record is colored by its SV type, keyed, or
 * by `encoding.color` when that is set, and lettered on one line with its ID,
 * description and the share of the samples shown as rows, no-calls included,
 * that have it. The band is `height` tall, which its seam drag writes; unset,
 * it opens at its stack up to that default and keeps the height it opened
 * at, so a pan never resizes the track. Records that do not fit thin their
 * names, then shrink, then hide behind a count beside the band. Past 0.2
 * records per pixel names go, past 0.1 descriptions, as on a feature track.
 * Hovering a record shows it and the samples that have it, and clicking opens its
 * details. At genomic positions only. On by default: a file with no record
 * in view when it opens spends 0 px on it.
 *
 * With no genotype rows by default (a VCF with no samples, or one sample and
 * `genotypes.show` unset) the band is the whole display whatever `show` says: every record, an SV in its
 * SV type's color and the rest in the feature track's default, lettered as a
 * feature track letters it (the description under the name, no carrier
 * share) and sized by the display's `heightMode`. Past
 * `maxFeatureScreenDensity` records per pixel it shows the region-too-large
 * banner and its Force load in place of the window, as a feature track does; over
 * genotype rows, which cannot be refused, the records past it collapse into
 * one row. Right-clicking a record offers the
 * feature track's rows on it: zoom to, get sequence, copy.
 *
 * The record settings are a feature track's, spelt as `LinearBasicDisplay`
 * spells them: `displayMode` and `mark.height` size each record, `facet`
 * stacks the records in labelled sections, one per value of a record field,
 * and `tooltip.field` names the record's line in the hover tooltip.
 *
 * #example
 * ```js
 * { type: 'LinearVariantDisplay', records: { show: false } }
 * ```
 * ```js
 * {
 *   type: 'LinearVariantDisplay',
 *   records: { displayMode: 'collapsed', facet: 'INFO.CLNSIG' },
 * }
 * ```
 */
export const recordsBandConfigSchema = ConfigurationSchema(
  'RecordsBand',
  {
    /**
     * #slot
     */
    show: {
      type: 'boolean',
      defaultValue: true,
      description:
        'draw the records themselves above the genotype rows, at their genomic positions',
    },
    /**
     * #slot
     */
    height: {
      type: 'maybeNumber',
      description:
        "height in pixels of the band beside genotype rows; the band's seam drag writes it, and `+N hidden` writes it to the whole stack and raises the track `height` by as much. Over drawn rows it comes out of the track `height`: a drag stops at 8 px, and the band takes at most what leaves the rows 20 px. With the rows hidden it is the track above the chip strip. Unset, the band opens at its stack of records, up to 170 px, and holds that; over drawn rows it also takes at most 170 of every 370 px the track has under the chip strip, so a short track shortens it. Not read while the records are the display",
    },
    ...featureGateConfigSchemaFields,
    /**
     * #slot
     * Unset, `compact` over genotype rows, keeping the band over them tight,
     * and `normal` with no rows, as on a feature track.
     */
    displayMode: {
      type: 'maybeStringEnum',
      model: types.enumeration('RecordsDisplayMode', [...DISPLAY_MODES]),
      description:
        'Record height preset: `normal`, `compact` and `superCompact` shrink the rows, and `collapsed` packs every record onto one row with its labels hidden. Unset, `compact` over genotype rows and `normal` with none',
    },
    /**
     * #slot
     * The box each record draws as, a [](/docs/config/featuremark) object:
     * `{ height: 6 }`.
     */
    mark: featureMarkConfigSchema,
    /**
     * #slot facet
     * One labelled section of the band per value of a record field:
     * `"INFO.CLNSIG"`, or `{ field, sort }` with the order its sections stack
     * in. Not the display's own `facet`, which bands the sample rows.
     */
    facet: sectionFacetConfigSchema,
    /**
     * #slot tooltip
     * The record's line in the hover tooltip, a
     * [](/docs/config/featuretooltip) `field`; whether the tooltip shows is
     * the display's `tooltip.show`. A bare string is the field.
     */
    tooltip: ConfigurationSchema(
      'RecordsTooltip',
      {
        /**
         * #slot tooltip.field
         * The record's line in the hover tooltip: a field, or a `jexl:`
         * expression over `feature`. The default reads the record's name.
         */
        field: featureTooltipFieldSlot,
      },
      { shorthand: 'field', writes: 'members', closed: true },
    ),
    /**
     * #slot labels
     * `labels.name`, each record's ID, and `labels.description`, drawn after
     * it on the same line, each a [](/docs/config/featurenamelabel) and
     * [](/docs/config/featuredescriptionlabel) object.
     */
    labels: ConfigurationSchema(
      'RecordsBandLabels',
      {
        /**
         * #slot labels.name
         * Each record's ID.
         */
        name: featureNameLabelConfigSchema,
        /**
         * #slot labels.description
         * The text after each ID.
         */
        description: featureDescriptionLabelConfigSchema,
        /**
         * #slot labels.carrierShare
         * Whether each label ends with the share of the rows that carry the
         * record, and the hover says how many rows carry it. Turn it off
         * where a row stands for more than one sample, as a group of them,
         * whose share of the rows is not their share of the samples.
         */
        carrierShare: {
          type: 'boolean',
          defaultValue: true,
          description:
            "end each record's label with the share of the drawn rows carrying it, and give the count in its hover; off where a row stands for several samples",
        },
      },
      { closed: true, plot: true },
    ),
  },
  { closed: true, plot: true },
)
