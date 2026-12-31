import { summarizePast } from '@jbrowse/core/ui/colorScale'
import { NO_VALUE_LABEL, keyNames } from '@jbrowse/core/util/categoricalField'
import { NO_CATEGORY_COLOR } from '@jbrowse/core/util/color'
import { cssColorToABGR } from '@jbrowse/core/util/colorBits'
import { sampleColorRamp } from '@jbrowse/core/util/colorRamp'
import { withPreset } from '@jbrowse/core/util/colorScale'
import { groupKeyComparator } from '@jbrowse/core/util/groupKeys'
import { MAX_LEGEND_ENTRIES } from '@jbrowse/core/util/legendCandidates'
import { thresholdKeyEntries } from '@jbrowse/core/util/thresholdScale'
import { rampMidT } from '@jbrowse/render-core/shaders/colorRampLut'

import { bandGroundColor } from './bandGround.ts'
import { categoricalColor, paintsUnknown } from './colorFunctions.ts'
import {
  SYNTENY_FIELD_PRESETS,
  isMeasureField,
  resolveCategoricalMode,
  resolveNumericMode,
  spanOf,
  strandLevels,
} from './colorRamps.ts'
import { colorSchemes, legendChipColor } from './colorUtils.ts'
import { hidesUnlabelled } from './hideUnlabelledFilter.ts'

import type {
  AttributeRange,
  CategoricalMode,
  SyntenyColorPaint,
  ThresholdMode,
} from './colorRamps.ts'
import type { CategoricalEntry, ColorScale } from '@jbrowse/core/ui/colorScale'
import type { ColorRampStop } from '@jbrowse/core/util/colorRamp'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'

export interface GradientStop {
  offset: number
  color: string
}

// Sample a ramp at 9 stops, from the same stops the renderer bakes, so the two
// can't disagree.
function rampStops(
  stops: readonly ColorRampStop[],
  midNorm = 0.5,
): GradientStop[] {
  return Array.from({ length: 9 }, (_, i) => {
    const [r, g, b] = sampleColorRamp(stops, rampMidT(i / 8, midNorm))
    return { offset: i / 8, color: `rgb(${r},${g},${b})` }
  })
}

export interface ColorChip {
  // omitted for a row that names something with no single color — a track
  // painting an identity ramp while a sibling paints flat, say
  color?: string
  label: string
  // every label painted in `color`, which `label` names joined
  values?: string[]
  // the row naming the rows the column left unlabelled, which a key places
  // after the labels whatever orders them
  missing?: boolean
}

// One chip per color, naming every label painted in it: SyRI's palette gives
// INVDP the color of DUP, as plotsr does, and two rows with one swatch would
// ask the reader to tell apart what the plot cannot. `names` renames the
// domain's labels, one each in order.
function labelChips(
  categorical: CategoricalMode,
  names: readonly string[] = [],
): ColorChip[] {
  const named = keyNames(categorical.domain, names)
  const rows = new Map<number, { color: string; values: string[] }>()
  const other: string[] = []
  for (const label of categorical.labels) {
    if (paintsUnknown(categorical, label)) {
      other.push(label)
      continue
    }
    const color = categoricalColor(categorical, label)
    const key = cssColorToABGR(color)
    const row = rows.get(key)
    if (row) {
      row.values.push(label)
    } else {
      rows.set(key, { color, values: [label] })
    }
  }
  const compare = groupKeyComparator(categorical.domain)
  const chips = [...rows.values()].map(({ color, values }) => {
    const sorted = values.toSorted(compare)
    return {
      color,
      label: sorted.map(value => named.get(value) ?? value).join(', '),
      values: sorted,
    }
  })
  // Colors a color column gave were never dealt, so the order the view met
  // them in carries nothing, and the key lists them A to X, chr2 before chr10
  const fromColorColumn = categorical.labels.every(
    label =>
      paintsUnknown(categorical, label) ||
      Object.hasOwn(categorical.colors, label),
  )
  return [
    ...(fromColorColumn
      ? chips.toSorted((a, b) => compare(a.values[0]!, b.values[0]!))
      : chips),
    ...(other.length > 0
      ? [
          {
            color: categoricalColor(categorical, other[0]!),
            label: 'Other',
            values: other,
          },
        ]
      : []),
  ]
}

// Bitmask over the CIGAR indel ops actually painted in the current geometry —
// a set, so views union it with a single `|`. The ribbon legend keys chip
// colors to what's on screen and lists an indel chip only when its bit is set;
// the worker already drops sub-pixel indels, so at whole-genome zoom this is 0
// and the legend shows just the match/strand chips instead of dead "insertion"/
// "deletion" swatches for detail the eye can't find. Bits are independent of
// the renderer's KIND_* numbering; the producer maps kinds to them.
export type CigarOpMask = number
export const CIGAR_OP_I = 1
export const CIGAR_OP_D = 2
export const CIGAR_OP_N = 4

// Static menu preview / default legend: the two indel ops a typical alignment
// carries. N (skip) is opt-in — it only appears in spliced alignments, so the
// preview omits it while the data-driven legend still surfaces it when present.
export const NO_CIGAR_OPS: CigarOpMask = 0
const DEFAULT_CIGAR_OPS: CigarOpMask = CIGAR_OP_I | CIGAR_OP_D

// A continuous mode maps to a gradient ramp with domain labels; the structural
// modes (default/strand) map to a set of discrete labeled chips — including the
// CIGAR indel colors those modes overlay, which a single swatch can't convey.
export type ColorBySwatchSpec =
  | {
      kind: 'ramp'
      stops: GradientStop[]
      domain: [number, number]
      minLabel: string
      maxLabel: string
      // the color a row with no value paints, present once a row had none
      missingColor?: string
    }
  | { kind: 'chips'; chips: ColorChip[] }

const { cigarColors: defaultCigar, pointColor } = colorSchemes.default
const { cigarColors: strandCigar } = colorSchemes.strand

// default/strand draw block colors plus the CIGAR indel ops present on screen.
// One chip per set op bit, drawn from the active scheme's colors so they can't
// drift from the renderer.
export function indelChips(
  cigar: { I: string; D: string; N: string },
  ops: CigarOpMask,
): ColorChip[] {
  const chips: ColorChip[] = []
  if (ops & CIGAR_OP_I) {
    chips.push({ color: cigar.I, label: 'insertion' })
  }
  if (ops & CIGAR_OP_D) {
    chips.push({ color: cigar.D, label: 'deletion' })
  }
  if (ops & CIGAR_OP_N) {
    chips.push({ color: cigar.N, label: 'skip' })
  }
  return chips
}

const VIEW_FIELD_LABELS: Record<string, string> = {
  strand: 'Strand',
  query: 'Query name',
  target: 'Target name',
  reference: 'Reference name',
  track: 'Track',
}

/**
 * #api
 * Short human-readable title for the floating legend header: a measurement's
 * preset title, and a column's own name, which is the point of it — the
 * reader named it.
 */
export function colorByShortLabel(field: string | undefined) {
  return field === undefined
    ? 'Default'
    : (VIEW_FIELD_LABELS[field] ??
        (isMeasureField(field)
          ? SYNTENY_FIELD_PRESETS[field].legend.title
          : field))
}

// A threshold's bins as chips, named by `names` or the field's preset and
// turned round where the key reads highest first.
function thresholdChips(
  field: string,
  mode: ThresholdMode,
  {
    paint = {},
    names = [],
    descending,
  }: {
    paint?: SyntenyColorPaint
    names?: readonly string[]
    descending?: boolean
  },
): ColorChip[] {
  const { scale, legend } = withPreset(
    {
      field,
      scale: { type: mode.scale, domain: paint.domain ?? [], names },
      legend: { descending },
    },
    SYNTENY_FIELD_PRESETS,
  )
  const chips = thresholdKeyEntries(
    mode.cuts,
    mode.colors,
    {},
    scale.names,
  ).map(({ color, label }) => ({ color, label }))
  return legend.descending ? chips.toReversed() : chips
}

// What a field with no swatch spec is doing instead. Lives here rather than
// inline in each legend so the HTML and SVG legends can't say different things
// — the same rule this file already applies to chip colors and ramp stops.
export function colorByFallbackNote(field: string | undefined) {
  return field === 'track'
    ? 'Distinct color per track'
    : 'Distinct color per sequence'
}

/**
 * The key options a view's color settings and filter decide, which the view's
 * key and a static export both hand `getColorBySwatch` and `colorByScales`, so
 * the two cannot key the same alignments differently.
 */
export function colorKeyOptions({
  field,
  filter,
  paint,
  attributeRanges,
  names,
  descending,
}: {
  field: string | undefined
  filter: readonly FieldPredicate[]
  paint: SyntenyColorPaint
  attributeRanges: Record<string, AttributeRange>
  names?: readonly string[]
  descending?: boolean
}) {
  return {
    attributeRanges,
    hideUnlabelled: hidesUnlabelled(filter, field),
    missingColor: paint.invalid || undefined,
    names,
    descending,
    paint,
  }
}

// Legend spec for a color field: a gradient ramp for a measurement or numeric
// column, labeled chips for the structural fields and a text column. Returns
// undefined for the per-name fields (query/target/reference), which have no
// fixed legend. `pointBased` is true for the dotplot (flat points, no CIGAR);
// `cigarOps` selects which indel chips the ribbon legend shows — the caller
// passes the ops actually drawn on screen, defaulting to the static I+D menu
// preview.
export function getColorBySwatch(
  field: string | undefined,
  {
    pointBased = false,
    cigarOps = DEFAULT_CIGAR_OPS,
    trackChips,
    attributeRanges,
    hideUnlabelled = false,
    missingColor,
    names,
    descending,
    paint = {},
  }: {
    pointBased?: boolean
    cigarOps?: CigarOpMask
    // one chip per overlaid track, supplied by the view for the 'track' field
    // (this file can't know the track list). Absent or empty falls back to the
    // "distinct color per track" note.
    trackChips?: ColorChip[]
    // observed span per attribute, which is the domain a column's ramp
    // scales to and therefore what it has to be labelled with
    attributeRanges?: Record<string, AttributeRange>
    // the unlabelled rows draw at zero alpha, so the key names no grey
    hideUnlabelled?: boolean
    // what a row with no value paints, where the painter uses one color for
    // both kinds of mode; by default a ramp's is the match red and a text
    // column's the no-category grey, as `colorFunctions` paints them
    missingColor?: string
    // `scale.names`: what the key names each domain value or interval, or a
    // ramp's low end and high end
    names?: readonly string[]
    // `legend.descending`: a threshold's key lists its highest interval first
    descending?: boolean
    // what `color` declares over a field's own scale
    paint?: SyntenyColorPaint
  } = {},
): ColorBySwatchSpec | undefined {
  // dotplot paints flat points and never draws CIGAR ops
  const ops = pointBased ? NO_CIGAR_OPS : cigarOps
  switch (field) {
    case undefined:
      return {
        kind: 'chips',
        // dotplot draws each alignment as one flat point, not the ribbon's red
        // match block
        chips: pointBased
          ? [{ color: pointColor, label: 'alignment' }]
          : [
              { color: defaultCigar.M, label: 'match' },
              ...indelChips(defaultCigar, ops),
            ],
      }
    case 'strand': {
      const [forward, reverse] = strandLevels(paint, names)
      return {
        kind: 'chips',
        chips: [
          { color: forward!.color, label: forward!.label ?? 'forward' },
          { color: reverse!.color, label: reverse!.label ?? 'reverse' },
          ...indelChips(strandCigar, ops),
        ],
      }
    }
    case 'track':
      return trackChips?.length
        ? { kind: 'chips', chips: trackChips }
        : undefined
    case 'query':
    case 'target':
    case 'reference':
      // a color per sequence name has no fixed key
      return undefined
  }
  // Every number, preset or column, reads its stops or bins and its labels
  // off the one mode the renderer paints from, so a new measurement needs no
  // arm here. For the diverging preset the pivot is the ramp's own pale
  // middle, which is what the end labels alone cannot say.
  const numeric = resolveNumericMode(field, attributeRanges, paint)
  if (numeric) {
    const observed = attributeRanges?.[numeric.attribute]
    const missing = observed && spanOf(observed)?.missing
    if (numeric.scale === 'threshold') {
      return {
        kind: 'chips',
        chips: [
          ...thresholdChips(field, numeric, { paint, names, descending }),
          ...(missing
            ? [
                {
                  color: missingColor ?? NO_CATEGORY_COLOR,
                  label: NO_VALUE_LABEL,
                  missing: true,
                },
              ]
            : []),
        ],
      }
    }
    return {
      kind: 'ramp',
      stops: rampStops(numeric.stops, numeric.midNorm),
      domain: [numeric.minValue ?? 0, numeric.maxValue],
      minLabel: names?.[0] || numeric.minLabel,
      maxLabel: names?.[1] || numeric.maxLabel,
      ...(missing ? { missingColor: missingColor ?? NO_CATEGORY_COLOR } : {}),
    }
  }
  const categorical = resolveCategoricalMode(field, attributeRanges, paint)
  if (!categorical) {
    return undefined
  }
  return {
    kind: 'chips',
    chips: [
      ...labelChips(categorical, names),
      // The grey the column's unlabelled rows paint, once any fetch has met
      // one, as a label is listed once any fetch has met it. The mode that
      // hides those rows draws no grey.
      ...(hideUnlabelled || !categorical.missing
        ? []
        : [
            {
              color: missingColor ?? NO_CATEGORY_COLOR,
              label: NO_VALUE_LABEL,
              missing: true,
            },
          ]),
    ],
  }
}

/**
 * #api
 * The active mode's key as color scales — what a view's `colorScales` lists,
 * and so what `ChromeLegend` and `SvgLegend` draw. A ramp takes its end
 * labels (identity's `0%` and `100%`, dN/dS's `≥2`) from `format`, and a
 * no-value row follows it once a row has no value; chips are blended
 * over the band's ground by the view's alpha, so the key matches the
 * on-screen composited ribbon colors, subject to `legendChipColor`'s
 * legibility floor; a mode with no fixed key (a color per sequence name) is a
 * note row saying so. A threshold keys its bins as chips. `title` is
 * `legend.title` as written: unset keeps the field's own heading, `''` draws
 * none.
 */
export function colorByScales(
  field: string | undefined,
  {
    alpha = 1,
    title = colorByShortLabel(field),
    ...opts
  }: Parameters<typeof getColorBySwatch>[1] & {
    alpha?: number
    title?: string
  } = {},
): ColorScale[] {
  const swatch = getColorBySwatch(field, opts)
  const ground = bandGroundColor()
  const chipColor = (color: string) => legendChipColor(color, alpha, ground)
  if (swatch?.kind === 'ramp') {
    const { domain, minLabel, maxLabel, stops, missingColor } = swatch
    return [
      {
        kind: 'ramp',
        id: field ?? 'default',
        title,
        domain,
        stops,
        format: v => (v === domain[0] ? minLabel : maxLabel),
      },
      ...(missingColor === undefined
        ? []
        : [noValueScale(chipColor(missingColor))]),
    ]
  }
  const entries: CategoricalEntry[] = swatch
    ? chipEntries(swatch.chips, chipColor)
    : [{ value: 'note', label: colorByFallbackNote(field) }]
  return [
    {
      kind: 'categorical',
      id: field ?? 'default',
      title,
      entries,
      ...summarizePast(
        entries.filter(entry => !entry.missing),
        MAX_LEGEND_ENTRIES,
      ),
    },
  ]
}

/** A key's chips as its rows, each color passed through `colorOf`. */
export function chipEntries(
  chips: readonly ColorChip[],
  colorOf = (color: string) => color,
): CategoricalEntry[] {
  return chips.map(({ color, label, values, missing }) => ({
    value: values?.[0] ?? label,
    ...(values ? { values } : {}),
    label,
    color: color === undefined ? undefined : colorOf(color),
    ...(missing ? { missing } : {}),
  }))
}

/** The row naming the color a ramp's value-less rows paint, beside the ramp. */
export function noValueScale(color: string): ColorScale {
  return {
    kind: 'categorical',
    id: 'noValue',
    entries: [{ value: '', label: NO_VALUE_LABEL, color, missing: true }],
  }
}
