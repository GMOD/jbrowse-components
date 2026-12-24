/**
 * Where a mark's color is worked out (ADR-202).
 *
 * The worker holds the features, so it reads from each one only the raw data
 * a color needs: a category's key, or a number. This module, on the main
 * thread, turns that data into colors through the config. An edit that only
 * changes how data maps to color — a constant, a palette, a domain, a
 * threshold's cuts, a ramp's ends — then recolors what is already loaded and
 * fetches nothing.
 *
 * For example, `color: { field: 'type', scale: { type: 'ordinal' } }` asks the worker
 * for each feature's index into the types it met, and an edit to `scale.range`
 * repaints those indexes here. A ramp over `score` on a bar whose `y` is
 * `score` asks the worker for nothing extra: it reads the heights the bar
 * already has.
 */
import {
  categoricalField,
  dealKeyColors,
} from '@jbrowse/core/util/categoricalField'
import { cssColorToABGR } from '@jbrowse/core/util/colorBits'
import { IDENTITY_SCALE, identityFieldOf } from '@jbrowse/core/util/colorScale'
import { isJexl } from '@jbrowse/core/util/jexlStrings'
import {
  DEFAULT_MARK_COLOR,
  continuousColorScale,
} from '@jbrowse/core/util/markEncoding'
import { scaleExtent } from '@jbrowse/core/util/quantileExtent'
import { thresholdCuts } from '@jbrowse/core/util/thresholdScale'
import {
  colorSettingOf,
  featureColorEncoding,
  paintedColorEncoding,
} from '@jbrowse/display-kit/colorConfigSchema'
import { heldColorSlots } from '@jbrowse/display-kit/heldColorSlots'
import { MAX_COLOR_CUTS } from '@jbrowse/render-core/shaders/markColorConsts'

import { paintedColorNode, saysColor } from './inheritedColor.ts'
import { keptInstances } from './keptInstances.ts'
import { paintScaleOf } from './legend.ts'
import { plotsValue } from './markSpecs.ts'

import type { MarkConfig } from './configSchema.ts'
import type { MarkColorConfig } from './inheritedColor.ts'
import type { MarkRegionData } from './markList.ts'
import type { MarkLane } from './markSpecs.ts'
import type { StepChannels } from './stepChannels.ts'
import type { HeldSlots } from '@jbrowse/core/ui/colors'
import type {
  CategoricalRef,
  ColorScaleTable,
  ContinuousRef,
  EncodedChannels,
  MarkColorEncoding,
  ThresholdRef,
} from '@jbrowse/core/util/markEncoding'
import type { MarkColorScale } from '@jbrowse/render-core/marks'

/** A color over a number: a ramp, or a threshold's bands. */
export type ValueColor = ContinuousRef | ThresholdRef

/**
 * A category a key row hides: a value of the field a categorical color
 * reads, or under an identity color (`field` `''`) a color its `domain`
 * lists.
 */
export interface HiddenCategory {
  field: string
  value: string
}

/** How a mark's color is worked out: one of five ways. */
export type ColorSource =
  /** One color for every feature; the worker reads nothing for it. */
  | { kind: 'constant'; color: number }
  /**
   * A color per category; the worker sends each feature's category as an
   * index into the categories it met, and each is painted here through the
   * config's `domain` and `range`, dealt into `held` (`heldColorSlots`).
   * A category in `hidden` drops its instances.
   */
  | {
      kind: 'categories'
      encoding: CategoricalRef & { range?: string[] }
      held?: HeldSlots
      hidden?: string[]
    }
  /**
   * A ramp or threshold over a number; the worker sends the numbers, unless
   * they are the `y` values the mark already plots (`fromY`).
   */
  | { kind: 'numbers'; encoding: ValueColor; fromY: boolean }
  /** A `jexl:` expression the worker evaluates per feature into a color. */
  | { kind: 'expression'; encoding: string }
  /**
   * Each feature's own color (ADR-166), the CSS color `field` holds or else
   * its BED color; the worker sends each feature's color as an index into
   * the colors it met, a feature carrying none in the mark's default.
   * `domain` and `names` are the key's alone; a color in `hidden`, packed,
   * drops its instances. `strict`, a display's unset color (`unsetColor`),
   * reads a placeholder black as no color.
   */
  | {
      kind: 'identity'
      field?: string
      domain: string[]
      hidden?: number[]
      strict?: true
    }

/**
 * Each feature's BED color, strictly: what a display's unset color paints
 * where the display's `unsetColor` says the file's colors (ADR-265).
 */
export const FILE_COLOR: ColorSource = {
  kind: 'identity',
  domain: [],
  strict: true,
}

/**
 * `owner` is the display holding the mark, whose track's ordinal colors
 * deal into one set of slots; a caller that only asks the worker leaves it
 * out, as it does `hidden`, the categories the key hides. `inherited` is the
 * display's color a mark saying none paints through (`paintedColorNode`),
 * and `unset` what a mark paints where neither names one, the default mark
 * color where it is undefined.
 */
export function markColorOf(
  mark: MarkConfig,
  channels: StepChannels,
  owner?: object,
  hidden: readonly HiddenCategory[] = [],
  inherited?: MarkColorConfig,
  unset?: ColorSource,
): ColorSource {
  const painted = paintedColorNode(mark, inherited)
  return unset && !saysColor(painted)
    ? unset
    : colorSourceOf(mark, channels, painted, owner, hidden)
}

function colorSourceOf(
  mark: MarkConfig,
  channels: StepChannels,
  painted: MarkColorConfig,
  owner: object | undefined,
  hidden: readonly HiddenCategory[],
): ColorSource {
  const setting = colorSettingOf(painted)
  const hiddenOf = (field: string) =>
    hidden.filter(h => h.field === field).map(h => h.value)
  const field = identityFieldOf(setting)
  if (
    field !== undefined ||
    (setting.scale.type === IDENTITY_SCALE && setting.value === undefined)
  ) {
    const colors = hiddenOf('').map(value => cssColorToABGR(value))
    return {
      kind: 'identity',
      ...(field === undefined ? {} : { field }),
      domain: [...setting.scale.domain],
      ...(colors.length > 0 ? { hidden: colors } : {}),
    }
  }
  // a key's names change what the legend says, not what any feature paints
  const encoding = paintedColorEncoding(featureColorEncoding(setting))
  if (typeof encoding !== 'object') {
    const value = encoding ?? DEFAULT_MARK_COLOR
    return isJexl(value)
      ? { kind: 'expression', encoding: value }
      : { kind: 'constant', color: cssColorToABGR(value) }
  }
  if (encoding.scale === 'ordinal') {
    const values = hiddenOf(encoding.field)
    return {
      kind: 'categories',
      encoding,
      held: owner && heldColorSlots(owner, encoding),
      ...(values.length > 0 ? { hidden: values } : {}),
    }
  }
  const y = mark.encoding.y || channels.y
  return {
    kind: 'numbers',
    encoding,
    fromY: plotsValue(mark.mark.type) && !!y && encoding.field === y,
  }
}

/** {@link markColorOf} for each mark of a list, over its `markChannelsOf`. */
export function markColorsOf(
  marks: readonly MarkConfig[],
  channels: readonly StepChannels[],
  owner?: object,
  hidden: readonly HiddenCategory[] = [],
  inherited?: MarkColorConfig,
  unset?: ColorSource,
) {
  return marks.map((m, i) =>
    markColorOf(m, channels[i]!, owner, hidden, inherited, unset),
  )
}

/**
 * What the color asks the worker to read: a `jexl:` expression whole, a
 * scale's field alone, and `DEFAULT_MARK_COLOR` where it reads nothing, which
 * the encoder ignores with no color lane to fill. A number field is asked
 * for as a threshold with no cuts: that reads the numbers and flags missing
 * ones without building a ramp, whose cached lookup table would be copied on
 * every fetch.
 */
export function wireColorOf(color: ColorSource): MarkColorEncoding {
  switch (color.kind) {
    case 'expression':
      return color.encoding
    case 'identity':
      return {
        scale: IDENTITY_SCALE,
        ...(color.field === undefined ? {} : { field: color.field }),
        ...(color.strict ? { strict: true as const } : {}),
      }
    case 'categories':
      return { field: color.encoding.field, scale: 'ordinal' }
    case 'numbers':
      return color.fromY
        ? DEFAULT_MARK_COLOR
        : { field: color.encoding.field, scale: 'threshold' }
    case 'constant':
      return DEFAULT_MARK_COLOR
  }
}

/** The lanes the worker fills for the color. */
export function colorLanesOf(color: ColorSource): MarkLane[] {
  switch (color.kind) {
    case 'constant':
      return []
    case 'expression':
      return ['color']
    case 'categories':
    case 'identity':
      return ['colorKey']
    case 'numbers':
      return color.fromY ? [] : ['colorValue']
  }
}

// The table the legend, the hover and the shaders read for a ramp or
// threshold, built from the config and the region's numbers, keeping which
// missing or non-numeric values the worker met.
function numberScaleTable(
  values: Float32Array,
  count: number,
  color: ValueColor,
  read: ColorScaleTable | undefined,
): ColorScaleTable {
  const met = {
    ...(read && 'missing' in read && read.missing ? { missing: true } : {}),
    ...(read && 'notNumber' in read && read.notNumber
      ? { notNumber: true }
      : {}),
    ...(color.invalid ? { invalid: color.invalid } : {}),
  }
  if (color.scale === 'threshold') {
    return {
      kind: 'threshold',
      field: color.field,
      // the GPU holds this many cuts, so the key lists only bands that paint
      domain: thresholdCuts(color.domain ?? []).slice(0, MAX_COLOR_CUTS),
      ...(color.range ? { range: [...color.range] } : {}),
      ...met,
    }
  }
  const extent = scaleExtent(values, count, color.scale, color.domainQuantile)
  const { domain, lut } = continuousColorScale(color, extent)
  const { domainMin, domainMax, domainMid, domainQuantile, range, scheme } =
    color
  return {
    kind: 'ramp',
    field: color.field,
    scale: color.scale,
    domain,
    pinned: [domainMin !== undefined, domainMax !== undefined],
    ...(domainMid === undefined ? {} : { domainMid }),
    ...(range ? { range: [...range] } : {}),
    ...(scheme ? { scheme } : {}),
    ...(color.reverse ? { reverse: true } : {}),
    extent,
    ...(domainQuantile !== undefined && domainQuantile < 1
      ? {
          quantile: domainQuantile,
          extremes: scaleExtent(values, count, color.scale),
        }
      : {}),
    lut,
    ...met,
  }
}

// Each feature's category key, looked up in the worker's list of the keys it
// met, painted through the config's domain and range, the list reordered to
// the config's domain for the legend. Keys of another field, or with no
// ordinal config, take the field's own default colors.
function colorByKeys<L extends EncodedChannels>(
  layer: L,
  keys: Uint32Array,
  encoding?: CategoricalRef & { range?: string[] },
  held?: HeldSlots,
  hidden: readonly string[] = [],
): L {
  const read = layer.scale
  if (read?.kind !== 'categorical') {
    return layer
  }
  const { field } = read
  const own = encoding?.field === field ? encoding : undefined
  const declared = categoricalField(field, {
    domain: own?.domain?.map(String),
    range: own?.range,
    held: own && held,
    unknown: own?.unknown,
    invalid: own?.invalid,
    scheme: own?.scheme,
  })
  dealKeyColors(
    declared,
    read.entries.map(e => e.value),
  )
  const palette = Uint32Array.from(read.entries, e =>
    cssColorToABGR(declared.color(e.value)),
  )
  const color = new Uint32Array(layer.count)
  for (let k = 0; k < layer.count; k++) {
    color[k] = palette[keys[k]!]!
  }
  const isHidden = read.entries.map(e => hidden.includes(e.value))
  const entries = read.entries
    .map((e, i) => ({
      value: e.value,
      color: palette[i]!,
      ...(isHidden[i] ? { hidden: true } : {}),
    }))
    .sort((a, b) => declared.compare(a.value, b.value))
  return withoutHidden(
    {
      ...layer,
      color,
      colorKey: undefined,
      scale: {
        kind: 'categorical',
        field,
        domain: [...declared.domain],
        ...(own?.range ? { range: [...own.range] } : {}),
        ...(read.numericKeys ? { numericKeys: true } : {}),
        entries,
      },
    },
    keys,
    isHidden,
  )
}

// The instances whose key is hidden dropped, and the layer as it is while
// none is.
function withoutHidden<L extends EncodedChannels>(
  layer: L,
  keys: Uint32Array,
  isHidden: readonly boolean[],
) {
  if (!isHidden.includes(true)) {
    return layer
  }
  const keep = new Uint8Array(layer.count)
  for (let k = 0; k < layer.count; k++) {
    keep[k] = isHidden[keys[k]!] ? 0 : 1
  }
  return keptInstances(layer, keep)
}

// Each feature's own color off its key, the table keeping the key's `domain`.
function colorByOwnColors<L extends EncodedChannels>(
  layer: L,
  keys: Uint32Array,
  domain: string[] = [],
  hidden: readonly number[] = [],
): L {
  const read = layer.scale
  if (read?.kind !== 'identity') {
    return layer
  }
  const color = new Uint32Array(layer.count)
  for (let k = 0; k < layer.count; k++) {
    color[k] = read.entries[keys[k]!]!.color
  }
  const isHidden = read.entries.map(e => hidden.includes(e.color))
  const entries = read.entries.map((e, i) =>
    isHidden[i] ? { ...e, hidden: true } : e,
  )
  return withoutHidden(
    {
      ...layer,
      color,
      colorKey: undefined,
      scale: { ...read, domain, entries },
    },
    keys,
    isHidden,
  )
}

const DEFAULT_ABGR = cssColorToABGR(DEFAULT_MARK_COLOR)

/**
 * Set on a layer colored from data the worker read for an earlier `color`
 * declaration: a region its refetch has not reached yet, or never will while
 * it stays off screen. It paints from what it holds, keys through their
 * field's default colors and numbers through a linear ramp over themselves,
 * and stays out of the legend and the hover's color row, so the mark's scale
 * and key come only from regions read for the declaration as it now stands.
 */
export interface HeldColor {
  heldColor?: boolean
}

// Colors a layer the worker read for an earlier `color` declaration from
// what it holds, and flags it `heldColor`: keys in their field's default
// colors, numbers through a linear ramp over themselves, and the default
// color where it holds no color data. An expression's packed colors stay as
// they came and unflagged: they carry no table for the key or the scale to
// take.
function colorAsHeld<L extends EncodedChannels>(layer: L): L {
  const read = layer.scale
  if (layer.colorKey) {
    return {
      ...(read?.kind === 'identity'
        ? colorByOwnColors(layer, layer.colorKey)
        : colorByKeys(layer, layer.colorKey)),
      heldColor: true,
    }
  }
  if (layer.colorValue && read) {
    const ramp: ContinuousRef = { field: read.field, scale: 'linear' }
    return {
      ...layer,
      heldColor: true,
      scale:
        layer.count > 0
          ? numberScaleTable(layer.colorValue, layer.count, ramp, read)
          : undefined,
    }
  }
  return layer.color === undefined && !layer.colorValue
    ? { ...layer, heldColor: true, color: DEFAULT_ABGR }
    : layer
}

/**
 * The scale a layer paints through: the mark's, for a layer read for the
 * color as it now stands; its own table, for one still holding an earlier
 * declaration's data (`heldColor`); and none for a layer painting packed
 * colors, a constant or a lane of them, which it paints as they are.
 */
export function layerColorScale(
  layer: (EncodedChannels & HeldColor) | undefined,
  markScale: MarkColorScale | undefined,
) {
  return layer?.colorValue
    ? layer.heldColor
      ? paintScaleOf(layer.scale)
      : markScale
    : undefined
}

/**
 * One layer, as the worker sent it, with its color worked out from `color`:
 * the color lane and scale table the painters, the legend and the hover read.
 * Exported for multi-way synteny's lane tracks, which hold layers outside a
 * region.
 */
export function withMarkColor<L extends EncodedChannels>(
  layer: L,
  color: ColorSource,
): L {
  switch (color.kind) {
    case 'expression':
      return layer.color === undefined ? colorAsHeld(layer) : layer
    case 'constant':
      return layer.color === color.color &&
        !layer.colorValue &&
        !layer.colorKey &&
        !layer.scale
        ? layer
        : {
            ...layer,
            color: color.color,
            colorValue: undefined,
            colorKey: undefined,
            scale: undefined,
          }
    case 'categories':
      return layer.colorKey &&
        layer.scale?.kind === 'categorical' &&
        layer.scale.field === color.encoding.field
        ? colorByKeys(
            layer,
            layer.colorKey,
            color.encoding,
            color.held,
            color.hidden,
          )
        : colorAsHeld(layer)
    case 'identity':
      return layer.colorKey && layer.scale?.kind === 'identity'
        ? colorByOwnColors(layer, layer.colorKey, color.domain, color.hidden)
        : colorAsHeld(layer)
    case 'numbers': {
      const { fromY, encoding } = color
      const read = layer.scale
      const values = fromY ? layer.y : layer.colorValue
      if (!values || (!fromY && read?.field !== encoding.field)) {
        return colorAsHeld(layer)
      }
      // the worker's missing-value flags count only where it read this field
      const met = read?.field === encoding.field ? read : undefined
      return {
        ...layer,
        color: undefined,
        colorValue: values,
        colorKey: undefined,
        scale:
          layer.count > 0
            ? numberScaleTable(values, layer.count, encoding, met)
            : undefined,
      }
    }
  }
}

/**
 * Every layer of a region colored as `withMarkColor` colors one,
 * and the region itself where nothing changed. The display runs this once per
 * region and per set of colors, before anything else reads the region.
 */
export function withMarkColors(
  region: MarkRegionData,
  colors: readonly ColorSource[],
): MarkRegionData {
  const layers = region.layers.map((layer, i) => {
    const color = colors[i]
    return color ? withMarkColor(layer, color) : layer
  })
  return layers.every((layer, i) => layer === region.layers[i])
    ? region
    : { ...region, layers }
}
