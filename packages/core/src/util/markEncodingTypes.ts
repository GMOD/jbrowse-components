// The declared shape of a mark encoding and what evaluating one produces —
// split from markEncoding.ts because that file's runtime half reaches
// render-core's whole HAL/color-ramp graph for encodeFeatures' native scale
// tables, and RpcRegistry.ts needs only these types for CoreGetEncodedLayers'
// wire shape. Importing them from markEncoding.ts would carry that graph into
// every leaf that reaches the RPC registry. scripts/moduleClosure.test.ts
// holds the ceiling.

import type { ZoomRange } from '../data_adapters/BaseAdapter/zoomRange.ts'
import type { CategoricalSchemeName } from './colorScale.ts'
import type { ColorSchemeName } from './colorSchemes.ts'
import type { FieldPredicate } from './fieldPredicateType.ts'
import type { JunctionRecord } from './junctionTypes.ts'
import type { ShapeName } from './shapeNameList.ts'
import type { AggregateOpName } from './stepOutputs.ts'

/**
 * #api
 * Where a channel's value comes from: a feature field name, read natively
 * (`feature.get(name)`), or a `jexl:` expression over `feature` — the opt-in
 * escape, measured at 1.5x to 2.0x native per feature.
 */
export type FieldRef = string

/**
 * #api
 * A field bound to an ordinal scale: each distinct value takes one entry
 * of the channel's `range` — a color for `color`, a shape name for
 * `shape`. Every value derives its entry from itself (an integer takes the
 * slot it names, anything else hashes in), so every region agrees on a value
 * it shares with another at the cost of an occasional collision. A `domain`
 * spends the range deliberately: the listed values take it in order, and a
 * value the domain leaves out never takes a listed value's entry. The domain
 * orders and spends; it never adds a value the data lacks.
 */
export interface CategoricalRef {
  field: FieldRef
  scale: 'ordinal'
  domain?: (string | number)[]
  /** What a key names each `domain` value, one each in order. */
  names?: string[]
  /**
   * The color every value `domain` leaves out paints, as d3's
   * `ordinal.unknown`; `''` is the no-value grey. Unset, each takes a palette
   * color of its own.
   */
  unknown?: string
  /** The color of a feature with no value, Vega-Lite's `invalid` */
  invalid?: string
  /** The categorical scheme the colors stay inside, past `range` too. */
  scheme?: CategoricalSchemeName
}

/**
 * #api
 * A numeric field cut into intervals: `domain` is the ascending cut points
 * and `range` holds one color more, so a value paints the entry for the
 * number of cut points it is at or past. A value that is not a number
 * belongs to no interval.
 */
export interface ThresholdRef {
  field: FieldRef
  scale: 'threshold'
  domain?: (string | number)[]
  range?: string[]
  /** What the key names each bin, one each from the lowest. */
  names?: string[]
  /** The key lists the bins from the highest. */
  descending?: boolean
  /** The color of a feature with no value, Vega-Lite's `invalid`; unset, the no-value grey. */
  invalid?: string
}

/**
 * #api
 * A numeric field read through a linear, log or symlog scale into a ramp.
 * `domainMin` or `domainMax` pins each end of the domain, which otherwise
 * takes the region's extreme, so pinning both keeps colors consistent across a
 * whole view. The ramp is `range`'s CSS colors, evenly spaced, where it lists
 * any, else the named `scheme`; `reverse` turns it round.
 */
export interface ContinuousRef {
  field: FieldRef
  scale: 'linear' | 'log' | 'symlog'
  domainMin?: number
  domainMax?: number
  /** The value the ramp's middle stop sits at; the domain's centre unset. */
  domainMid?: number
  range?: string[]
  scheme?: ColorSchemeName
  reverse?: boolean
  /**
   * The quantile an open end follows over the loaded values: 1 their
   * extremes, 0.99 clips the outermost 1% at each end, each sign on its own.
   */
  domainQuantile?: number
  /** The color of a feature with no value, Vega-Lite's `invalid`; unset, the no-value grey. */
  invalid?: string
}

/**
 * #api
 * How a mark's `color` channel resolves. A CSS color or a `jexl:` expression
 * returning one paints per feature with no scale; the object forms bind a
 * field to a scale, which a legend can describe, and share the config's
 * member names.
 */
export type ColorEncoding =
  | string
  | (CategoricalRef & { range?: string[] })
  | ContinuousRef
  | ThresholdRef

/**
 * #api
 * Each feature's own color: ADR-166's identity scale. With `field`, the CSS
 * color the field holds, as Vega-Lite's identity scale reads its field; with
 * none, the BED color column under whichever name the file gives it, keyed
 * by the `r,g,b` it parses to. A feature without one is keyed as `''`.
 */
export interface IdentityRef {
  scale: 'identity'
  field?: FieldRef
  /**
   * Read the BED color as a display's unset color does: `0`, `'0'` and
   * `'0,0,0'` are a placeholder, keyed as no color, where a written identity
   * scale reads them as UCSC's `itemRgb on` does, as black.
   */
  strict?: true
}

/**
 * #api
 * What a mark's `color` crosses the wire as.
 */
export type MarkColorEncoding = ColorEncoding | IdentityRef

export type { ShapeName }

/**
 * #api
 * A {@link ShapeName}, a `jexl:` expression over `feature` returning one, or
 * a field bound to a categorical scale whose `range` lists the shape names
 * handed out — `DEFAULT_SHAPE_RANGE` when absent.
 */
export type ShapeEncoding =
  | ShapeName
  | `jexl:${string}`
  | (CategoricalRef & { range?: ShapeName[] })

/**
 * #api
 * A position that may lie on another sequence: the field holding its refName
 * and the field holding its 0-based coordinate, as a paired record states
 * its mate (`{ refName: 'mate.refName', pos: 'mate.start' }`).
 */
export interface LocusRef {
  refName: FieldRef
  pos: FieldRef
}

/**
 * #api
 * A numeric field read through a linear or log scale into a width in CSS px:
 * `range` is the px at each end of the domain (1 to 6 unset), and
 * `domainMin` or `domainMax` pins each end of the domain, which otherwise
 * follows the loaded regions' extremes, as a color ramp's does. A feature holding
 * no number takes the range's first px.
 */
export interface SizeRef {
  field: FieldRef
  scale?: 'linear' | 'log'
  domainMin?: number
  domainMax?: number
  range?: [number, number]
}

/**
 * #api
 * How a mark's `size` channel resolves: a number is a constant width in CSS
 * px for every instance, a field name is `{ field }` with the defaults, and
 * the object binds the field to a scale.
 */
export type SizeEncoding = number | FieldRef | SizeRef

/**
 * #api
 * The declared mapping from a feature's fields to a mark's channels. Every
 * positional channel is a field. `x` defaults to `start` and `x2` to `end`; a
 * mark that plots no value leaves `y` off; the scale `y` is read through
 * belongs to the display rather than to the encoding. `shape` is read by the
 * `point` mark alone, `row` — an integer field, 0 where missing — by every
 * mark, which stands a feature in the band it names.
 */
export interface MarkEncoding {
  x?: FieldRef
  /** A field, or a {@link LocusRef} where the far end may lie on another sequence. */
  x2?: FieldRef | LocusRef
  y?: FieldRef
  row?: FieldRef
  color?: MarkColorEncoding
  shape?: ShapeEncoding
  /** The field a `text` mark prints, or the text it prints everywhere, read by that mark alone. */
  text?: FieldRef | { value: string }
  /**
   * The field naming each instance's feature on the hover's first line, a
   * display's `tooltip.field`, read off the row the instance draws.
   */
  tooltip?: FieldRef
  /** The width a `link` mark strokes at, read by that mark alone. */
  size?: SizeEncoding
}

/**
 * #api
 * The lanes a caller asks the encoder to fill, beyond `x` and `x2`, which
 * every payload has, and `featureIndex`, which a payload has where a feature
 * was skipped: a mark's channels, `index` for the Flatbush a
 * hover reads, `root` for a plot that fans features out, and `source` for
 * the fetched record each instance came from. A lane not asked for is neither
 * allocated nor transferred, and a caller that never hovers declines the
 * index, which is most of the encoder's cost after the walk.
 */
export type LaneName =
  | 'y'
  | 'color'
  | 'colorValue'
  | 'colorKey'
  | 'glyph'
  | 'row'
  | 'text'
  | 'tooltip'
  | 'size'
  | 'x2Ref'
  | 'series'
  | 'index'
  | 'root'
  | 'source'

/**
 * #api
 * The scale a color channel was resolved through, as the legend reads it —
 * the same table the colors in the payload came from, so the key cannot
 * disagree with the painting.
 */
export type ColorScaleTable =
  | {
      kind: 'categorical'
      field: string
      domain: string[]
      /** The declared range, the other half of what assigns a key its color. */
      range?: string[]
      /**
       * Whether every non-empty key met here parsed as a finite number: a
       * numeric field the declaration landed on a categorical scale, which
       * the key can then say rather than the encoder typing the field from
       * the data.
       */
      numericKeys?: boolean
      /**
       * Each key met, in the field's order, `''` for no value; `hidden` where
       * a display's key hides it, and its instances are gone.
       */
      entries: { value: string; color: number; hidden?: boolean }[]
    }
  | {
      kind: 'identity'
      /** `''`: the colors are the features' own, off no field the config names. */
      field: ''
      /** The colors the key lists, the config's `scale.domain`; the worker sends none. */
      domain: string[]
      /** Each color met as `r,g,b`, `''` for a feature carrying none. */
      entries: { value: string; color: number; hidden?: boolean }[]
    }
  | {
      kind: 'threshold'
      field: string
      /** The cut points, ascending, as numbers. */
      domain: number[]
      /**
       * The declared interval colors, one more than the cuts; the default
       * palette fills what the declaration leaves.
       */
      range?: string[]
      /**
       * Whether a feature with no value painted here, in the no-value grey:
       * the key's `(no value)` row, as the feature display's threshold gives
       * it (ADR-156).
       */
      missing?: boolean
      /**
       * Whether text that is no number painted here, in the misconfiguration
       * grey: the key's `(not a number)` row.
       */
      notNumber?: boolean
      /** The declared `invalid`, painting a feature with no value in place of the grey. */
      invalid?: string
    }
  | {
      kind: 'ramp'
      field: string
      scale: 'linear' | 'log' | 'symlog'
      /** What the ramp spans here: each declared end, else `extent`'s. */
      domain: [number, number]
      /**
       * Whether each end was declared, and so already agrees across regions;
       * an open end is what a display widens to the union of theirs.
       */
      pinned: [boolean, boolean]
      /**
       * The declared {@link ColorEncoding} `domainMid`: where the middle stop
       * of the straight `lut` sits, which every reader places through
       * render-core's `rampMidNorm` and `rampMidT`.
       */
      domainMid?: number
      /**
       * The declared stops — `range`'s colors or the `scheme` — and
       * `reverse`, which with both ends pinned make up the whole declaration,
       * so marks declaring one ramp alike share a key on it.
       */
      range?: string[]
      scheme?: ColorSchemeName
      reverse?: boolean
      /**
       * This region's own extremes of the field, what a display unions;
       * `[Infinity, -Infinity]` where it holds no number, so a union passes
       * over it.
       */
      extent: [number, number]
      /**
       * The declared `domainQuantile` `extent` follows, below 1 only, so a
       * display re-measuring a subset of the instances clips it alike.
       */
      quantile?: number
      /**
       * Present with `quantile`: the unclipped extremes, which `extent` no
       * longer is, so the key can print `≤`/`≥` at an end the data runs past.
       */
      extremes?: [number, number]
      lut: Uint8Array
      /**
       * Whether a feature with no value painted here, in the no-value grey:
       * the key's `(no value)` row, as a threshold's.
       */
      missing?: boolean
      /** Whether text that is no number painted here, in the misconfiguration grey. */
      notNumber?: boolean
      /** The declared `invalid`, painting a feature with no value in place of the grey. */
      invalid?: string
    }

/**
 * #api
 * The scale a shape channel was resolved through: which shape each value of
 * the field took.
 */
export interface ShapeScaleTable {
  kind: 'shape'
  field: string
  domain: string[]
  range?: ShapeName[]
  entries: { value: string; shape: ShapeName }[]
}

/**
 * #api
 * The scale a size channel is read through: the `size` lane holds the raw
 * values and the shape maps them to px through this, so a display unions
 * `extent` over its loaded regions into the open ends of `domain` and every
 * region strokes the same value at the same width.
 */
export interface SizeScaleTable {
  field: string
  scale: 'linear' | 'log'
  domain: [number, number]
  pinned: [boolean, boolean]
  range: [number, number]
  extent: [number, number]
}

/**
 * #api
 * The table behind a channel a key is drawn from: a color's, whose `kind`
 * names the scale it resolved through, or a shape's. A `size` channel's
 * ({@link SizeScaleTable}) draws no key and stands outside.
 */
export type ScaleTable = ColorScaleTable | ShapeScaleTable

/**
 * #api
 * One encoding's channels over one region's features, dense and
 * index-aligned: instance `i` of every array is the same feature, and
 * `featureIndex[i]` is its index in the input list, and the array is
 * absent where instance `i` is feature `i` ({@link featureIndexAt}). A lane is
 * present when the caller asked for it ({@link LaneName}); {@link Encoded}
 * is this type with a known lane set required.
 */
export interface EncodedChannels {
  count: number
  /**
   * Features the walk left out: one whose `x`, `x2` or `y` read as missing
   * or not a number. A mistyped field skips every feature, so a display
   * reads this beside `count` to say so.
   */
  skipped: number
  /**
   * Of `skipped`, the features whose `x` or `x2` read no number, such as
   * the edges a `bin` writes for a feature lacking its field. Absent where
   * the layer placed nothing by a field.
   */
  skippedPosition?: number
  x: Uint32Array
  x2: Uint32Array
  featureIndex?: Uint32Array
  /**
   * The row of the region's fetched features each instance draws, whole or
   * as one of its child features, so every layer's instances of one feature
   * share it; {@link NO_ROOT} for an instance standing for a row of its own,
   * a bin or a keyed record.
   */
  root?: Uint32Array
  /**
   * The row of the region's fetched features each instance came out of,
   * whole, as a child feature, a fanned-out entry or a cell of it, as
   * `layerRootRows`' `inputRow` names it; {@link NO_ROOT} for one a step made
   * out of several (a bin, a coverage).
   */
  source?: Uint32Array
  y?: Float32Array
  /**
   * Each instance's packed ABGR, or one number every instance paints where
   * the color is a constant; {@link colorAt} reads either.
   */
  color?: Uint32Array | number
  /**
   * The raw values of a quantitative color channel — a ramp's or a
   * threshold's — for a caller that named the `colorValue` lane: the scale
   * then resolves on the main thread and in the shader, a ramp against a
   * domain unioned over the loaded regions (`scale.extent` is this region's
   * contribution) and a threshold against its cuts as uniforms. Where the
   * color reads the field `y` plots, this IS the `y` array, not a copy.
   */
  colorValue?: Float32Array
  /**
   * Each instance's index into `scale.entries` under a categorical color, for
   * a caller that named the `colorKey` lane in place of `color`: the display
   * then paints each key through its own `domain` and `range`, which never
   * reach the worker.
   */
  colorKey?: Uint32Array
  /** The point painter's code for each feature's `shape`. */
  glyph?: Uint8Array
  row?: Uint32Array
  /**
   * Which series of its row each instance belongs to, for a layer whose
   * request names a {@link PathSpec}: the instances come grouped series by
   * series, each in start order, so a path strokes each series as a run of
   * its own.
   */
  series?: Uint32Array
  /**
   * The stretch in bp past which a path breaks, from the request's
   * {@link PathSpec}: one for all, or one per series, by its number in
   * `series`. Absent, a series is one run.
   */
  gapBp?: number | Float64Array
  /**
   * The bases a `window` step's frame spans at the median row, for a layer
   * whose request names a {@link PathSpec}: how far past a span a fetch reads
   * for the rows inside it to average whole frames.
   */
  frameBp?: number
  /**
   * Each feature's `text` channel as text, `''` where the field holds
   * nothing; a list joins its members with commas. Strings, so the lane is
   * cloned across the wire where the typed lanes are transferred.
   */
  text?: string[]
  /**
   * Each instance's hover line, its `tooltip` field read off the whole
   * feature it draws, `''` for none. Cloned across the wire, as `text` is.
   */
  tooltip?: string[]
  /** Each feature's raw `size` value, NaN where it holds no number. */
  size?: Float32Array
  /**
   * Which sequence each feature's `x2` lies on, as an index into
   * `x2RefNames`: the far end's own where `x2` is a {@link LocusRef}, else
   * the feature's, in the adapter's naming either way.
   */
  x2Ref?: Uint32Array
  x2RefNames?: string[]
  /**
   * Which arm each end's junction keeps, as render-core's `linkFeet` packs
   * the two directions: the record's own `mateDirection` and the one beside
   * a {@link LocusRef} `x2`'s position. Filled with `x2Ref`, and absent where
   * no record states a direction.
   */
  feet?: Uint8Array
  /** The finite `y` extremes, `Infinity`/`-Infinity` when nothing plotted. */
  yMin: number
  yMax: number
  /** A Flatbush over (x, y, x2, y), when `index` was asked for and `count` is not 0. */
  flatbushData?: ArrayBuffer
  /** The color channel's table, when `color` is a scale. */
  scale?: ColorScaleTable
  /** The shape channel's table, when `shape` is a scale. */
  shapeScale?: ShapeScaleTable
  /** The size channel's table, when the `size` lane was filled. */
  sizeScale?: SizeScaleTable
}

/**
 * #api
 * {@link EncodedChannels} with the lanes in `L` present — what
 * `encodeFeatures` answers a caller that named them.
 */
export type Encoded<L extends LaneName> = EncodedChannels &
  Required<Pick<EncodedChannels, Exclude<L, 'index'>>>

/**
 * #api
 * One layer of a `CoreGetEncodedLayers` request: the encoding to evaluate and
 * the lanes the display's mark reads.
 */
export interface LayerRequest {
  encoding: MarkEncoding
  lanes: LaneName[]
  /** This layer's own steps, run after the request's shared ones. */
  transform?: TransformStep[]
  /** How a mark stroking through its instances splits them into series. */
  path?: PathSpec
}

/**
 * #api
 * The plot a `CoreGetEncodedLayers` fetch sends, beside the adapter and the
 * region: one layer per mark, the steps shared ahead of them all, and the
 * field the features are split by.
 */
export interface PlotRequest {
  layers: LayerRequest[]
  transform: TransformStep[]
  facet?: FacetSpec
}

/**
 * #api
 * A path's series, as Vega-Lite draws a line: one per row and, within a row,
 * one per distinct value of `by`, a categorical color's field, each in start
 * order. `gapBp` breaks a series where the next instance's middle lies further
 * on than that and the two do not touch; absent, a `window` step among the layer's steps breaks each
 * series where its rows leave a stretch their frame cannot reach across and
 * their own spacing does not explain, and with none a series is one run.
 */
export interface PathSpec {
  by?: FieldRef
  gapBp?: number
}

/**
 * #api
 * What `CoreGetEncodedLayers` answers for one region: `layers[i]` is the
 * request's `layers[i]` over the region's features, so a display's mark
 * list indexes straight into it.
 */
export interface EncodedLayersResult {
  layers: EncodedChannels[]
  /** The sections a facet stacked every layer's rows into. */
  facet?: FacetSection[]
  bytes?: number
  zoomRange?: ZoomRange
  /** What the adapter said about this answer that the features cannot show. */
  notices?: string[]
  /** What the adapter read off the features, under names of its own. */
  facts?: Record<string, unknown>
  /**
   * The `filter` fields no fetched feature carries, empty where a feature
   * passed, undefined where none was fetched (`unreadInEveryRegion`).
   */
  unreadFilterFields?: string[]
  /**
   * The fetched features naming another end, each with its row of the fetch,
   * which an instance's `source` lane names: absent where none does or none
   * was asked for. The display keeps those an instance it draws names
   * (`junctionRecords`).
   */
  rootedJunctions?: RootedJunction[]
}

/**
 * #api
 * A fetched feature's junction, and the row of the fetch it is.
 */
export interface RootedJunction {
  root: number
  record: JunctionRecord
}

/**
 * #api
 * Keep the features a `jexl:` expression over `feature` admits, or the ones
 * that pass every field predicate of `predicates` (ADR-238), Vega-Lite's two
 * forms of its `filter` transform.
 */
export type FilterStep =
  | { type: 'filter'; expr: string }
  | { type: 'filter'; predicates: FieldPredicate[] }

/**
 * #api
 * Write a `jexl:` expression's value over `feature` into the field `as` of
 * every feature.
 */
export interface FormulaStep {
  type: 'formula'
  expr: string
  as: string
}

/**
 * #api
 * Place every feature in a genome-aligned bin of `step` bp, writing the bin's
 * edges over the fields `as` names — `start` and `end` by default, so an
 * `aggregate` grouped by those counts per bin and the bar spans the bin.
 *
 * With `field` (`start` by default) a feature is placed in the one bin that
 * field falls in. With `fields`, an interval's start and end, it is cut at the bin
 * edges into one piece per bin it overlaps, each piece writing `overlap`, the
 * bases of the interval inside its bin; a zero-length interval (an insertion)
 * is one piece of overlap 0 in the bin holding its position, and one whose
 * ends are not numbers is none. A piece is its feature with those fields
 * beside it, so its id and hover are the feature's, and an `aggregate` over
 * the pieces weighted by `overlap` is a mean per base.
 */
export type BinStep = {
  type: 'bin'
  step: number
  as?: [string, string]
} & (
  | { field?: FieldRef; fields?: never }
  | { fields: [FieldRef, FieldRef]; field?: never }
)

/**
 * #api
 * One summary over a group: `count` needs no field; `sum`, `mean`, `min` and
 * `max` read one, skipping values that are not numbers; `distinct`, Vega-Lite's
 * op, is the number of different values a field takes, of any type, a
 * missing value not counted. The output field is `as`, else `count` or
 * `<op>_<field>`.
 *
 * `weight` names a field each row counts by: `count` is then the sum of the
 * weights, `sum` the sum of value times weight, and `mean` that over the sum
 * of the weights. A row whose weight is not a number counts for nothing. A
 * weight moves no minimum, maximum or distinct count, so `min`, `max` and
 * `distinct` read none.
 */
export interface AggregateOp {
  op: AggregateOpName
  field?: FieldRef
  weight?: FieldRef
  as?: string
}

/**
 * #api
 * One feature per distinct `groupby` value set (one for the whole region
 * with none), spanning its members' extent, with the group's fields and
 * every `ops` entry.
 */
export interface AggregateStep {
  type: 'aggregate'
  groupby?: FieldRef[]
  ops: AggregateOp[]
}

/**
 * #api
 * Every row kept, each written with `ops` summarized over the rows of its
 * group around it, Vega-Lite's window transform: a group is a distinct
 * `groupby` value set within a section, its rows taken in `start` order, and
 * `frame` counts rows before and after the current one, `null` running to the
 * group's end. `[-10, 10]`, the default, is a moving average over 21 rows,
 * whatever bases they span; `[null, 0]` a running total. A frame cut off at a
 * group's end summarizes the rows it has. The rows come out grouped, each
 * group in `start` order, so a `line` walks one group at a time.
 */
export interface WindowStep {
  type: 'window'
  groupby?: FieldRef[]
  frame?: [number | null, number | null]
  ops: AggregateOp[]
}

/**
 * #api
 * Replace the features with runs of constant depth: how many of them overlap
 * each stretch of the region, in a field `as` (`coverage` by default), with
 * the stretches nothing overlaps left out. A read counts across its whole
 * span, deletions and introns included; gap-aware depth stays the alignments
 * display's (ADR-118).
 */
export interface CoverageStep {
  type: 'coverage'
  as?: string
}

/**
 * #api
 * Fan each feature out into one feature per element of an array-valued field
 * — `subfeatures`, so a gene answers its transcripts and a transcript its
 * exons — or per entry of a record keyed by name, so a VCF record answers one
 * feature per sample and a MAF block one per species, each with its key in
 * `key`. Each answer reads the element's own fields first and the feature it
 * came from for everything else, so an exon still knows its gene's name and
 * strand and a species row its block's reference span. A feature whose field
 * holds no array and no record drops out unless `keepEmpty` is true.
 */
export interface FlattenStep {
  type: 'flatten'
  field?: FieldRef
  /** Written with the element's position in its parent's array; empty writes none. */
  index?: string
  /** Written with the entry's key, where the field is a record; empty writes none. */
  key?: string
  keepEmpty?: boolean
}

/**
 * #api
 * Replace each aligned row with its cells against the reference: one feature
 * per run of columns in one `state` — `match`, `mismatch` or `gap` — on the
 * row's reference span, a mismatch run with its `base` and a match or
 * mismatch run `match` as 1 or 0, and one interbase feature per `insertion`,
 * standing at the reference base it precedes with the inserted bases in
 * `base` and their count in `length`. The row's `field` (`seq`) is the
 * aligned text, and the reference's is the same field on the feature the row
 * was fanned out of, so a `flatten` over a MAF block's `alignments` stands in
 * front. A gap run reaching either end of the row is no cell, and a feature
 * with no parent answers none.
 */
export interface CellsStep {
  type: 'cells'
  field?: FieldRef
}

/**
 * #api
 * Assign every feature the lowest row on which it overlaps nothing already
 * there — greedy first fit in start order, the packing a pileup is — and
 * write it to the field `as` (`row`). `fields` names the interval read
 * (`start`, `end`); `padding` is bp of clearance kept between two features
 * sharing a row. The answer is the input in start order, so a `span`
 * encoding `row` stacks it. Under a facet it packs each section separately.
 */
export interface PileupStep {
  type: 'pileup'
  as?: string
  fields?: [FieldRef, FieldRef]
  padding?: number
}

/**
 * #api
 * One feature per other end a record states: the `mate` a paired adapter
 * fills in (BEDPE, STAR-Fusion), or each VCF `ALT` naming a locus, a
 * breakend's mate or a symbolic allele's `END` on `CHR2` or on the
 * record's sequence. Each answer has `mate` (`refName`, `start`, `end`, 0-based
 * and half-open, and the far end's `mateDirection`), `mateDirection` for its
 * own end, the `alt` it came from and `svType`, the structural
 * class the allele states (`svClassOfAlt`). A record naming no other end drops
 * out, and so does one whose ends are the reverse of a pair already answered —
 * the far half of the same junction, which a breakend VCF writes as its own
 * record and a read pair as its own read. Two records stating the same ends
 * the same way round are two events over one pair of loci — two samples'
 * calls, two reads of a depth — and each answers, except where a record's own
 * span is the span it names: there the reverse of its ends is the pair
 * itself, so the first answers and the rest drop.
 */
export interface MateStep {
  type: 'mate'
}

/**
 * #api
 * One step over the features before a layer is encoded, named by `type` the
 * way GenomeSpy spells a transform; every step runs in order and the next
 * reads what the last answered.
 */
export type TransformStep =
  | FilterStep
  | FormulaStep
  | FlattenStep
  | CellsStep
  | BinStep
  | AggregateStep
  | WindowStep
  | CoverageStep
  | PileupStep
  | MateStep

export type CoreGetEncodedLayersArgs = {
  adapterConfig: Record<string, unknown>
  region: { refName: string; start: number; end: number; assemblyName: string }
  layers: LayerRequest[]
  /** The steps over the features, in order, before every layer encodes. */
  transform?: TransformStep[]
  /** Split the features after the shared steps, before each layer's own. */
  facet?: FacetSpec
  /**
   * The zoom the adapter reads at, for one with zoom levels (BigWig); absent
   * is full resolution.
   */
  bpPerPx?: number
  /**
   * What the adapter's `getFeatures` takes beside the region and the zoom, for
   * an adapter whose answer depends on more than those: the GWAS adapter reads
   * its LD join here.
   */
  opts?: object
  byteLimit?: number
  /**
   * Send the fetched features that name another end, `rootedJunctions`,
   * and each instance's `source` row: asked only under a view declaring
   * `readsJunctionRecords`, so no other mark fetch pays the scan. (The
   * variant worker, whose records are already parsed, scans every cell
   * fetch.)
   */
  junctions?: true
}

/**
 * #api
 * A row facet: split the features on `field`'s value, run `transform` and then
 * every layer's own steps over each section alone, and stack the sections,
 * each starting on the row after the one above it ends.
 */
export interface FacetSpec {
  field: FieldRef
  /**
   * Steps over each section's features, before each layer's steps: a `pileup`
   * here packs each section separately, and every layer then stands in the
   * packed rows.
   */
  transform?: TransformStep[]
}

/**
 * #api
 * One faceted section as the worker stacked it: its key, the row it starts on
 * and how many rows it holds.
 */
export interface FacetSection {
  key: string
  firstRow: number
  rowCount: number
}
