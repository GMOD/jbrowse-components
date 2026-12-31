import { groupKeyComparator } from '../util/groupKeys.ts'
import { formatScore } from '../util/numericUtils.ts'
import {
  MAX_LEGEND_CANDIDATES,
  MAX_LEGEND_ITEMS,
  legendSummary,
  nonEmptyLegendSections,
} from './legendSpec.ts'

import type {
  LegendItem,
  LegendSection,
  LegendSpec,
  LegendSwatch,
  LegendWedge,
} from './legendSpec.ts'

/**
 * One value a categorical scale colors. `value` is the datum the color
 * classifies (an SV type, a sample group, an impact tier), `label` how the key
 * names it. A row with no `color` is a note in the key rather than a swatch,
 * a rule the swatches cannot state.
 */
export interface CategoricalEntry {
  value: string
  /**
   * Every value painted in this row's color where the key is derived from
   * the painting (`derivedColorScale`), `value` being the first; the label
   * names them all. A row declared one value at a time leaves it unset.
   */
  values?: string[]
  label: string
  color?: string
  swatches?: LegendSwatch[]
  hidden?: boolean
  // The row naming the absence of a value rather than one of them. It sorts
  // after every value, whatever orders them — its label is an ordinary string
  // to a comparator, and `(no value)` sorts ahead of every letter and digit.
  missing?: boolean
}

/**
 * A color vocabulary: a finite set of values, each drawn in one color. ADR-094's
 * palette-index and per-instance-value cardinalities both resolve to this once
 * the values are enumerated.
 */
export interface CategoricalScale {
  kind: 'categorical'
  id: string
  title?: string
  entries: CategoricalEntry[]
  // The channel's declared order, the same word and rule every categorical
  // channel reads (`groupKeyComparator`): the values it lists key first, the
  // rest sorted. Unset leaves `entries` in the order the display built them.
  domain?: readonly string[]
  // Each value names a set of the display's rows, so a click on its key row
  // can focus them (`LegendHost.focusLegendEntry`). A scale coloring features
  // or cells leaves this unset and its rows stay inert. Click-to-hide on such
  // a row was declined: written as a filter line, the key would
  // edit the filter dialog behind the reader's back, and kept on the color
  // setting, it would be a second way to hide features.
  focusesRows?: boolean
  // A line under the title, for what the swatches themselves cannot say: that
  // a numeric field landed on a categorical scale, and which slot changes it.
  // Above the rows rather than among them, because the rows are what it is
  // about and a long list collapses them.
  note?: string
  // More entries than a key can list (`summarizePast`): the legend draws one
  // line naming the title and these many values, and lists the rows only on
  // request.
  summarize?: { values: number }
}

/** One stop of a continuous ramp, `offset` in `[0, 1]`. */
export interface RampStop {
  offset: number
  color: string
  // alpha rides beside the color rather than inside it because SVG exporters
  // support `stop-color` alpha unevenly
  opacity?: number
}

/**
 * A scalar through a color ramp: ADR-094's scalar-through-a-scale
 * cardinality. `stops` are what the painter samples — read them out of the
 * same LUT the GPU uploads (`stopsFromRampLut`) so the bar is byte-identical
 * to the plot. `format` prints the domain ends; `formatScore` by default, so
 * a domain measured off the data prints `24.4` and not the float it was
 * measured as.
 */
export interface RampScale {
  kind: 'ramp'
  id: string
  title?: string
  domain: [number, number]
  stops: RampStop[]
  format?: (value: number) => string
  /**
   * The loaded values' extremes. An end of `domain` the data runs past prints
   * `≤` or `≥`, since the ramp paints every value beyond it in its end color.
   */
  extent?: readonly [number, number]
  /**
   * The channel's `scale.names`: what the key calls `domain[0]` and
   * `domain[1]`, in place of the number, so the names follow the values
   * whichever way `reverse` turns the colors. An empty or missing name leaves
   * its end's number.
   */
  names?: readonly string[]
  /**
   * Draw the bar as a wedge of stroke widths, not a band of colors: a
   * `strokeWidth` channel's key — see {@link LegendGradient.wedge}.
   */
  wedge?: LegendWedge
}

/**
 * What a display says about one of its color channels. A display declares a
 * list of these (`LegendMixin.colorScales`) and the legend derives from it, so
 * the key cannot list a color nothing painted.
 */
export type ColorScale = CategoricalScale | RampScale

/**
 * The words at each end of a ramp's bar: the end's name where `names` gives
 * one, else its number, marked `≤` or `≥` where the data runs past it. A name
 * says what the end means rather than where it sits, so it takes no mark.
 */
export function rampLabels({
  domain,
  format = formatScore,
  extent,
  names = [],
}: RampScale) {
  const [min, max] = domain
  const [lo, hi] = extent ?? domain
  const [minName, maxName] = names
  // compared at float32 as well, since a value lane carries the extent in one
  // and a pinned 0.3 is then a hair under the 0.3 it read
  const below = lo < min && Math.fround(lo) < Math.fround(min)
  const above = hi > max && Math.fround(hi) > Math.fround(max)
  return {
    minLabel: minName || `${below ? '≤' : ''}${format(min)}`,
    maxLabel: maxName || `${above ? '≥' : ''}${format(max)}`,
  }
}

// A lone ramp names itself on its row: `FloatingLegend` and `legendEntries`
// draw a section's title only beside other sections, and a bar of numbers
// with nothing saying what they count is not a key.
function rampItem(scale: RampScale, lone: boolean): LegendItem {
  return {
    label: lone ? (scale.title ?? '') : '',
    gradient: {
      stops: scale.stops,
      ...rampLabels(scale),
      ...(scale.wedge ? { wedge: scale.wedge } : {}),
    },
  }
}

function sectionOf(scale: ColorScale, lone: boolean): LegendSection {
  if (scale.kind !== 'categorical') {
    return { id: scale.id, title: scale.title, items: [rampItem(scale, lone)] }
  }
  // A key a display ordered itself keeps that order, rows it lists after the
  // no-value row included.
  const compare = scale.domain?.length
    ? groupKeyComparator(scale.domain)
    : undefined
  const items = compare
    ? scale.entries.toSorted(
        (a, b) => missingRowLast(a, b) || compare(a.value, b.value),
      )
    : scale.entries
  return {
    id: scale.id,
    title: scale.title,
    note: scale.note,
    items,
    focusesRows: scale.focusesRows,
    ...(scale.summarize
      ? {
          summary: legendSummary(
            scale.title,
            scale.summarize.values,
            MAX_LEGEND_CANDIDATES,
          ),
        }
      : {}),
  }
}

/**
 * A key's `summarize` where its entries run past `maxItems`, counting the
 * values its swatch rows name; nothing where they fit.
 */
export function summarizePast(
  entries: readonly CategoricalEntry[],
  maxItems = MAX_LEGEND_ITEMS,
): { summarize?: { values: number } } {
  return entries.length > maxItems
    ? { summarize: { values: paintedValueCount(entries) } }
    : {}
}

// The values a key's swatch rows name, its notes and its no-value row aside.
function paintedValueCount(entries: readonly CategoricalEntry[]) {
  let count = 0
  for (const e of entries) {
    if (!e.missing && (e.color !== undefined || e.swatches?.length)) {
      count += e.values?.length ?? 1
    }
  }
  return count
}

/**
 * The one derivation of a legend from a display's color scales: a section per
 * scale, in the order declared. On screen `FloatingLegend` renders the result
 * and the export flattens it through `legendEntries`, so the two cannot
 * describe different colors.
 *
 * A lone scale names itself: section titles draw only beside other sections,
 * so a lone categorical scale's title becomes the box's (a field's name over
 * its values) and a lone ramp's goes on its row; a summarized scale's goes
 * in its summary line. Empty scales are
 * dropped first, so one waiting for data does not leave its sibling untitled.
 */
export function legendSpecOf(scales: ColorScale[]): LegendSpec {
  const drawn = scales.filter(scale => !colorScaleIsEmpty(scale))
  const sections = drawn.map(scale => sectionOf(scale, drawn.length === 1))
  return { title: loneSectionTitle(sections), sections }
}

/**
 * The box title a key of these sections takes: a lone section's own, unless
 * its summary line or its ramp's bar already names it.
 */
export function loneSectionTitle(sections: readonly LegendSection[]) {
  const drawn = nonEmptyLegendSections(sections)
  const lone = drawn.length === 1 ? drawn[0] : undefined
  return lone?.summary === undefined && !lone?.items.some(item => item.gradient)
    ? lone?.title
    : undefined
}

/**
 * The no-value row goes after every value a `domain` orders: the domain never
 * lists it, so ordering by the domain alone ranks it with the values the
 * domain leaves out.
 */
export function missingRowLast(
  a: { missing?: boolean },
  b: { missing?: boolean },
) {
  return Number(a.missing ?? false) - Number(b.missing ?? false)
}

/** Whether a scale has anything for a key to show. */
export function colorScaleIsEmpty(scale: ColorScale) {
  return scale.kind === 'categorical' && scale.entries.length === 0
}
