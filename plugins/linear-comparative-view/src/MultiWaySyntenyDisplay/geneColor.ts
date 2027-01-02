import { readConfObject } from '@jbrowse/core/configuration'
import { featureDefaultColor, utrDefaultColor } from '@jbrowse/core/ui/palette'
import { dealShownKeyColors } from '@jbrowse/core/util/categoricalField'
import { MISCONFIGURED_COLOR } from '@jbrowse/core/util/color'
import { cssColorToABGR } from '@jbrowse/core/util/colorBits'
import { fieldTextReader } from '@jbrowse/core/util/fieldReader'
import { isJexl } from '@jbrowse/core/util/jexlStrings'
import {
  FEATURE_FIELD_PRESETS,
  colorEncodingOf,
  colorFieldOf,
} from '@jbrowse/display-kit/colorConfigSchema'
import { rampEncodingOf, valueRampOf } from '@jbrowse/display-kit/valueRamp'

import type { MultiWaySyntenyDisplayConfig } from './configSchema.ts'
import type { HeldSlots } from '@jbrowse/core/ui/colors'
import type { Feature } from '@jbrowse/core/util'
import type { JexlInstance } from '@jbrowse/core/util/jexlStrings'
import type {
  ColorSetting,
  FieldColorEncoding,
} from '@jbrowse/display-kit/colorConfigSchema'
import type { ValueRamp } from '@jbrowse/display-kit/valueRamp'

/** paints each gene and box by the group placing it, one color down the stack */
export const CLUSTER_FIELD = 'cluster'

export interface PaintedFill {
  css: string
  packed: number
  /** the value a painting field filed the mark under, unset under `value` */
  key?: string
}

/** A lane gene, or a box's record, which draws no transcript */
export interface ColoredRecord {
  feature: Feature
  drawn?: Feature
}

export interface GeneColorSettings {
  color: ColorSetting
  utrColor: unknown
}

/**
 * Resolves a fill once per feature or value. Only `cluster` fields read
 * `cluster`. A UTR takes `fill`, the gene's, unless `utrs.encoding.color`
 * names one, or nothing sets the fill.
 */
export interface GeneColors {
  fill: (record: ColoredRecord, cluster: string | undefined) => PaintedFill
  utr: (feature: Feature, fill: PaintedFill) => number
}

/** What the gene `encoding.color` paints, `score` a ramp as on a feature track. */
export function geneColorEncodingOf(setting: ColorSetting) {
  return colorEncodingOf(setting, FEATURE_FIELD_PRESETS)
}

/**
 * A color field's value for a record: the gene's own, so one gene name colors
 * its orthologs alike, else its drawn transcript's, else the nearest
 * ancestor's.
 */
function recordTextReader(field: string, jexl: JexlInstance) {
  const read = fieldTextReader(field, jexl)
  return (record: ColoredRecord) => {
    let text = read(record.feature)
    let cur = record.drawn ?? record.feature.parent?.()
    while (text === '' && cur !== undefined) {
      text = read(cur)
      cur = cur.parent?.()
    }
    return text
  }
}

/**
 * The ramp a numeric field paints along, over the values `records` carry, or
 * undefined while the encoding paints no ramp.
 */
export function geneColorRampOf(
  encoding: string | undefined | FieldColorEncoding,
  jexl: JexlInstance,
  records: () => Iterable<ColoredRecord>,
): ValueRamp | undefined {
  const ramp = rampEncodingOf(encoding)
  if (ramp) {
    return valueRampOf(
      ramp,
      Array.from(records(), recordTextReader(ramp.field, jexl)),
    )
  }
  return undefined
}

/**
 * Deals the values `records` carry under a painting field as one batch, so
 * the genes and boxes on screen together take colors apart whichever paints
 * first. `dealGroupColors` deals a cluster field, which no record carries.
 */
export function dealGeneColors(
  encoding: string | undefined | FieldColorEncoding,
  held: HeldSlots | undefined,
  jexl: JexlInstance,
  records: Iterable<ColoredRecord>,
) {
  const field = colorFieldOf(encoding, held)
  if (field && field.field !== CLUSTER_FIELD) {
    const read = recordTextReader(field.field, jexl)
    dealShownKeyColors(
      field,
      Array.from(records, record => field.key(read(record))),
    )
  }
}

/**
 * Deals a cluster field the groups on screen before anything paints, so a
 * group's color does not turn on whether its genes or its boxes land first.
 * The groups the anchor places deal ahead of `anchorless`, which are read
 * later, off each lane's own window.
 */
export function dealGroupColors(
  encoding: string | undefined | FieldColorEncoding,
  held: HeldSlots | undefined,
  anchored: readonly { key: string }[],
  anchorless: readonly { key: string }[],
) {
  const field = colorFieldOf(encoding, held)
  if (field?.field === CLUSTER_FIELD) {
    const keys = anchored.map(group => field.key(group.key))
    dealShownKeyColors(field, keys)
    dealShownKeyColors(field, [
      ...keys,
      ...anchorless.map(group => field.key(group.key)),
    ])
  }
}

/** The grey a feature track paints a box whose color callback fails */
function callbackColor(read: () => unknown) {
  try {
    return String(read() ?? MISCONFIGURED_COLOR)
  } catch {
    return MISCONFIGURED_COLOR
  }
}

function memo<K, V>(map: Map<K, V>, key: K, make: () => V) {
  let value = map.get(key)
  if (value === undefined) {
    value = make()
    map.set(key, value)
  }
  return value
}

/**
 * `encoding` is `geneColorEncoding`; `utrColor` is the slot as written;
 * `held`, where an ordinal field deals its colors; `ramp`, the one a numeric
 * field paints along (`geneColorRampOf`).
 */
export function geneColors(
  conf: MultiWaySyntenyDisplayConfig,
  encoding: string | undefined | FieldColorEncoding,
  utrColor: unknown,
  jexl: JexlInstance,
  held?: HeldSlots,
  ramp?: ValueRamp,
): GeneColors {
  const byCss = new Map<string, PaintedFill>()
  const byKey = new Map<string, PaintedFill>()
  const byFeature = new Map<string, PaintedFill>()
  const utrByFeature = new Map<string, number>()
  const painted = (css: string) =>
    memo(byCss, css, () => ({ css, packed: cssColorToABGR(css) }))

  const field = colorFieldOf(encoding, held)
  const rampField = ramp && rampEncodingOf(encoding)?.field
  const fillSet =
    field !== undefined ||
    rampField !== undefined ||
    typeof encoding === 'string'
  // #region contextVariableRead
  // the slot as written, not resolved: a jexl color read without a feature
  // evaluates against an empty context and hands back the fallout (adr-066)
  const utrConstant =
    utrColor === undefined
      ? fillSet
        ? undefined
        : cssColorToABGR(utrDefaultColor)
      : isJexl(utrColor)
        ? undefined
        : cssColorToABGR(String(utrColor))
  const utr = (feature: Feature, fill: PaintedFill) =>
    utrConstant ??
    (utrColor === undefined
      ? fill.packed
      : memo(utrByFeature, feature.id(), () =>
          cssColorToABGR(
            callbackColor(() =>
              readConfObject(conf, ['utrs', 'encoding', 'color', 'value'], {
                feature,
              }),
            ),
          ),
        ))
  // #endregion

  if (field) {
    const keyed = (key: string) =>
      memo(byKey, key, () => {
        const css = field.color(key)
        return { css, packed: cssColorToABGR(css), key }
      })
    const read =
      field.field === CLUSTER_FIELD
        ? undefined
        : recordTextReader(field.field, jexl)
    return {
      fill: (record, cluster) =>
        read
          ? memo(byFeature, record.feature.id(), () =>
              keyed(field.key(read(record))),
            )
          : keyed(field.key(cluster)),
      utr,
    }
  }
  if (ramp && rampField !== undefined) {
    const read = recordTextReader(rampField, jexl)
    return {
      fill: record =>
        memo(byFeature, record.feature.id(), () =>
          painted(ramp.colorOf(read(record))),
        ),
      utr,
    }
  }
  const value = typeof encoding === 'string' ? encoding : featureDefaultColor
  const constant = isJexl(value) ? undefined : painted(value)
  const { color } = conf.encoding
  return {
    fill: ({ feature }) =>
      constant ??
      memo(byFeature, feature.id(), () =>
        painted(
          callbackColor(() => readConfObject(color, 'value', { feature })),
        ),
      ),
    utr,
  }
}
