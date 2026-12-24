import { readConfObject } from '@jbrowse/core/configuration'
import { capitalizeFirst } from '@jbrowse/core/util'
import { compareStructural } from 'mobx'

import type { RowAnnotationSetting } from './rowAnnotations.ts'
import type { RowColorScaleSetting, RowColorSetting } from './rowColors.ts'
import type { AnyConfigurationModel } from '@jbrowse/core/configuration'

/** The `rows.color` object as a config or the drawer writes it. */
export interface RowColorSnapshot {
  field?: string
  scale?: Partial<RowColorScaleSetting>
  colors?: Readonly<Record<string, string>>
}

/**
 * `value` read as a `RowColorSetting`, the one shape every rule below takes:
 * a string is its field, a missing or empty field is `name`, and a
 * `scale.domain` written as numbers reads as the strings the schema carries.
 */
export function liftRowColor(value: unknown): RowColorSetting {
  const snap: RowColorSnapshot =
    typeof value === 'string'
      ? { field: value }
      : ((value as RowColorSnapshot | undefined) ?? {})
  const { domain = [], range = [], unknown } = snap.scale ?? {}
  return {
    field: snap.field || 'name',
    scale: {
      domain: domain.map(String),
      range,
      ...(unknown == null ? {} : { unknown }),
    },
    colors: Object.fromEntries(pinnedColorsOf(snap.colors)),
  }
}

const readUnknown = (
  node: AnyConfigurationModel,
  path: string | string[],
): unknown => readConfObject(node, path)

const fieldAndScaleOf = (node: AnyConfigurationModel) => ({
  field: readUnknown(node, 'field'),
  scale: {
    domain: readUnknown(node, ['scale', 'domain']),
    range: readUnknown(node, ['scale', 'range']),
    unknown: readUnknown(node, ['scale', 'unknown']),
  },
})

/** A `rows.color` config node read as a `RowColorSetting`. */
export function rowColorSettingOf(
  color: AnyConfigurationModel,
): RowColorSetting {
  return liftRowColor({
    ...fieldAndScaleOf(color),
    colors: readUnknown(color, 'colors'),
  })
}

/**
 * One `rows.annotations` entry's config node, at `position` in the list, read
 * as a `RowAnnotationSetting`.
 */
export function rowAnnotationSettingOf(
  annotation: AnyConfigurationModel,
  position: number,
): RowAnnotationSetting {
  const setting = liftRowColor(fieldAndScaleOf(annotation))
  const title = readUnknown(annotation, ['legend', 'title'])
  return {
    ...setting,
    title:
      typeof title === 'string' && title !== ''
        ? title
        : capitalizeFirst(setting.field),
    position,
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** A `colors` map as written, `rows.colors` or `rows.color.colors`, read. */
export function pinnedColorsOf(colors: unknown): ReadonlyMap<string, string> {
  return new Map(
    isRecord(colors)
      ? Object.entries(colors).flatMap(([name, color]) =>
          typeof color === 'string' ? [[name, color] as const] : [],
        )
      : [],
  )
}

/**
 * The members a `rows.color` write carries: the set ones, no empty list, and
 * no empty `scale` or `colors`.
 */
export function rowColorMembers(setting: RowColorSetting): RowColorSnapshot {
  const scale = Object.fromEntries(
    Object.entries(setting.scale).filter(
      ([, value]) =>
        value !== undefined && !(Array.isArray(value) && value.length === 0),
    ),
  )
  return {
    field: setting.field,
    ...(Object.keys(scale).length > 0 ? { scale } : {}),
    ...(Object.keys(setting.colors).length > 0
      ? { colors: setting.colors }
      : {}),
  }
}

export function sameRowColor(a: RowColorSetting, b: RowColorSetting) {
  return (
    a.field === b.field &&
    compareStructural(a.scale.domain, b.scale.domain) &&
    compareStructural(a.scale.range, b.scale.range) &&
    a.scale.unknown === b.scale.unknown &&
    compareStructural(a.colors, b.colors)
  )
}

/** `setting` with `value` set to `color`, its scale as written. */
export function withValueColor(
  setting: RowColorSetting,
  value: string,
  color: string,
): RowColorSetting {
  return { ...setting, colors: { ...setting.colors, [value]: color } }
}

/** `setting` with `value`'s own color gone, so its scale colors it again. */
export function withoutValueColor(
  setting: RowColorSetting,
  value: string,
): RowColorSetting {
  return {
    ...setting,
    colors: Object.fromEntries(
      Object.entries(setting.colors).filter(([key]) => key !== value),
    ),
  }
}

/**
 * What the dialog and a menu show `setting`, `rows.color`, as: its field,
 * `name` for Each row, or '' for None where it colors no row: `name` with a
 * `scale.unknown` of '', or unset where no palette deals (`paletteDeals`).
 * The pins (`rows.colors`) are no choice: they color their rows under any.
 */
export function rowColorChoiceOf(
  setting: RowColorSetting,
  paletteDeals: boolean,
): string {
  const { field } = setting
  const { unknown } = setting.scale
  return field === 'name' &&
    (unknown === '' || (unknown === undefined && !paletteDeals))
    ? ''
    : field
}

/** What a menu and the dialog call `choice`. */
export function rowColorChoiceLabel(choice: string) {
  return choice === ''
    ? 'None'
    : choice === 'name'
      ? 'Each row'
      : capitalizeFirst(choice)
}

/**
 * The `rows.color` object a choice starts from: None's, which colors no row
 * but the pins; else the first of `from` showing that choice, the current
 * object then the config's, so a reader's colors stand and a config's
 * return; else the field with no color of its own.
 */
export function startingRowColor(
  choice: string,
  from: readonly RowColorSetting[],
  paletteDeals: boolean,
): RowColorSetting {
  return choice === ''
    ? liftRowColor({
        field: 'name',
        scale: { unknown: paletteDeals ? '' : undefined },
      })
    : (from.find(
        setting => rowColorChoiceOf(setting, paletteDeals) === choice,
      ) ?? liftRowColor({ field: choice }))
}

/**
 * What "Reset row order" returns the `rows.color` object to, or undefined
 * while `live` already shows it: the object `live`'s choice starts from in
 * `base`, and nothing under None, which has no color to return. A reset
 * recolors and never changes the choice, as no other Color by is undone by a
 * reset, and the target is never itself custom, so one reset is the whole
 * way back. The pins reset with the arrangement.
 */
export function rowColorResetTarget(
  live: RowColorSetting,
  base: RowColorSetting,
  paletteDeals: boolean,
): RowColorSetting | undefined {
  const choice = rowColorChoiceOf(live, paletteDeals)
  const target =
    choice === '' ? undefined : startingRowColor(choice, [base], paletteDeals)
  return target === undefined || sameRowColor(live, target) ? undefined : target
}
