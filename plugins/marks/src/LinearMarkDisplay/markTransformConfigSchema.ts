import {
  ConfigurationSchema,
  ConfigurationSchemaUnion,
} from '@jbrowse/core/configuration'
import { types } from '@jbrowse/mobx-state-tree'

import { AUTO_BIN } from './autoBin.ts'
import {
  AGGREGATE_OPS,
  DEFAULT_AGGREGATE_OP,
  DEFAULT_BIN_AS,
  DEFAULT_BIN_FIELD,
  DEFAULT_CELLS_FIELD,
  DEFAULT_COVERAGE_AS,
  DEFAULT_FLATTEN_FIELD,
  DEFAULT_FORMULA_AS,
  DEFAULT_PILEUP_AS,
  DEFAULT_PILEUP_FIELDS,
  DEFAULT_WINDOW_FRAME,
} from './markVocabulary.ts'

import type { StepSnapshot } from './markProblems.ts'
import type { AnyConfigurationSchemaType } from '@jbrowse/core/configuration'
import type { Instance } from '@jbrowse/mobx-state-tree'

const STEP = { explicitlyTyped: true, closed: true } as const

const filter = ConfigurationSchema(
  'filter',
  {
    /**
     * #slot filter.expr
     * A jexl callback over `feature`, written with its `jexl:` prefix. The
     * features it admits are kept and the rest dropped before the steps
     * behind it run.
     */
    expr: {
      type: 'string',
      defaultValue: '',
      description: 'jexl callback over feature, with its jexl: prefix',
      contextVariable: ['feature'],
    },
  },
  STEP,
)

const formula = ConfigurationSchema(
  'formula',
  {
    /**
     * #slot formula.expr
     * A jexl callback over `feature`, written with its `jexl:` prefix, whose
     * value is written into `as`.
     */
    expr: {
      type: 'string',
      defaultValue: '',
      description: 'jexl callback over feature, with its jexl: prefix',
      contextVariable: ['feature'],
    },
    /**
     * #slot formula.as
     * The field the value is written to.
     */
    as: {
      type: 'string',
      defaultValue: DEFAULT_FORMULA_AS,
      description: 'output field',
    },
  },
  STEP,
)

const bin = ConfigurationSchema(
  'bin',
  {
    /**
     * #slot bin.step
     * The bin width in bp, aligned to the genome, or `"auto"` for a width that
     * follows the view's zoom — the target of four pixels per bin, snapped up
     * to the next 1/2/5 rung, resolved before the fetch and keyed into it.
     */
    step: {
      type: 'number',
      model: types.union(types.number, types.literal(AUTO_BIN)),
      defaultValue: 10000,
      description: 'bin width in bp, or "auto" to follow the zoom',
    },
    /**
     * #slot bin.field
     * The field placing a feature in a bin: a name, or a dotted path into a
     * structured field (`INFO.END`). A `formula` step in front computes one.
     */
    field: {
      type: 'string',
      defaultValue: DEFAULT_BIN_FIELD,
      description: 'field placing a feature in a bin',
    },
    /**
     * #slot bin.fields
     * An interval's start and end fields, in place of `field`: each feature
     * is cut at the bin edges into one piece per bin it overlaps, and each
     * piece writes `overlap`, the bases of the interval inside its bin, which
     * an `aggregate` op's `weight` reads for a mean per base. Empty bins by
     * `field`.
     */
    fields: {
      type: 'stringArray',
      defaultValue: [],
      description: "an interval's start and end, cut at the bin edges",
    },
    /**
     * #slot bin.as
     * The two fields the bin's edges are written to. An `aggregate` behind the
     * bin that names no `groupby` groups by these.
     */
    as: {
      type: 'stringArray',
      defaultValue: DEFAULT_BIN_AS,
      description: "the bin's start and end fields",
    },
  },
  STEP,
)

const aggregateOpSchema = ConfigurationSchema(
  'MarkAggregateOp',
  {
    /**
     * #slot aggregate.ops.op
     * `count` needs no field; `sum`, `mean`, `min`, `max` and `distinct` read
     * one. `distinct` is the number of different values the field takes, a
     * missing value not counted; `1` and `'1'` count as two, as a `groupby`
     * keys them.
     */
    op: {
      type: 'stringEnum',
      model: types.enumeration('MarkAggregateOpName', [...AGGREGATE_OPS]),
      defaultValue: DEFAULT_AGGREGATE_OP,
      description: 'count, sum, mean, min, max or distinct',
    },
    /**
     * #slot aggregate.ops.field
     * The feature field the op reads, for every op but `count`.
     */
    field: {
      type: 'string',
      defaultValue: '',
      description: 'field the op reads',
    },
    /**
     * #slot aggregate.ops.weight
     * A field each feature counts by: `count` sums it, `sum` sums the value
     * times it, and `mean` divides that by its sum. `overlap` behind a `bin`
     * over `fields` weights a mean by bases. `min`, `max` and `distinct` read
     * none. Empty
     * counts every feature once.
     */
    weight: {
      type: 'string',
      defaultValue: '',
      description: 'field each feature counts by',
    },
    /**
     * #slot aggregate.ops.as
     * The output field. When empty, it is `count`, or `<op>_<field>`.
     */
    as: {
      type: 'string',
      defaultValue: '',
      description: 'output field',
    },
  },
  { closed: true },
)

const aggregate = ConfigurationSchema(
  'aggregate',
  {
    /**
     * #slot aggregate.groupby
     * The fields whose distinct value sets make the groups. Empty takes the
     * edges the last `bin` before it wrote, in this mark's `transform`, the
     * facet's or the display's, so binning and counting needs no restatement;
     * with none there it folds the whole region into one feature.
     */
    groupby: {
      type: 'stringArray',
      defaultValue: [],
      description: 'grouping fields; empty follows a preceding bin',
    },
    /**
     * #slot aggregate.ops
     * The summaries computed for each group.
     */
    ops: types.array(aggregateOpSchema),
  },
  STEP,
)

const window = ConfigurationSchema(
  'window',
  {
    /**
     * #slot window.groupby
     * The fields whose distinct value sets make the groups a frame stays
     * inside, within a facet's section. When empty, each section is one group.
     */
    groupby: {
      type: 'stringArray',
      defaultValue: [],
      description: 'grouping fields',
    },
    /**
     * #slot window.frame
     * The rows before and after each row that its summaries read, in its
     * group's start order: `[-10, 10]` reads 21 rows, whatever bases they
     * span, and `null` runs to the group's end, so `[null, 0]` is a running
     * total.
     */
    frame: {
      type: 'frozen',
      defaultValue: [...DEFAULT_WINDOW_FRAME],
      description: 'rows before and after each row, null for unbounded',
    },
    /**
     * #slot window.ops
     * The summaries each row is written with, named as an `aggregate`'s are.
     */
    ops: types.array(aggregateOpSchema),
  },
  STEP,
)

const coverage = ConfigurationSchema(
  'coverage',
  {
    /**
     * #slot coverage.as
     * The field each run's depth is written to.
     */
    as: {
      type: 'string',
      defaultValue: DEFAULT_COVERAGE_AS,
      description: 'depth field',
    },
  },
  STEP,
)

const flatten = ConfigurationSchema(
  'flatten',
  {
    /**
     * #slot flatten.field
     * The field fanned out, one feature per element of an array or per entry
     * of a record keyed by name: a name or a dotted path. An element that is
     * a feature, such as a BED12 block or a transcript's exon, hovers and
     * opens as the feature it came from, in every mark; a record or a plain
     * value is a row of its own.
     */
    field: {
      type: 'string',
      defaultValue: DEFAULT_FLATTEN_FIELD,
      description: 'array or record field fanned out',
    },
    /**
     * #slot flatten.index
     * The field each element's position in its array is written to. Empty
     * writes none.
     */
    index: {
      type: 'string',
      defaultValue: '',
      description: "field for the element's position",
    },
    /**
     * #slot flatten.key
     * The field each entry's key is written to where the field is a record:
     * the sample of a VCF `samples` entry, the species of a MAF block's
     * `alignments` entry. Empty writes none.
     */
    key: {
      type: 'string',
      defaultValue: '',
      description: "field for the entry's key",
    },
    /**
     * #slot flatten.keepEmpty
     * Keep a feature whose field holds nothing, which is otherwise dropped.
     */
    keepEmpty: {
      type: 'boolean',
      defaultValue: false,
      description: 'keep a feature whose field is empty',
    },
  },
  STEP,
)

const cells = ConfigurationSchema(
  'cells',
  {
    /**
     * #slot cells.field
     * The field holding each row's aligned text, gaps as `-`; the reference's
     * is the same field on the feature the row was fanned out of.
     */
    field: {
      type: 'string',
      defaultValue: DEFAULT_CELLS_FIELD,
      description: 'aligned text field',
    },
  },
  STEP,
)

// One feature per other end a record states, with the mate's locus written
// beside it, which a `link` mark's unwritten `x2` reads. It has no settings.
const mate = ConfigurationSchema('mate', {}, STEP)

const pileup = ConfigurationSchema(
  'pileup',
  {
    /**
     * #slot pileup.as
     * The field each feature's row is written to, which a `rect` encoding
     * `row` then reads.
     */
    as: {
      type: 'string',
      defaultValue: DEFAULT_PILEUP_AS,
      description: 'row field',
    },
    /**
     * #slot pileup.fields
     * The two fields giving the interval it packs.
     */
    fields: {
      type: 'stringArray',
      defaultValue: DEFAULT_PILEUP_FIELDS,
      description: 'start and end fields of the packed interval',
    },
    /**
     * #slot pileup.padding
     * bp of clearance kept between two features sharing a row, so a pileup
     * does not butt its reads together.
     */
    padding: {
      type: 'number',
      defaultValue: 0,
      description: 'bp between two features on one row',
    },
  },
  STEP,
)

/**
 * #config MarkTransform
 * #category display
 * One step of a `transform` list, which runs over the region's features in
 * order, each step reading what the one before it produced. The list follows
 * Vega's typed transform steps: a step names its `type`, which picks the
 * schema it takes (ADR-150), and a key belonging to another step is refused
 * at load.
 *
 * `filter` keeps the features an expression admits; `formula` writes an
 * expression's value into a field; `bin` snaps each feature to a
 * genome-aligned bin, or with `fields` cuts it into a piece per bin it
 * overlaps; `aggregate` folds each group into one feature with
 * its summaries; `window` writes each feature with summaries over the
 * features of its group around it in start order, a moving average over a
 * fixed number of features; `coverage` replaces the
 * features with runs of how many
 * overlap each stretch; `flatten` fans out an array or a record field;
 * `cells` replaces each aligned row with its runs of match, mismatch and gap
 * against the reference it was fanned out of and an interbase insertion per
 * run of reference gaps, with `state`, `base`, `match` and `length` written;
 * `pileup` writes
 * each feature's row in a greedy first-fit packing; `mate` yields one
 * feature per other end a record states, the `mate` a paired adapter fills
 * in (BEDPE, STAR-Fusion), each VCF `ALT` naming a locus, or a paired read's
 * `next_ref` and `next_pos`, with `mate.refName`, `mate.start`, `mate.end`
 * and `mate.mateDirection`, the record's `mateDirection`, the `alt` it
 * came from and `svType` written, a record with no other end dropped and a
 * pair of ends yielding one feature.
 *
 * #example
 * Count features per bin that follows the zoom:
 * ```js
 * transform: [
 *   { type: 'bin', step: 'auto' },
 *   { type: 'aggregate', ops: [{ op: 'count' }] },
 * ]
 * ```
 *
 * #example
 * A moving average of each file's `score` over 101 sites, weighted by read
 * depth. `groupby` keeps each file's average to its own sites; the `color`
 * field splits the line into one series per file:
 * ```js
 * {
 *   mark: 'line',
 *   transform: [
 *     {
 *       type: 'window',
 *       groupby: ['source'],
 *       frame: [-50, 50],
 *       ops: [{ op: 'mean', field: 'score', weight: 'n_valid_cov', as: 'meth' }],
 *     },
 *   ],
 *   encoding: { y: 'meth', color: { field: 'source' } },
 * }
 * ```
 *
 * #example
 * The fraction of aligned bases matching the reference per bin, no reference
 * `N` counted, behind a
 * `cells` step, each run weighted by the bases it puts in the bin:
 * ```js
 * transform: [
 *   { type: 'bin', step: 'auto', fields: ['start', 'end'] },
 *   {
 *     type: 'aggregate',
 *     ops: [{ op: 'mean', field: 'match', weight: 'overlap', as: 'identity' }],
 *   },
 * ]
 * ```
 */
export const markTransformStep = ConfigurationSchemaUnion('MarkTransform', {
  filter,
  formula,
  bin,
  aggregate,
  window,
  coverage,
  flatten,
  cells,
  pileup,
  mate,
} satisfies Record<StepSnapshot['type'], AnyConfigurationSchemaType>)

export type MarkTransformStepConfig = Instance<typeof markTransformStep>
