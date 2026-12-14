/**
 * The size presets a feature display draws at: `compact` and `superCompact`
 * shrink the row by `HEIGHT_MULTIPLIERS`. Packing every feature onto one row
 * is the separate `collapsed` switch, which combines with any of them.
 *
 * A leaf module rather than one beside the menus, because the website's figure
 * recipes import these labels and the node script that builds them cannot load
 * a module importing React, MUI or a lazy `.tsx`.
 */
export const COMPACTNESS_OPTIONS = [
  { value: 'normal', label: 'Normal' },
  { value: 'compact', label: 'Compact' },
  { value: 'superCompact', label: 'Super-compact' },
] as const

export type Compactness = (typeof COMPACTNESS_OPTIONS)[number]['value']

export const COMPACTNESS_VALUES = COMPACTNESS_OPTIONS.map(o => o.value)

export function isCompactness(value: unknown): value is Compactness {
  return (COMPACTNESS_VALUES as readonly string[]).includes(value as string)
}

export const SUBFEATURE_LABEL_OPTIONS = [
  { value: 'auto', label: 'Auto' },
  { value: 'none', label: 'Off' },
  { value: 'below', label: 'Below' },
  { value: 'overlay', label: 'Overlay' },
] as const

export type SubfeatureLabels =
  (typeof SUBFEATURE_LABEL_OPTIONS)[number]['value']

export const SUBFEATURE_LABELS = SUBFEATURE_LABEL_OPTIONS.map(o => o.value)

export const SUBFEATURE_LABEL_PLACEMENTS = ['auto', 'below', 'overlay'] as const

export type SubfeatureLabelPlacementSetting =
  (typeof SUBFEATURE_LABEL_PLACEMENTS)[number]

/** `labels.subfeatures` as the one mode the worker bakes. */
export function subfeatureLabelsOf({
  show,
  placement,
}: {
  show: boolean
  placement: SubfeatureLabelPlacementSetting
}): SubfeatureLabels {
  return show ? placement : 'none'
}
