import { summarizePast } from '@jbrowse/core/ui/colorScale'
import { legendDistinguishesColors } from '@jbrowse/core/ui/legendSpec'
import { assembleLocString } from '@jbrowse/core/util'
import { cssColorToABGR } from '@jbrowse/core/util/colorBits'
import { isCssColor } from '@jbrowse/core/util/cssColorParse'
import { isJexl } from '@jbrowse/core/util/jexlStrings'
import {
  MAX_LEGEND_ENTRIES,
  derivedColorScale,
} from '@jbrowse/core/util/legendCandidates'
import { measureText } from '@jbrowse/core/util/measureText'
import { colorFieldOf } from '@jbrowse/display-kit/colorConfigSchema'
import { FEATURE_NAME_FIELD, getFeatureName } from '@jbrowse/plugin-features'
import {
  CIGAR_OP_D,
  CIGAR_OP_I,
  CIGAR_OP_N,
  NO_CIGAR_OPS,
  bandGroundColor,
  bandInk,
  chipEntries,
  colorByScales,
  colorByShortLabel,
  colorSchemes,
  getColorBySwatch,
  indelChips,
  legendChipAlpha,
  legendChipColor,
  noStrandLevel,
  resolveCategoricalMode,
  resolveNumericMode,
  strandLevels,
} from '@jbrowse/synteny-core'

import type { Span } from './layoutMultiWay.ts'
import type { AnchorLineSide } from './multiwayGeometry.ts'
import type { GlyphHit, LaneLocus } from './multiwayRenderTypes.ts'
import type {
  CategoricalEntry,
  CategoricalScale,
  ColorScale,
} from '@jbrowse/core/ui/colorScale'
import type { HeldSlots } from '@jbrowse/core/ui/colors'
import type { CategoricalField } from '@jbrowse/core/util/categoricalField'
import type {
  ColorSetting,
  FieldColorEncoding,
} from '@jbrowse/display-kit/colorConfigSchema'
import type { ValueRamp } from '@jbrowse/display-kit/valueRamp'
import type {
  AttributeRange,
  CigarOpMask,
  SyntenyColorPaint,
} from '@jbrowse/synteny-core'

/** what a gene key reads of a drawn gene */
export type KeyedGene = Pick<
  GlyphHit,
  'x1' | 'x2' | 'lane' | 'feature' | 'fill'
> & { locus: Omit<LaneLocus, 'name'> }

function onScreen(hits: readonly KeyedGene[], [from, to]: Span) {
  return hits.filter(
    h => Math.max(h.x1, h.x2) >= from && Math.min(h.x1, h.x2) <= to,
  )
}

/**
 * One row per distinct fill, named by its leftmost feature. A name drawn in
 * two fills adds its lane, and one drawn in both on that lane its locus too.
 * `span` is in the hits' own px.
 */
export function laneColorKey(
  hits: readonly KeyedGene[],
  span: Span,
): CategoricalEntry[] {
  const drawn = onScreen(hits, span)
    .sort((a, b) => Math.min(a.x1, a.x2) - Math.min(b.x1, b.x2))
    .flatMap(({ feature, locus, lane, fill }) => {
      const name = getFeatureName(feature)
      return name === undefined || fill === undefined
        ? []
        : [
            {
              locus,
              lane,
              color: fill.css,
              name,
              labels: [name, `${name} (${lane})`],
            },
          ]
    })
  const colorsOf = new Map<string, Set<string>>()
  for (const { color, labels } of drawn) {
    for (const label of labels) {
      colorsOf.set(label, (colorsOf.get(label) ?? new Set()).add(color))
    }
  }
  const rows = new Map<string, CategoricalEntry>()
  for (const { locus, lane, color, name, labels } of drawn) {
    if (!rows.has(color)) {
      const label =
        labels.find(l => colorsOf.get(l)!.size === 1) ??
        `${name} (${lane} ${assembleLocString(locus)})`
      rows.set(color, { value: label, label, color })
    }
  }
  return [...rows.values()]
}

/**
 * The gene key over every lane's hits, or over the anchor lane's alone where
 * every lane's is too long to list. Across 44 strains each strain's private
 * genes take a row and blow the bound, while a haplotype's are the genes worth
 * keying.
 */
export function stackGeneKey<Hit extends KeyedGene>(
  hitsByRow: readonly (readonly Hit[])[],
  anchorRow: number,
  keyOf: (hits: Hit[]) => ColorScale[],
) {
  const every = keyOf(hitsByRow.flat())
  if (every.length > 0 && !every.some(isSummarized)) {
    return every
  }
  const anchor = keyOf([...(hitsByRow[anchorRow] ?? [])])
  return anchor.length > 0 ? anchor : every
}

function isSummarized(scale: ColorScale) {
  return scale.kind === 'categorical' && scale.summarize !== undefined
}

export function laneFieldKey(
  hits: readonly KeyedGene[],
  span: Span,
  field: CategoricalField,
  title = `Gene ${field.field}`,
): ColorScale[] {
  return derivedColorScale(
    [onScreen(hits, span)],
    drawn => ({
      candidates: drawn.flatMap(({ fill }) =>
        fill?.key === undefined
          ? []
          : [{ rowIndex: 0, value: fill.key, color: fill.packed }],
      ),
      rowPaintsCandidateColor: () => true,
    }),
    { id: 'genes', field, maxItems: MAX_LEGEND_ENTRIES },
  ).map(scale => ({ ...scale, title }))
}

/**
 * The key of what the gene `encoding.color` paints on the lanes: a numeric
 * field's ramp, a field's values, or a color expression's distinct colors.
 * One color keys nothing.
 */
export function geneColorKey({
  hitsByRow,
  anchorRow,
  onScreen: span,
  setting,
  encoding,
  held,
  ramp,
}: {
  hitsByRow: readonly (readonly KeyedGene[])[]
  anchorRow: number
  onScreen: Span
  setting: ColorSetting
  encoding: string | undefined | FieldColorEncoding
  held: HeldSlots | undefined
  ramp: ValueRamp | undefined
}): ColorScale[] {
  const { title } = setting.legend
  if (ramp) {
    return ramp.keyScales(
      'genes',
      title ?? (typeof encoding === 'object' ? encoding.field : undefined),
      setting.scale.names,
    )
  }
  const field = colorFieldOf(encoding, held)
  return stackGeneKey(hitsByRow, anchorRow, hits => {
    if (field) {
      return laneFieldKey(
        hits,
        span,
        field,
        title ?? (field.field === FEATURE_NAME_FIELD ? 'Gene name' : undefined),
      )
    }
    const items = isJexl(encoding) ? laneColorKey(hits, span) : []
    return legendDistinguishesColors(items)
      ? [
          {
            kind: 'categorical',
            id: 'genes',
            title: title ?? 'Gene colors',
            entries: items,
            ...summarizePast(items, MAX_LEGEND_ENTRIES),
          },
        ]
      : []
  })
}

const INDEL_ENTRIES: [value: string, op: CigarOpMask][] = [
  ['indel:D', CIGAR_OP_D],
  ['indel:N', CIGAR_OP_N],
  ['indel:I', CIGAR_OP_I],
]

/**
 * An entry per indel op painted. A graph's walk that passes over a stretch of
 * the anchor can hold it elsewhere, so there the words say what the walk does
 * and never `deletion` or `insertion`, and a skipped stretch has one entry
 * whichever op states it.
 */
function indelEntries(
  ops: CigarOpMask,
  graphNodes: boolean,
  against: string,
): CategoricalEntry[] {
  const listed =
    graphNodes && ops & CIGAR_OP_N ? (ops & ~CIGAR_OP_N) | CIGAR_OP_D : ops
  return INDEL_ENTRIES.flatMap(([value, op]) =>
    indelChips(colorSchemes.strand.cigarColors, listed & op).map(
      ({ color, label }) => ({
        value,
        color,
        label: !graphNodes
          ? label
          : op === CIGAR_OP_I
            ? 'Adds sequence'
            : `Skips part of ${against}`,
      }),
    ),
  )
}

/** The entries of what a ribbon draws beside its own color, where it is drawn */
function detailEntries({
  against = 'lane above',
  mismatch,
  indels = NO_CIGAR_OPS,
  graphNodes = false,
}: RibbonKeyOptions): CategoricalEntry[] {
  return [
    ...indelEntries(indels, graphNodes, against),
    ...(mismatch
      ? [
          {
            value: 'mismatch',
            label: `Differs from ${against}, same length`,
            color: mismatch,
          },
        ]
      : []),
  ]
}

export function ribbonColorKey(
  field: string | undefined,
  attributeRanges: Record<string, AttributeRange> = {},
  options: RibbonKeyOptions = {},
): CategoricalEntry[] {
  const {
    hideUnlabelled = false,
    slotColor,
    names,
    against = 'lane above',
    paint = {},
    repeats = false,
    graphNodes = false,
  } = options
  const detail = detailEntries(options)
  if (field === 'strand') {
    const [same, inverted] = strandLevels(paint, names)
    const repeat = noStrandLevel(paint, names)
    return [
      {
        value: 'same',
        label:
          same!.label ??
          (graphNodes
            ? `Same graph node as ${against}`
            : `Same orientation as ${against}`),
        color: same!.color,
      },
      {
        value: 'inverted',
        label:
          inverted!.label ??
          (graphNodes ? 'Same graph node, inverted' : `Inverted vs ${against}`),
        color: inverted!.color,
      },
      ...(repeats
        ? [
            {
              value: 'repeat',
              label: repeat.label ?? 'Repeat, copies not paired',
              color: repeat.color,
            },
          ]
        : []),
      ...detail,
    ]
  }
  if (!resolveCategoricalMode(field, attributeRanges, paint)) {
    return detail
  }
  const swatch = getColorBySwatch(field, {
    attributeRanges,
    hideUnlabelled,
    missingColor: paint.invalid || slotColor,
    names,
  })
  return swatch?.kind === 'chips'
    ? [...chipEntries(swatch.chips), ...detail]
    : detail
}

interface RibbonKeyOptions {
  hideUnlabelled?: boolean
  slotColor?: string
  /** `scale.names`, what the key names each domain value */
  names?: readonly string[]
  /** what each ribbon's lower lane is read against; the lane above when unset */
  against?: string
  /** what `ribbons.encoding.color.scale` declares over a field's own scale */
  paint?: SyntenyColorPaint
  /** whether a ribbon draws an array record, which pairs no copy and is keyed apart */
  repeats?: boolean
  /** the color of the stretches a ribbon draws differing from its mate over equal length, where one is drawn */
  mismatch?: string
  /** the indel ops painted on screen */
  indels?: CigarOpMask
  /** whether the ribbons join walks through shared graph nodes, as a walk file's do, rather than alignments */
  graphNodes?: boolean
}

/** `title` unset keeps the ribbons' own heading; `''` draws none. */
export function ribbonColorScales(
  field: string | undefined,
  attributeRanges: Record<string, AttributeRange>,
  {
    domain,
    title,
    descending,
    alpha,
    ...keyOptions
  }: RibbonKeyOptions & {
    domain?: string[]
    title?: string
    alpha?: number
    /** a threshold's key lists its highest interval first */
    descending?: boolean
  } = {},
): ColorScale[] {
  const { paint, names } = keyOptions
  const numeric = resolveNumericMode(field, attributeRanges, paint)
  if (numeric && numeric.attribute in attributeRanges) {
    const label = colorByShortLabel(field)
    const [key, ...noValue] = colorByScales(field, {
      attributeRanges,
      paint,
      names,
      descending,
      missingColor: paint?.invalid || keyOptions.slotColor,
    })
    const ground = bandGroundColor()
    const detail = detailEntries(keyOptions)
    return [
      {
        ...key!,
        id: 'ribbons',
        title: title ?? `Ribbon ${label[0]!.toLowerCase()}${label.slice(1)}`,
      },
      ...noValue.map(scale =>
        alpha !== undefined && scale.kind === 'categorical'
          ? {
              ...scale,
              entries: scale.entries.map(entry =>
                entry.color === undefined
                  ? entry
                  : {
                      ...entry,
                      color: legendChipColor(entry.color, alpha, ground),
                    },
              ),
            }
          : scale,
      ),
      ...(detail.length > 0
        ? [
            {
              kind: 'categorical' as const,
              id: 'ribbon-detail',
              entries: detail,
            },
          ]
        : []),
    ]
  }
  const textColumn = resolveCategoricalMode(field, attributeRanges, paint)
  return [
    {
      kind: 'categorical',
      id: 'ribbons',
      title: title ?? 'Ribbon colors',
      entries: ribbonColorKey(field, attributeRanges, keyOptions),
      domain: textColumn ? domain : undefined,
    },
  ]
}

/**
 * The key to the line each lane is read against, `side` of it, where the
 * display draws one
 */
export function anchorLineKey(
  anchor: string | undefined,
  side: AnchorLineSide | undefined,
): ColorScale[] {
  const color = bandInk().text
  return anchor !== undefined && side !== undefined
    ? [
        {
          kind: 'categorical',
          id: 'anchor-line',
          entries: [
            {
              value: 'anchor-line',
              label: `${anchor}, ${side} each lane`,
              color,
              swatches: [{ color: 'transparent', line: color }],
            },
          ],
        },
      ]
    : []
}

/** The key to an alignment lane's sequence bar, `noun` naming what a lane is */
export function laneSequenceKey(barred: boolean, noun: string): ColorScale[] {
  return barred
    ? [
        {
          kind: 'categorical',
          id: 'lane-sequence',
          entries: [
            {
              value: 'sequence',
              label: `${noun[0]!.toUpperCase()}${noun.slice(1)} sequence`,
              color: bandInk().sequence,
            },
          ],
        },
      ]
    : []
}

/** The key to the marks of `offscreenEnds`, whose color is each ribbon's own */
export function offscreenEndKey(marked: boolean): ColorScale[] {
  return marked
    ? [
        {
          kind: 'categorical',
          id: 'offscreen-ends',
          entries: [
            {
              value: 'offscreen',
              label: 'Tick: other end not in view',
              color: bandInk().sequence,
            },
          ],
        },
      ]
    : []
}

export const LANE_TRACK_KEY_ID = 'lane-tracks'

/**
 * The strips' names, top to bottom as they stack over the genes, `range` the
 * values one draws between and `color` the one color it paints, where it has
 * one. An entry with neither a name nor a range is left out
 */
export function laneTrackKeyScales(
  strips: readonly { name: string; range: string; color?: string }[],
): ColorScale[] {
  const entries = strips.flatMap(({ name, range, color }, i) => {
    const label = [name, range].filter(Boolean).join(' ')
    return label === '' ? [] : [{ value: `${i}`, label, color }]
  })
  return entries.length > 0
    ? [
        {
          kind: 'categorical',
          id: LANE_TRACK_KEY_ID,
          title:
            entries.length > 1
              ? 'Above the genes, top to bottom'
              : 'Above the genes',
          entries,
        },
      ]
    : []
}

/**
 * What the key row prints of `scales`, in order: each entry, after the strips'
 * title, which says what their names are
 */
export function keyRowEntries(
  scales: readonly ColorScale[],
): CategoricalEntry[] {
  return scales.flatMap(scale =>
    scale.kind === 'categorical'
      ? [
          ...(scale.id === LANE_TRACK_KEY_ID && scale.title
            ? [{ value: scale.id, label: `${scale.title}:` }]
            : []),
          ...scale.entries,
        ]
      : [],
  )
}

// the one-line key: its font and line, a swatch and the gap after it, and
// the gap after an entry
export const KEY_FONT_PX = 10
export const KEY_LINE_PX = 14
export const KEY_SWATCH_PX = 10
export const KEY_SWATCH_GAP_PX = 4
export const KEY_ITEM_GAP_PX = 12
const KEY_ENTRY_CHROME_PX = KEY_SWATCH_PX + KEY_SWATCH_GAP_PX + KEY_ITEM_GAP_PX

/** the lines `text` takes wrapped at its spaces, and a word at any letter, in `width` */
function wrappedLines(text: string, width: number) {
  const space = measureText(' ', KEY_FONT_PX)
  return text.split(' ').reduce(
    ({ lines, x }, word) => {
      const w = measureText(word, KEY_FONT_PX)
      return w > width
        ? {
            lines: lines + (x > 0 ? 1 : 0) + Math.ceil(w / width) - 1,
            x: w % width,
          }
        : x > 0 && x + space + w > width
          ? { lines: lines + 1, x: w }
          : { lines, x: x > 0 ? x + space + w : w }
    },
    { lines: 1, x: 0 },
  ).lines
}

/**
 * The lines `labels`, each a swatch and its label, take in `width`: laid left
 * to right and wrapped whole, an entry wider than a whole line on lines of its
 * own with its label wrapped
 */
export function keyRowsOf(labels: readonly string[], width: number) {
  return labels.reduce(
    ({ rows, x }, label) => {
      const w = KEY_ENTRY_CHROME_PX + measureText(label, KEY_FONT_PX)
      return w > width
        ? {
            rows:
              rows +
              (x > 0 ? 1 : 0) +
              wrappedLines(label, width - KEY_ENTRY_CHROME_PX) -
              1,
            x: width,
          }
        : x > 0 && x + w > width
          ? { rows: rows + 1, x: w }
          : { rows, x: x + w }
    },
    { rows: 1, x: 0 },
  ).rows
}

// entries a scale holds only where their ink is drawn: a mismatch tile, and
// each indel op painted
const DETAIL = new Set(['mismatch', ...INDEL_ENTRIES.map(([value]) => value)])

// entries that key what a ribbon draws, not a value of its field: those, and
// an array record's copies
const KEYED_APART = new Set(['repeat', ...DETAIL])

/**
 * the ribbon section listing only the fills `drawn` holds, alpha left out, and
 * the detail its scale holds
 */
export function drawnRibbonScales(
  scales: readonly ColorScale[],
  drawn: ReadonlySet<number>,
) {
  return scales.map(scale =>
    scale.id === 'ribbons' && scale.kind === 'categorical'
      ? drawnRibbonScale(scale, drawn)
      : scale,
  )
}

function drawnRibbonScale(scale: CategoricalScale, drawn: ReadonlySet<number>) {
  const entries = scale.entries.filter(
    entry =>
      DETAIL.has(entry.value) ||
      (entry.color !== undefined &&
        drawn.has(cssColorToABGR(entry.color) & 0xffffff)),
  )
  return {
    ...scale,
    entries,
    ...summarizePast(
      entries.filter(entry => !entry.missing && !KEYED_APART.has(entry.value)),
      MAX_LEGEND_ENTRIES,
    ),
  }
}

export function fadedRibbonScales(
  scales: readonly ColorScale[],
  alpha: number,
) {
  const ground = bandGroundColor()
  return scales.map(scale =>
    scale.id !== 'ribbons' && scale.id !== 'ribbon-detail'
      ? scale
      : scale.kind === 'ramp'
        ? {
            ...scale,
            stops: scale.stops.map(stop => ({
              ...stop,
              opacity: (stop.opacity ?? 1) * legendChipAlpha(alpha),
            })),
          }
        : {
            ...scale,
            entries: scale.entries.map(entry =>
              entry.color === undefined || entry.value === 'mismatch'
                ? entry
                : {
                    ...entry,
                    color: legendChipColor(entry.color, alpha, ground),
                  },
            ),
          },
  )
}

function isCategorical(scale: ColorScale): scale is CategoricalScale {
  return scale.kind === 'categorical'
}

export interface DeclaredColor {
  field?: string
  scale: {
    type?: string
    domain?: readonly unknown[]
    range?: readonly unknown[]
  }
}

function written(list: readonly unknown[] | undefined) {
  return list !== undefined && list.length > 0
}

function sameList(a: readonly unknown[] = [], b: readonly unknown[] = []) {
  return a.length === b.length && a.every((v, i) => String(v) === String(b[i]))
}

/**
 * Whether the gene and ribbon colors declare one key, as a mark display's
 * legend sections join (ADR-136): one field on the same scale type, over the
 * same written domain and range. What the window happens to draw decides
 * nothing.
 */
export function declaresOneKey(genes: DeclaredColor, ribbons: DeclaredColor) {
  return (
    !!genes.field &&
    genes.field === ribbons.field &&
    genes.scale.type === ribbons.scale.type &&
    written(genes.scale.domain) &&
    written(genes.scale.range) &&
    sameList(genes.scale.domain, ribbons.scale.domain) &&
    sameList(genes.scale.range, ribbons.scale.range)
  )
}

function valuesOf(entry: CategoricalEntry) {
  return entry.values ?? [entry.missing ? '' : entry.value]
}

function chipColorKey(color: string) {
  return isCssColor(color)
    ? `rgb:${cssColorToABGR(color) & 0xffffff}`
    : `css:${color}`
}

function chipColors(scale: CategoricalScale) {
  return new Map(
    scale.entries.flatMap(({ color, ...entry }) =>
      color === undefined
        ? []
        : valuesOf(entry).map((v): [string, string] => [
            v,
            chipColorKey(color),
          ]),
    ),
  )
}

/** whether every value both sections key takes one chip color in both */
function chipsAgree(genes: CategoricalScale, ribbons: CategoricalScale) {
  const geneColors = chipColors(genes)
  return [...chipColors(ribbons)].every(
    ([value, color]) =>
      !geneColors.has(value) || geneColors.get(value) === color,
  )
}

function rowKey(entry: CategoricalEntry) {
  return entry.color === undefined || KEYED_APART.has(entry.value)
    ? `value:${entry.value}`
    : `${entry.missing ? 'missing' : 'chip'}:${chipColorKey(entry.color)}`
}

function joinedLabel(a: string, b: string) {
  return [...new Set([...a.split(', '), ...b.split(', ')])].join(', ')
}

function foldedRow(row: CategoricalEntry, entry: CategoricalEntry) {
  const known = new Set(valuesOf(row))
  const added = valuesOf(entry).filter(v => !known.has(v))
  return added.length > 0
    ? {
        ...row,
        values: [...valuesOf(row), ...added],
        label: joinedLabel(row.label, entry.label),
      }
    : row
}

/**
 * One section for genes and ribbons whose colors `declaresOneKey` and whose
 * chips give every value they share one color: titled `title`, in the ribbon
 * domain's order, one row per color naming every value either section paints
 * in it. Either section summarized, or a shared value in two colors, as a
 * value outside the domain dealt apart by each, keeps both.
 */
export function mergeSharedFieldKey(
  scales: readonly ColorScale[],
  title: string,
) {
  const categorical = scales.filter(isCategorical)
  const genes = categorical.find(s => s.id === 'genes')
  const ribbons = categorical.find(s => s.id === 'ribbons')
  if (
    genes &&
    ribbons &&
    !genes.summarize &&
    !ribbons.summarize &&
    chipsAgree(genes, ribbons)
  ) {
    const rows = new Map<string, CategoricalEntry>()
    for (const entry of [...genes.entries, ...ribbons.entries]) {
      const key = rowKey(entry)
      const row = rows.get(key)
      rows.set(key, row ? foldedRow(row, entry) : entry)
    }
    const merged: CategoricalScale = {
      ...genes,
      title,
      entries: [...rows.values()],
      domain: ribbons.domain ?? genes.domain,
    }
    return scales.flatMap(s =>
      s === genes ? [merged] : s === ribbons ? [] : [s],
    )
  }
  return [...scales]
}
