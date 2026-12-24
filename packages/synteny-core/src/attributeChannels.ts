import { parseAttributeValue } from './attributeValue.ts'
import { dnDsRatio } from './colorRamps.ts'

import type { AttributeRange } from './colorRamps.ts'
import type { Feature } from '@jbrowse/core/util'

/**
 * The per-feature channels a color-by mode can paint.
 *
 * The presets are always collected, because their modes exist whatever the
 * data is. Anything else comes from the track's own declaration — an ortholog
 * table's `attributeColumns` — rather than from whatever keys the features
 * happen to carry: a whole-genome PAF puts every `xx:i:` tag (NM, ms, AS, nn,
 * rl) on every feature, and shipping a Float32Array per tag over millions of
 * rows would cost tens of megabytes to offer modes nobody asked for.
 *
 * Collecting the declared set up front rather than the selected one is what
 * keeps switching modes free: colors are recomputed on the main thread, so a
 * channel that is already in hand costs no refetch.
 *
 * A declared column is numeric until a feature carries text in it, and a
 * missing-value sentinel (`nan`, `Inf`, `-`, `.`) is no value rather than text.
 * Text interns
 * into the channel's label list and writes its index into the same Float32Array
 * (exact to 2^24), so the payload has one shape either way; the channel then
 * reports its labels rather than a span, and a numeric cell seen after that
 * interns as its string form.
 */
export const PRESET_ATTRIBUTES = [
  'identity',
  'meanIdentity',
  'mappingQual',
  'dnds',
  'syntenicDepth',
] as const

// The columns an adapter type puts on every feature without being asked: an
// MCScan `.anchors` pair's collinear block and that block's gene span.
const BUILT_IN_COLUMNS: Record<string, readonly string[]> = {
  MCScanAnchorsAdapter: ['block', 'blockSpan'],
}

// `attributeColumns` names an ortholog table's extra columns or a PAF's tags; a
// composed adapter (MultiPairwiseSyntenyAdapter) declares its children's. Read
// straight off the adapter config the worker was handed: it is a declared,
// bounded list, and reaching for it here means no extra RPC argument to thread
// from the display and keep in sync.
export function declaredAttributes(adapterConfig: unknown): string[] {
  if (typeof adapterConfig !== 'object' || adapterConfig === null) {
    return []
  }
  const builtIn =
    'type' in adapterConfig && typeof adapterConfig.type === 'string'
      ? (BUILT_IN_COLUMNS[adapterConfig.type] ?? [])
      : []
  const own =
    'attributeColumns' in adapterConfig &&
    Array.isArray(adapterConfig.attributeColumns)
      ? adapterConfig.attributeColumns.filter(x => typeof x === 'string')
      : []
  const children =
    'subadapters' in adapterConfig && Array.isArray(adapterConfig.subadapters)
      ? adapterConfig.subadapters.flatMap(child => declaredAttributes(child))
      : []
  return [...new Set([...builtIn, ...own, ...children])]
}

/**
 * The reserved column carrying a label's color. It is declared in
 * `attributeColumns` so the adapter parses it, but no menu offers it as a mode.
 */
export const COLOR_COLUMN = 'color'

export function colorableColumns(declared: readonly string[]) {
  return declared.filter(column => column !== COLOR_COLUMN)
}

/**
 * One channel: its Float32Array, plus the range it has covered so far.
 *
 * The range rides on the channel rather than in a name-keyed map beside it
 * because both workers write every channel of every feature, which makes this
 * their innermost loop. Reaching a channel by name cost a dictionary lookup for
 * the buffer and a `Map.get`/`Map.set` pair for each end of the range, per
 * channel per feature — over a whole-genome fetch, millions of hash lookups to
 * write one float per preset.
 */
export interface AttributeChannel {
  name: string
  array: Float32Array
  min: number
  max: number
  labels: string[]
  labelIndex: Map<string, number>
  labelColors: Record<string, string>
  /** a declared column's distinct numbers by their float32 form, until too many */
  distinct: Map<number, number> | undefined
}

/** The most distinct numbers a column reports, past which it reports none. */
export const MAX_DISTINCT_VALUES = 1024

const PRESET_NAMES: ReadonlySet<string> = new Set(PRESET_ATTRIBUTES)

function noteDistinct(channel: AttributeChannel, index: number, value: number) {
  const { distinct } = channel
  const key = channel.array[index]!
  if (distinct && !distinct.has(key)) {
    if (distinct.size >= MAX_DISTINCT_VALUES) {
      channel.distinct = undefined
    } else {
      distinct.set(key, value)
    }
  }
}

/** Read `name` off a feature as a number, NaN for anything that is not one. */
export function readAttribute(feature: Feature, name: string) {
  const value = parseAttributeValue(feature.get(name))
  return typeof value === 'number' ? value : Number.NaN
}

/**
 * Write one feature's value into a channel, tracking the range as it goes.
 * Both workers call this per channel per feature, so it takes the resolved
 * channel rather than its name.
 */
export function writeAttribute(
  channel: AttributeChannel,
  index: number,
  value: number,
) {
  channel.array[index] = value
  if (Number.isFinite(value)) {
    if (value < channel.min) {
      channel.min = value
    }
    if (value > channel.max) {
      channel.max = value
    }
  }
}

function fileColor(feature: Feature) {
  const color: unknown = feature.get(COLOR_COLUMN)
  return typeof color === 'string' && color !== '' ? color : undefined
}

function internLabel(
  channel: AttributeChannel,
  label: string,
  color: string | undefined,
) {
  if (color !== undefined && channel.labelColors[label] === undefined) {
    channel.labelColors[label] = color
  }
  const known = channel.labelIndex.get(label)
  if (known !== undefined) {
    return known
  }
  const index = channel.labels.length
  channel.labels.push(label)
  channel.labelIndex.set(label, index)
  return index
}

/**
 * Write whatever the feature carries under the channel's name: a number as
 * itself, text as its label index, anything else as missing.
 */
export function writeFeatureAttribute(
  channel: AttributeChannel,
  index: number,
  feature: Feature,
) {
  const value = parseAttributeValue(feature.get(channel.name))
  if (typeof value === 'string') {
    if (channel.labels.length === 0 && Number.isFinite(channel.min)) {
      // numbers already written read as label indices from here on, so they
      // become labels of their own
      for (let i = 0; i < index; i++) {
        const earlier = channel.array[i]!
        if (Number.isFinite(earlier)) {
          channel.array[i] = internLabel(
            channel,
            String(channel.distinct?.get(earlier) ?? earlier),
            undefined,
          )
        }
      }
    }
    channel.array[index] = internLabel(channel, value, fileColor(feature))
  } else if (channel.labels.length > 0 && typeof value === 'number') {
    channel.array[index] = internLabel(
      channel,
      String(value),
      fileColor(feature),
    )
  } else {
    writeAttribute(channel, index, value ?? Number.NaN)
    if (value !== undefined) {
      noteDistinct(channel, index, value)
    }
  }
}

/**
 * Allocate one Float32Array per channel, fill it as features are visited, and
 * report the span or the label list each one actually covered.
 *
 * NaN is the missing-value sentinel every consumer reads, so a channel a
 * feature does not carry is not zero, and a negative value is a value. The
 * reported range ignores missing values.
 */
export function createAttributeChannels(
  names: readonly string[],
  count: number,
) {
  const list: AttributeChannel[] = [...new Set(names)].map(name => ({
    name,
    array: new Float32Array(count),
    min: Number.POSITIVE_INFINITY,
    max: Number.NEGATIVE_INFINITY,
    labels: [],
    labelIndex: new Map(),
    labelColors: {},
    distinct: PRESET_NAMES.has(name) ? undefined : new Map<number, number>(),
  }))
  return {
    /** The resolved channels, in declaration order — what the hot loop walks. */
    list,
    /** Truncate to the features actually kept, and close out the ranges. */
    finish(validCount: number) {
      const attributes: Record<string, Float32Array> = {}
      const attributeRanges: Record<string, AttributeRange> = {}
      for (const channel of list) {
        const { name, array, min, max, labels, labelColors, distinct } = channel
        const kept = array.subarray(0, validCount)
        attributes[name] = kept
        const missing = kept.some(v => Number.isNaN(v)) ? { missing: true } : {}
        if (labels.length > 0) {
          attributeRanges[name] = { labels, colors: labelColors, ...missing }
        } else if (Number.isFinite(min)) {
          // an attribute nothing carried has no range to report, and reporting
          // [Infinity, -Infinity] would make a legend label nonsense
          attributeRanges[name] = {
            min,
            max,
            ...(distinct ? { values: [...distinct.values()] } : {}),
            ...missing,
          }
        }
      }
      return { attributes, attributeRanges }
    },
  }
}

/**
 * A channel's number off one feature, NaN for none. dN/dS is the one derived
 * channel: a ratio of two attributes, so nothing on the feature answers to it.
 */
export function readChannelValue(feature: Feature, name: string) {
  return name === 'dnds' ? dnDsRatio(feature) : readAttribute(feature, name)
}

/** One feature written into every channel, at `index`. */
export function writeFeatureChannels(
  channels: readonly AttributeChannel[],
  index: number,
  feature: Feature,
) {
  for (const channel of channels) {
    if (channel.name === 'dnds') {
      writeAttribute(channel, index, dnDsRatio(feature))
    } else {
      writeFeatureAttribute(channel, index, feature)
    }
  }
}

/**
 * The span or label list each named channel covers over `features`: what a
 * worker's channels report, for a display that holds its features.
 */
export function featureAttributeRanges(
  features: readonly Feature[],
  names: readonly string[],
) {
  const channels = createAttributeChannels(names, features.length)
  features.forEach((feature, index) => {
    writeFeatureChannels(channels.list, index, feature)
  })
  return channels.finish(features.length).attributeRanges
}
