import {
  COVERAGE_Y_PATHS,
  coverageBandConfigSchema,
} from '@jbrowse/alignments-core/coverageBandConfigSchema'
import { ConfigurationSchema } from '@jbrowse/core/configuration'
import baseLinearDisplayConfigSchema from '@jbrowse/display-kit/configSchema'
import { legendConfigSchema } from '@jbrowse/display-kit/legendConfigSchema'
import { rowArrangementConfigSchema } from '@jbrowse/display-kit/rowArrangementConfigSchema'
import { trackHeightConfigSchemaFields } from '@jbrowse/display-kit/trackHeightConfigSchemaFields'

import { DEFAULTS } from './displayDefaults.ts'
import { mafAlignmentsConfigSchema } from './mafAlignmentsConfigSchema.ts'
import { mafConservationConfigSchema } from './mafConservationConfigSchema.ts'
import { mafEncodingConfigSchema } from './mafEncodingConfigSchema.ts'

import type { ConfigurationSlotPath } from '@jbrowse/core/configuration'
import type { Instance } from '@jbrowse/mobx-state-tree'

/**
 * #config LinearMafDisplay
 * #category display
 * The display for a `MafTrack`: one row per aligned species, with a
 * conservation summary above them. The slots are show/hide defaults and band
 * sizes; the bands and overlays derive from the alignment and toggle from the
 * track menu.
 *
 * #example
 * Set through the track's `displayDefaults`, so the track opens in this state
 * for every viewer.
 * ```js
 * {
 *   type: 'MafTrack',
 *   trackId: 'multiz_example',
 *   name: 'Multiz alignment',
 *   assemblyNames: ['hg38'],
 *   adapter: {
 *     type: 'BigMafAdapter',
 *     bigBedLocation: { uri: 'https://example.com/multiz.bb' },
 *     samples: ['hg38', 'panTro6', 'rheMac10', 'mm39'],
 *   },
 *   displayDefaults: {
 *     height: 400,
 *     conservation: { show: true, height: 40 },
 *     rows: { axis: { labels: true } },
 *   },
 * }
 * ```
 */
export default function configSchemaF() {
  // The CDS-frame source is a sub-adapter on the MAF adapter
  // (`framesAdapter`), not a display slot.
  return ConfigurationSchema(
    'LinearMafDisplay',
    {
      /**
       * #slot
       * The bytes a region may cost before the display stops and offers to
       * load it anyway, the whole budget since no MAF adapter declares a
       * `fetchSizeLimit`.
       * 5 MB (5,000,000 bytes), as `LinearBasicDisplay` uses, because the index estimate is
       * block-granular.
       */
      fetchSizeLimit: { type: 'number', defaultValue: 5_000_000 },
      ...trackHeightConfigSchemaFields({
        defaultHeight: DEFAULTS.height,
        height:
          'display height in pixels, the bands above the rows included; the rows divide what is left between them, however many there are',
      }),
      /**
       * #slot encoding
       * The channels the aligned cells paint through: `encoding.color`, the
       * field that colors them (see [MafColor](../mafcolor)), and
       * `encoding.y`, the field a row's bar height shows.
       *
       * #example
       * ```js
       * { encoding: { color: 'identity' } }
       * ```
       */
      encoding: mafEncodingConfigSchema,
      /**
       * #slot rows
       * The arrangement a reader gives the species rows, each member by row
       * name. `sort` is the row order: the guide tree turns to it while some
       * rotation lists the species in that order; otherwise the tree hides,
       * the listed species lead and the rest keep adapter order. `labels`, `tree` and
       * `kept` are what the arrangement drawer, a clustering run and a focus
       * write. The adapter's guide tree is never
       * written here. `rows.axis` is the guide down their left, the species
       * tree and names, with no `grid`: the rows keep a gap instead.
       * `rows.colors` pins a species row's color, drawn as the bar beside its
       * label over the color the adapter's `samples` entry gives it; a copy
       * row (`mm10~2`, where a block aligns a species twice) takes its
       * species'. A row is always a species, so `rows` takes no `field`.
       *
       * An attribute of the species, an extra key of its `samples` entry or a
       * column of the adapter's `samplesTsvLocation` table such as `clade`,
       * colors the label bar through `color`, draws as a color column beside
       * the labels through `annotations`, follows each label through
       * `subtitle`, and chooses the species through `filter`. A species that
       * `filter`, `kept` or `hidden` leaves out also leaves the coverage and
       * conservation bands, the reference included, where
       * `alignments.reference.show: false` only stops drawing the reference.
       *
       * #example
       * ```js
       * { rows: { sort: ['mm10'], labels: { mm10: 'Mouse' } } }
       * ```
       * ```js
       * { rows: { colors: { mm10: '#f28e2b' } } }
       * ```
       * ```js
       * { rows: { annotations: ['clade', 'lifestyle'], subtitle: 'clade' } }
       * ```
       * ```js
       * { rows: { filter: [{ field: 'clade', noneOf: ['I'] }] } }
       * ```
       */
      rows: rowArrangementConfigSchema,
      /**
       * #slot legend
       * The color key for the active row rendering: codon-change categories,
       * source-chromosome ranks, the identity ramp and the CDS frame
       * swatches. A constant fill and the bases have nothing to key.
       */
      legend: legendConfigSchema,
      /**
       * #slot coverage
       * The coverage band: `show`, `height`, `encoding.y`, `interbase` and
       * `alleles`, as the alignments display spells it.
       */
      coverage: coverageBandConfigSchema,
      /**
       * #slot alignments
       * The per-species rows, which take the height the bands above them
       * leave: `show`, `mark.height.band`, and the `inversions`, `frames` and
       * `reference` parts.
       */
      alignments: mafAlignmentsConfigSchema,
      /**
       * #slot conservation
       * The band of identity to the reference: `show` (default off),
       * `height`, `unit`, `base` or `codon`, and `encoding.y`, the
       * identities its axis runs between.
       */
      conservation: mafConservationConfigSchema,
    },
    // #region schemaOptions
    {
      /**
       * #baseConfiguration
       */
      baseConfiguration: baseLinearDisplayConfigSchema,
      explicitlyTyped: true,
      misnamed: { rowColor: ['rows.colors', 'rows.color'], axis: 'rows.axis' },
    },
    // #endregion
  )
}

Object.values(
  COVERAGE_Y_PATHS.members,
) satisfies readonly ConfigurationSlotPath<ReturnType<typeof configSchemaF>>[]

export type LinearMafDisplayConfigModel = ReturnType<typeof configSchemaF>
export type LinearMafDisplayConfig = Instance<LinearMafDisplayConfigModel>
