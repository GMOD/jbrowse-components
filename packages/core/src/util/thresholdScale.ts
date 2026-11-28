import { NO_VALUE_LABEL, keyNames } from './categoricalField.ts'
import { MISCONFIGURED_COLOR, NO_CATEGORY_COLOR } from './color/index.ts'
import { rampLutOf, stopsFromRampLut } from './colorRamp.ts'
import { groupKeyComparator, isMissing } from './groupKeys.ts'
import { numericValue } from './numericValue.ts'

export { isMissing } from './groupKeys.ts'

import type { CategoricalScale } from '../ui/colorScale.ts'
import type { CategoricalField } from './categoricalField.ts'

/**
 * #api
 * A domain written as strings — the shared `domain` slot is a `stringArray` —
 * read back as the numbers it names. A member that is not a number reads NaN,
 * which every comparison against it declines.
 */
export function numericDomain(domain: readonly (string | number)[]): number[] {
  return domain.map(Number)
}

/**
 * #api
 * A threshold scale's cut points as {@link thresholdIndex} walks them: the
 * numbers the domain names, ascending. Cuts written high to low, as p-value
 * thresholds often are, left the middle interval unreachable, the walk stopping
 * at the first cut a value is under.
 */
export function thresholdCuts(domain: readonly (string | number)[]): number[] {
  return numericDomain(domain)
    .filter(cut => Number.isFinite(cut))
    .sort((a, b) => a - b)
}

/**
 * #api
 * The bin a value falls in: how many of the ascending cut points it is at or
 * past, so a palette with one more entry than the domain paints it as
 * `palette[thresholdIndex(value, domain)]`. A value that is not a number is
 * in no bin and answers -1; an infinite one takes the end bin on its side, as
 * d3's threshold scale places it, so a `-log10` of a zero p-value falls in
 * the top bin.
 */
export function thresholdIndex(
  value: unknown,
  domain: readonly number[],
): number {
  const v = numericValue(value)
  if (Number.isNaN(v)) {
    return -1
  }
  let i = 0
  while (i < domain.length && v >= domain[i]!) {
    i++
  }
  return i
}

/**
 * #api
 * The color of each interval, in order: the declared palette, and where it
 * runs out the interval's evenly spaced sample of the default ramp, since the
 * intervals are ordered and a categorical deck would say they are not.
 */
export function thresholdPalette(
  bins: number,
  palette: readonly string[] = [],
): string[] {
  const ramp =
    palette.length < bins ? stopsFromRampLut(rampLutOf({}), bins) : []
  return Array.from({ length: bins }, (_, i) => palette[i] ?? ramp[i]!.color)
}

/**
 * #api
 * What a threshold scale's bins are called in a key, one label per palette
 * entry: `< a` below the first cut, `a – b` between two, `≥ b` past the last.
 */
export function thresholdLabels(domain: readonly number[]): string[] {
  if (domain.length === 0) {
    return ['any value']
  }
  return [
    `< ${domain[0]}`,
    ...domain.slice(1).map((cut, i) => `${domain[i]} – ${cut}`),
    `≥ ${domain.at(-1)}`,
  ]
}

/**
 * #api
 * The key a value holding text that is no number files under on a threshold
 * scale, drawn in the misconfiguration grey, so it is not mistaken for a
 * missing value.
 */
export const NOT_A_NUMBER_LABEL = '(not a number)'

/**
 * #api
 * A threshold key's rows: every interval, painted or not, since the bins are
 * the whole domain, then the not-a-number and no-value rows where a feature
 * took one, in the order `thresholdField` sorts them. The no-value row takes
 * the scale's `invalid` color, else the no-value grey; the not-a-number row
 * keeps the misconfiguration grey either way.
 */
export function thresholdKeyEntries(
  cuts: readonly number[],
  range: readonly string[] | undefined,
  met: { missing?: boolean; notNumber?: boolean },
  names: readonly string[] = [],
  invalid?: string,
): { value: string; label: string; color: string; missing?: true }[] {
  const labels = thresholdLabels(cuts)
  const colors = thresholdPalette(labels.length, range)
  return [
    ...labels.map((label, i) => ({
      value: label,
      label: names[i] ?? label,
      color: colors[i]!,
    })),
    ...(met.notNumber
      ? [
          {
            value: NOT_A_NUMBER_LABEL,
            label: NOT_A_NUMBER_LABEL,
            color: MISCONFIGURED_COLOR,
          },
        ]
      : []),
    ...(met.missing
      ? [
          {
            value: '',
            label: NO_VALUE_LABEL,
            color: invalid || NO_CATEGORY_COLOR,
            missing: true as const,
          },
        ]
      : []),
  ]
}

/**
 * #api
 * The rows a ramp's key lists beside its bar once a feature painted one: the
 * not-a-number and no-value rows a threshold's key ends with, the no-value
 * row in `invalid` where the scale names it. Empty while neither painted.
 */
export function rampGapScales(
  id: string,
  met: { missing?: boolean; notNumber?: boolean },
  invalid?: string,
): CategoricalScale[] {
  const entries = thresholdKeyEntries([], undefined, met, [], invalid).slice(1)
  return entries.length > 0 ? [{ kind: 'categorical', id, entries }] : []
}

/**
 * #api
 * A threshold scale read the way every categorical channel reads its field: a
 * value files under the label of the bin it falls in, a feature with no value
 * under `''`, and text that is no number under {@link NOT_A_NUMBER_LABEL}.
 * The bins are the whole domain, so a key lists each one. `labels` names the
 * bins in a key, one each from the lowest, where a config spells them for a
 * reader; a bin's key stays its interval. `descending` orders the domain from
 * the highest bin, the no-value and not-a-number rows staying last. `invalid`
 * paints the no-value key in place of the grey.
 */
export function thresholdField(
  field: string,
  {
    domain = [],
    range = [],
    labels: names = [],
    descending = false,
    invalid,
  }: {
    domain?: readonly string[]
    range?: readonly string[]
    labels?: readonly string[]
    descending?: boolean
    invalid?: string
  } = {},
): CategoricalField {
  const cuts = thresholdCuts(domain)
  const labels = thresholdLabels(cuts)
  const named = keyNames(labels, names)
  const palette = thresholdPalette(labels.length, range)
  const colorOf = new Map(labels.map((label, i) => [label, palette[i]!]))
  const order = descending ? labels.toReversed() : labels
  return {
    field,
    domain: order,
    closed: true,
    ...(invalid ? { invalid } : {}),
    key: value => {
      if (isMissing(value)) {
        return ''
      }
      const bin = thresholdIndex(value, cuts)
      return bin < 0 ? NOT_A_NUMBER_LABEL : labels[bin]!
    },
    compare: groupKeyComparator([...order, NOT_A_NUMBER_LABEL]),
    label: key => (key === '' ? NO_VALUE_LABEL : (named.get(key) ?? key)),
    sectionLabel: key => `${field}: ${key === '' ? 'none' : key}`,
    color: key =>
      key === ''
        ? invalid || NO_CATEGORY_COLOR
        : (colorOf.get(key) ?? MISCONFIGURED_COLOR),
  }
}
