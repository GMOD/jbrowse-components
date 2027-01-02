import {
  categoricalColorScale,
  refNameColor,
  refNamePaletteColorAt,
} from '@jbrowse/core/ui/colors'
import { NO_CATEGORY_COLOR } from '@jbrowse/core/util/color'
import {
  cssColorToABGR,
  packAbgr,
  withAbgrAlpha,
} from '@jbrowse/core/util/colorBits'
import { sampleColorRamp } from '@jbrowse/core/util/colorRamp'
import { getOrCreate } from '@jbrowse/core/util/getOrCreate'
import { thresholdIndex } from '@jbrowse/core/util/thresholdScale'
import { rampMidT } from '@jbrowse/render-core/shaders/colorRampLut'

import { labelNumber } from './attributeValue.ts'
import {
  isAttributeLabels,
  rampNorm,
  resolveCategoricalMode,
  resolveNumericMode,
  strandLevels,
} from './colorRamps.ts'
import { colorSchemes } from './colorUtils.ts'
import { comparativeFilter } from './filterLanes.ts'
import { createOpacityFunction, fadedColor } from './opacityChannel.ts'
import { pickedOutIndex } from './pickOut.ts'

import type {
  AttributeRange,
  CategoricalMode,
  ContinuousMode,
  NumericMode,
  SyntenyColorPaint,
  ThresholdMode,
} from './colorRamps.ts'
import type { FilterExtras } from './filterLanes.ts'
import type { SyntenyOpacitySnapshot } from './syntenyOpacityConfigSchema.ts'
import type { ColorRampStop } from '@jbrowse/core/util/colorRamp'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'

/**
 * The per-feature color function both comparative views build from a fetch
 * payload: `color` plus the payload's lanes in, a packed-ABGR color per
 * feature index out.
 *
 * One module because the two views had drifted while each carried a comment
 * saying they could not. Chromosome painting was the visible one: this palette
 * with its laps is what a linear synteny view has used since a figure review
 * caught rice's twelve chromosomes colliding in nine hash buckets, and the
 * dotplot was still hashing — so the same two genomes were painted differently
 * by the two views, and the dotplot still had the collision. Continuous ramps
 * had drifted too, in a smaller way: the dotplot rebuilt its 256-entry LUT on
 * every recolor pass where synteny cached one per colormap.
 *
 * The opacity LEVEL is a render parameter — a shader uniform, `a * alpha` in
 * Canvas2D — never baked into these bytes; see `DotplotRenderState.alpha`.
 * Baking it in made an opacity drag recompute the whole color array and
 * re-upload the instance buffer once a frame. What these bytes do carry is a
 * field's FADE, each feature's share of that level (`opacityChannel`).
 */

// Missing data. NaN is the worker's sentinel on every numeric channel, and a
// track carrying an attribute on no feature at all has no array; both paint
// the no-value grey every other scale paints, rather than the ramp's bottom,
// so "no data" cannot be misread as "the lowest value".
export const MISSING_VALUE_COLOR = cssColorToABGR(NO_CATEGORY_COLOR)

/** The ribbon color while no field paints and the track names none: the match color. */
export const DEFAULT_RIBBON_CSS = colorSchemes.default.cigarColors.M

export const DEFAULT_RIBBON_COLOR = cssColorToABGR(DEFAULT_RIBBON_CSS)

// a row a text column leaves unlabelled is "in no group", not "no data", so it
// takes the one grey every categorical channel paints a value-less feature
export const UNLABELLED_COLOR = cssColorToABGR(NO_CATEGORY_COLOR)
const HIDDEN_UNLABELLED_COLOR = withAbgrAlpha(UNLABELLED_COLOR, 0)

/**
 * The palette color for a chromosome at `position` in its assembly, packed.
 *
 * The palette itself is core's (`refNamePaletteColorAt`), because the alignments
 * display's chromosome painting has to hand out the same colors — it used to
 * hash where this hands out, so the same contig took one color in a synteny view
 * and another in a pileup beside it.
 */
export function paletteColorAt(position: number) {
  return cssColorToABGR(refNamePaletteColorAt(position))
}

/**
 * Where a refName sits in an assembly's own order, alias-aware:
 * `Assembly.getRefNamePosition`. Undefined for a name the assembly lacks.
 */
export type RefNamePosition = (refName: string) => number | undefined

/**
 * A chromosome's own color, in place of the palette: the circular view paints
 * a ribbon in its chromosome's ideogram color (`Assembly.getRefNameColor`), so
 * the ribbon matches the arc it leaves. Undefined falls back to the palette.
 */
export type RefNameColor = (refName: string) => string | undefined

/**
 * #api
 * The `RefNamePosition` a chromosome-painting field hands its palette out by:
 * `query` reads the first of the alignment's two assemblies, `target` the
 * second. Undefined for any other field, and while that assembly loads.
 */
export function refNamePositionFor(
  field: string | undefined,
  [queryAssembly, targetAssembly]: readonly (string | undefined)[],
  assemblyManager: {
    get: (name: string) => { getRefNamePosition: RefNamePosition } | undefined
  },
): RefNamePosition | undefined {
  const name =
    field === 'query'
      ? queryAssembly
      : field === 'target'
        ? targetAssembly
        : undefined
  return name === undefined
    ? undefined
    : assemblyManager.get(name)?.getRefNamePosition
}

/**
 * #api
 * The CSS color chromosome painting gives a name, which the ribbons, the
 * off-screen marks and the note naming a pick all read. Where `paint` picks
 * names out (`pickOut.ts`), one left out takes `unknown`, and a picked one its
 * own color or the `range` entry in its place.
 */
export function nameColorOf({
  namePosition,
  nameColor,
  paint,
}: {
  namePosition?: RefNamePosition
  nameColor?: RefNameColor
  paint?: SyntenyColorPaint
}) {
  const own = (name: string) =>
    nameColor?.(name) ?? refNameColor(name, namePosition?.(name))
  const picked =
    paint?.unknown === undefined
      ? undefined
      : pickedOutIndex(paint.domain ?? [], namePosition)
  return picked
    ? (name: string) => {
        const i = picked(name)
        return i < 0
          ? paint?.unknown || NO_CATEGORY_COLOR
          : (paint?.range?.[i] ?? own(name))
      }
    : own
}

/**
 * Chromosome painting against a dictionary-encoded refName lane.
 *
 * BY POSITION IN THE ASSEMBLY when the caller can ask it, which both displays
 * can — through the relevant axis' assembly, alias-aware, since the dictionary
 * holds the FILE's spelling (`1` against a canonical `chr1`). So the
 * palette is handed out rather than hashed into, and a genome cannot paint two
 * of its chromosomes the same color the way a hash does. `refNameColor` is that
 * rule and its fallback; see it for what the hash costs.
 *
 * The dictionary is at most a scaffold count long, so its colors resolve once
 * into a LUT and the per-feature path is a double array index — no hash and no
 * Map probe. It used to hash each name and memoize in a `Map<string, number>`,
 * i.e. rebuild the dictionary the worker now ships, once per recolor pass.
 */
export function makeNameColorFunction(
  dict: readonly string[],
  ids: Uint32Array,
  namePosition?: RefNamePosition,
  nameColor?: RefNameColor,
  paint?: SyntenyColorPaint,
) {
  const colorOf = nameColorOf({ namePosition, nameColor, paint })
  const lut = Uint32Array.from(dict, name => cssColorToABGR(colorOf(name)))
  return (index: number) => lut[ids[index]!]!
}

// Not core's `buildColorRampLut`, which keeps each stop's alpha: a ribbon's
// opacity is its own channel, so a translucent declared range must not fade it.
function buildLut(stops: readonly ColorRampStop[]) {
  const lut = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    const [r, g, b] = sampleColorRamp(stops, i / 255)
    lut[i] = packAbgr(r, g, b, 255)
  }
  return lut
}

// One LUT per stop list, cached by the list itself rather than by field:
// several fields share viridis, and a column has no fixed identity to key on.
// Built a handful of times for the life of the process, where the dotplot used
// to rebuild one per recolor pass.
const lutCache = new WeakMap<readonly ColorRampStop[], Uint32Array>()

/**
 * The whole continuous family in one function. A mode supplies its attribute,
 * its colormap and its domain, so a new measurement needs no arm in the switch
 * below.
 */
export function makeContinuousColorFunction(
  mode: ContinuousMode,
  attributes: Record<string, Float32Array>,
  missing = MISSING_VALUE_COLOR,
) {
  const values = attributes[mode.attribute]
  const lut = getOrCreate(lutCache, mode.stops, () => buildLut(mode.stops))
  return (index: number) => {
    const value = values?.[index]
    if (value === undefined || !Number.isFinite(value)) {
      return missing
    }
    // Clamped on both ends before truncating, and against the float rather than
    // an already-`| 0`'d int: an index past the LUT, or a negative one, reads
    // `undefined`, which a Uint32Array store writes as 0, a transparent black
    // feature, silently.
    const t = rampMidT(rampNorm(mode, value), mode.midNorm ?? 0.5)
    const norm = Math.max(0, Math.min(255, t * 255))
    return lut[(norm + 0.5) | 0]!
  }
}

/**
 * A threshold's bins in one function: each value's bin is an index into its
 * colors. The values are float32, so each cut compares as one: 0.7 in the
 * file is at a cut of 0.7.
 */
export function makeThresholdColorFunction(
  mode: ThresholdMode,
  attributes: Record<string, Float32Array>,
  missing = MISSING_VALUE_COLOR,
) {
  const values = attributes[mode.attribute]
  const lut = Uint32Array.from(mode.colors, cssColorToABGR)
  const cuts = mode.cuts.map(Math.fround)
  return (index: number) => {
    const value = values?.[index]
    return value === undefined || !Number.isFinite(value)
      ? missing
      : lut[thresholdIndex(value, cuts)]!
  }
}

/**
 * A number's color through whichever scale its mode names, a row with no
 * number painting `missing`: the scale's `invalid` where written.
 */
export function makeNumericColorFunction(
  mode: NumericMode,
  attributes: Record<string, Float32Array>,
  missing = MISSING_VALUE_COLOR,
) {
  return mode.scale === 'threshold'
    ? makeThresholdColorFunction(mode, attributes, missing)
    : makeContinuousColorFunction(mode, attributes, missing)
}

const dealtScales = new WeakMap<
  readonly string[],
  {
    mode: Pick<CategoricalMode, 'domain' | 'palette' | 'scheme' | 'colors'>
    scale: (label: string) => string
  }
>()

// The labels dealt in the order the view first saw them, each skipping the
// colors dealt before it; the list only grows, so a label keeps its color
// as others arrive.
function dealtScale(mode: CategoricalMode) {
  const cached = dealtScales.get(mode.seen)
  if (
    cached?.mode.domain === mode.domain &&
    cached.mode.palette === mode.palette &&
    cached.mode.scheme === mode.scheme &&
    cached.mode.colors === mode.colors
  ) {
    return cached.scale
  }
  const scale = categoricalColorScale(
    mode.domain,
    mode.palette,
    new Map(),
    mode.scheme,
  )
  for (const label of mode.seen) {
    if (label !== '' && mode.colors[label] === undefined) {
      scale(label)
    }
  }
  dealtScales.set(mode.seen, { mode, scale })
  return scale
}

/**
 * The color a label paints: the file's own if the row carried one, else the
 * one core's categorical channel deals it under the declared domain and range
 * (ADR-205), in the order the view first saw the labels.
 */
/** Whether `label` takes the mode's `unknown` color, `domain` leaving it out. */
export function paintsUnknown(mode: CategoricalMode, label: string) {
  return (
    mode.unknown !== undefined && label !== '' && !mode.domain.includes(label)
  )
}

export function categoricalColor(mode: CategoricalMode, label: string) {
  return paintsUnknown(mode, label)
    ? mode.unknown || NO_CATEGORY_COLOR
    : (mode.colors[label] ??
        (label === '' ? NO_CATEGORY_COLOR : dealtScale(mode)(label)))
}

/**
 * One color per distinct label of a text column. The fetch's own label list is
 * the dictionary its channel indexes; the view-wide mode decides the colors.
 */
export function makeCategoricalColorFunction(
  mode: CategoricalMode,
  attributes: Record<string, Float32Array>,
  fetchRanges: Record<string, AttributeRange>,
  unlabelledColor = UNLABELLED_COLOR,
) {
  const values = attributes[mode.attribute]
  const fetchRange = fetchRanges[mode.attribute]
  const colorOf = (label: string) =>
    cssColorToABGR(categoricalColor(mode, label))
  if (!fetchRange || !isAttributeLabels(fetchRange)) {
    const byNumber = new Map<number, number>()
    for (const label of mode.labels) {
      const key = Math.fround(labelNumber(label))
      if (!Number.isNaN(key) && !byNumber.has(key)) {
        byNumber.set(key, colorOf(label))
      }
    }
    return (index: number) => {
      const value = values?.[index]
      return (
        (value === undefined ? undefined : byNumber.get(value)) ??
        unlabelledColor
      )
    }
  }
  const lut = Uint32Array.from(fetchRange.labels, colorOf)
  return (index: number) => {
    const value = values?.[index]
    return value === undefined || Number.isNaN(value)
      ? unlabelledColor
      : (lut[value] ?? unlabelledColor)
  }
}

/** The payload lanes a color function reads, common to both views' fetches. */
export interface ColorFunctionInputs {
  strands: Int8Array
  refNameDict: readonly string[]
  refNameIds: Uint32Array
  mateRefNameDict: readonly string[]
  mateRefNameIds: Uint32Array
  // every per-feature channel by name, which is what an attribute mode
  // indexes. The named presets are aliases into this, not separate arrays.
  attributes: Record<string, Float32Array>
  // this fetch's own span or label list per channel: a text column's values
  // above index into its `labels`
  attributeRanges: Record<string, AttributeRange>
}

/**
 * The color `field` resolved to a packed-ABGR color per FEATURE index:
 * undefined paints `defaultColor`, the structural fields what an alignment is, a preset
 * or column its ramp or label palette.
 *
 * `defaultColor` is the one thing the two views legitimately disagree on: a
 * synteny ribbon's unpainted state is the red match block, a dotplot point's is
 * plain black (`colorSchemes.default.pointColor`, its conventional line color).
 * Everything above it is shared. 'reference' never arrives: each display
 * resolves it to query or target first (its `paintedField`).
 *
 * `opacity` fades each color's alpha byte by its share of the opacity level,
 * so every view that paints through here fades alike. An alignment `filter`
 * rejects paints at zero alpha, which every reader of these colors already
 * skips: the draw, the hit test, the SVG export and the tables.
 */
export function createComparativeColorFunction(
  args: ComparativeColorArgs & {
    opacity?: SyntenyOpacitySnapshot
    filter?: readonly FieldPredicate[]
    filterExtras?: FilterExtras
  },
): (index: number) => number {
  const paint = paintFunction(args)
  const fade = args.opacity
    ? createOpacityFunction({
        setting: args.opacity,
        attributes: args.data.attributes,
        viewRanges: args.attributeRanges,
        fetchRanges: args.data.attributeRanges,
      })
    : undefined
  const faded = fade
    ? (index: number) => fadedColor(paint(index), fade(index))
    : paint
  const passes = comparativeFilter(args.filter, args.data, args.filterExtras)
  return passes ? index => (passes(index) ? faded(index) : 0) : faded
}

interface ComparativeColorArgs {
  field: string | undefined
  data: ColorFunctionInputs
  // the display's slot in the view's track palette; only read under 'track'
  trackColor: string
  defaultColor: number
  // Where a refName sits in the assembly the chromosome-painting modes key on,
  // so a feature's color can be that chromosome's position rather than a hash
  // bucket. Only the display knows it — the assembly is a session fact, not
  // something in the feature data — so it is passed in rather than derived.
  namePosition?: RefNamePosition
  // a chromosome's own color, ahead of the palette `namePosition` indexes
  nameColor?: RefNameColor
  // The domain a column's ramp scales to. A VIEW-level input, like
  // `namePosition` and for the same reason: a fetch's payload knows only the span
  // of the slice it holds, and painting from that re-maps every feature onto
  // the ramp each time the window rolls over — a ribbon in the middle of the
  // ramp turns into one at the bottom while the reader is scrolling, without
  // its value having changed. The view accumulates the span it has seen
  // (`TrackColorsMixin.attributeRanges`), which only ever widens, and hands it
  // down here. The named presets carry their own fixed domains and ignore this.
  attributeRanges: Record<string, AttributeRange>
  // a text column's unlabelled rows drawn at zero alpha, so a categorical mode
  // shows only the rows that carry a label
  hideUnlabelled?: boolean
  // what `color` declares over a field's own scale
  paint?: SyntenyColorPaint
}

// A fetch that met text in a column holds label indices; a ramp written over
// it reads each label's number, its text labels as missing.
function numericLanes(attribute: string, data: ColorFunctionInputs) {
  const values = data.attributes[attribute]
  const range = data.attributeRanges[attribute]
  if (!values || !range || !isAttributeLabels(range)) {
    return data.attributes
  }
  const numbers = range.labels.map(labelNumber)
  return {
    [attribute]: values.map(i => (Number.isNaN(i) ? i : numbers[i]!)),
  }
}

function paintFunction({
  field,
  data,
  trackColor,
  defaultColor,
  namePosition,
  nameColor,
  attributeRanges,
  hideUnlabelled = false,
  paint,
}: ComparativeColorArgs): (index: number) => number {
  switch (field) {
    case undefined:
      return () => defaultColor
    // One flat color for every alignment in this track, so overlaid tracks are
    // told apart by hue rather than all painting the conventional default.
    case 'track': {
      const packed = cssColorToABGR(trackColor)
      return () => packed
    }
    case 'strand': {
      const [forward, reverse] = strandLevels(paint ?? {}).map(level =>
        cssColorToABGR(level.color),
      )
      return index => (data.strands[index] === -1 ? reverse! : forward!)
    }
    case 'query':
      return makeNameColorFunction(
        data.refNameDict,
        data.refNameIds,
        namePosition,
        nameColor,
        paint,
      )
    case 'target':
      return makeNameColorFunction(
        data.mateRefNameDict,
        data.mateRefNameIds,
        namePosition,
        nameColor,
        paint,
      )
  }
  // Every number in one arm, preset or column, ramp or bins, so the switch
  // above does not grow per measurement.
  const numeric = resolveNumericMode(field, attributeRanges, paint)
  if (numeric) {
    return makeNumericColorFunction(
      numeric,
      numericLanes(numeric.attribute, data),
      paint?.invalid ? cssColorToABGR(paint.invalid) : MISSING_VALUE_COLOR,
    )
  }
  const categorical = resolveCategoricalMode(field, attributeRanges, paint)
  return categorical
    ? makeCategoricalColorFunction(
        categorical,
        data.attributes,
        data.attributeRanges,
        hideUnlabelled
          ? HIDDEN_UNLABELLED_COLOR
          : paint?.invalid
            ? cssColorToABGR(paint.invalid)
            : UNLABELLED_COLOR,
      )
    : () => defaultColor
}
