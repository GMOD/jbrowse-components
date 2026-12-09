import type { ShapeName } from '../util/markEncodingTypes.ts'
import type { RampStop } from './colorScale.ts'

// One filled box in one color — or, for a key over a point mark's `shape`
// channel, that shape in the color.
export interface LegendSwatch {
  color: string
  shape?: ShapeName
  // A rule through the box in this color, `color` a block on it: an exon on
  // its intron line.
  line?: string
}

// A continuous bar in place of a swatch: the ramp a scalar is painted
// through, with its domain ends printed beneath. What Hi-C, LD and the synteny
// identity modes key by.
export interface LegendGradient {
  stops: RampStop[]
  minLabel: string
  maxLabel: string
}

export interface ColorLegendEntry {
  // React key; keep distinct across entries
  key: string
  label: string
  // CSS color for the default square swatch
  color?: string
  // several colors or a shape on one row; takes precedence over `color`
  swatches?: LegendSwatch[]
  // toggled-off entries render dimmed and struck through
  hidden?: boolean
  // a ramp row: the bar draws under `label`, which may be empty
  gradient?: LegendGradient
  // a text row over the swatches: a section's title, or the sentence under it
  role?: 'heading' | 'note'
}

// One swatch of a color vocabulary. `color` is omitted for a row that is text
// only (a heading, a note).
//
// `swatches` is for the row two vocabularies produced: one meaning, drawn twice
// in different colors (a pale pileup fill and the saturated stroke its arc
// needs to stay visible). Listing that twice repeats the label and listing it
// once drops a color the display really painted, so the row keeps both boxes.
// Where both are set, `swatches` is what draws and `color` names the row's
// color for the readability gate and a hide toggle.
export interface LegendItem {
  // the datum the row classifies, handed back to a display whose rows act
  // (`FloatingLegend`'s `onItemClick`); absent for a note row
  value?: string
  color?: string
  swatches?: LegendSwatch[]
  gradient?: LegendGradient
  label: string
  // Toggled off — the row draws dimmed and struck through. Per ITEM rather than
  // applied by the caller over the flattened result, because a display with
  // several sections usually has only one toggleable vocabulary: mapping a
  // hidden-label set over everything `legendEntries` emits also strikes through
  // the other sections' rows and the section titles, on a label collision the
  // reader has no way to undo.
  hidden?: boolean
}

// The boxes a row draws: its explicit list, else its single color, else nothing
// at all (a heading).
export function legendSwatches(
  item: Pick<LegendItem, 'color' | 'swatches'>,
): LegendSwatch[] {
  return (
    item.swatches ?? (item.color === undefined ? [] : [{ color: item.color }])
  )
}

// A swatch's React key within its row, unique where two share a color but not
// a shape.
export function legendSwatchKey({ shape, color }: LegendSwatch) {
  return `${shape}-${color}`
}

// How many swatches the shared column holds: the count most keyed rows draw,
// the smaller on a tie. A row drawing more stacks its swatches over its label,
// so one strip of several hues never pushes every other label right, while a
// key of het/hom pairs keeps its pairs inline.
export function legendSwatchColumns(
  items: readonly Pick<LegendItem, 'color' | 'swatches'>[],
) {
  const tally = new Map<number, number>()
  for (const item of items) {
    const n = legendSwatches(item).length
    if (n > 0) {
      tally.set(n, (tally.get(n) ?? 0) + 1)
    }
  }
  let columns = 1
  let most = 0
  for (const [n, rows] of tally) {
    if (rows > most || (rows === most && n < columns)) {
      columns = n
      most = rows
    }
  }
  return columns
}

// A ramp as a CSS gradient over the same stops the export's <linearGradient>
// takes, so the two draw one ramp. A translucent stop is flattened over
// `under`: over transparent, Hi-C's juicebox-fade first stop rasterizes to a
// dark sliver at the bar's left edge, so a legend on a known paper names it.
export function legendGradientCss({ stops }: LegendGradient, under: string) {
  const list = stops.map(({ color, opacity = 1, offset }) => {
    const flat =
      opacity >= 1
        ? color
        : `color-mix(in srgb, ${color} ${Math.round(opacity * 100)}%, ${under})`
    return `${flat} ${offset * 100}%`
  })
  return `linear-gradient(to right, ${list.join(', ')})`
}

// One color vocabulary. A display that colors by several at once (genotype
// colors vs. sample-grouping colors, read fills vs. arc colors) gives each its
// own section, so each can be titled and dismissed independently.
export interface LegendSection {
  id: string
  title?: string
  // A line under the title in the section's own words, drawn whether or not
  // the title is: a rule the swatches cannot state, and the reader still needs
  // it when the rows below collapse.
  note?: string
  items: LegendItem[]
  // Its items name sets of rows, so `FloatingLegend` renders them as buttons
  // when it has an `onItemClick`; without this the section stays inert text
  // even beside one that acts.
  focusesRows?: boolean
  // Set where the rows are too many to read as a key: the legend draws this one
  // line ("Pfam family · 34 values") in place of the title and rows.
  summary?: string
}

// What a display says about its colors, once. `FloatingLegend` renders this on
// screen; `legendEntries` turns the same value into `SvgColorLegend` rows for
// the export, so the two can't describe different things.
export interface LegendSpec {
  // heading for the whole box, shown regardless of section count
  title?: string
  sections: LegendSection[]
}

// Drop sections with nothing in them, so a heading can never end up with no
// swatches under it.
export function nonEmptyLegendSections(sections: readonly LegendSection[]) {
  return sections.filter(s => s.items.length > 0)
}

// Flatten a legend spec into `SvgColorLegend` rows: a color-less row reads as a
// heading rather than a swatch. Section titles appear only when more than one
// section survives — a lone vocabulary needs no title above it — which is the
// rule `FloatingLegend` applies on screen, so an export and the live legend
// agree about when headings show. A box-level `title` is unconditional, like its
// on-screen counterpart, and `''` is no heading in either.
export function legendEntries(spec: LegendSpec): ColorLegendEntry[] {
  const sections = nonEmptyLegendSections(spec.sections)
  const titled = sections.length > 1
  return [
    ...(spec.title
      ? [{ key: 'legend-title', label: spec.title, role: 'heading' as const }]
      : []),
    ...sections.flatMap(section => [
      ...(section.summary !== undefined
        ? [{ key: `${section.id}-summary`, label: section.summary }]
        : titled && section.title
          ? [
              {
                key: `${section.id}-title`,
                label: section.title,
                role: 'heading' as const,
              },
            ]
          : []),
      ...(section.note
        ? [
            {
              key: `${section.id}-note`,
              label: section.note,
              role: 'note' as const,
            },
          ]
        : []),
      ...(section.summary === undefined ? section.items : []).map(
        (item, idx) => ({
          key: `${section.id}-${idx}`,
          label: item.label,
          color: item.color,
          swatches: item.swatches,
          hidden: item.hidden,
          gradient: item.gradient,
        }),
      ),
    ]),
  ]
}

/**
 * How many rows a color key may list. Past this a list is longer than a reader
 * can scan, so a display that decides (`derivedColorScale`) summarizes its key
 * on one line (`legendSummary`) rather than listing every row.
 */
export const MAX_LEGEND_ITEMS = 20

// How far a toggled-off row dims, on screen, in the export and in an embed.
export const HIDDEN_LEGEND_ROW_OPACITY = 0.4

// Bound on the legend candidate list one region's worker ships, so a track with
// a name per feature ships a prefix rather than every feature.
export const MAX_LEGEND_CANDIDATES = 1024

/**
 * Whether a key over these items maps more than one color. Items that all
 * share one — every swatch having resolved to the same fallback, which is what
 * a track carrying no identity color produces — spend rows over the plot to say
 * nothing, so a display that decides draws no key. Resolve `LegendItem.color`
 * before asking: an unresolved `undefined` equals every other only by accident.
 */
export function legendDistinguishesColors(
  items: readonly { color?: string }[],
) {
  return new Set(items.map(i => i.color)).size > 1
}

/**
 * @deprecated a display past `maxItems` summarizes its key rather than dropping
 * it; ask `legendDistinguishesColors` and compare the length yourself.
 */
export function legendIsReadable(
  items: LegendItem[],
  maxItems = MAX_LEGEND_ITEMS,
) {
  return items.length <= maxItems && legendDistinguishesColors(items)
}

/**
 * The one line a key too long to list draws: its title and value count, which
 * reads as a floor from `floor` up, where a worker may have stopped listing.
 */
export function legendSummary(
  title: string | undefined,
  count: number,
  floor = Infinity,
) {
  const values = `${count}${count >= floor ? '+' : ''} ${count === 1 ? 'value' : 'values'}`
  return title ? `${title} · ${values}` : values
}
