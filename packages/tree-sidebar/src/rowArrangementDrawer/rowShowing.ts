import { filteredRows } from '../rows/narrowRows.ts'
import { rowFieldValue } from '../rows/rowFields.ts'

import type { Row } from '../types.ts'
import type { RowArrangementDisplay } from './types.ts'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'

/**
 * The rows the drawer lists: those `rows.kept` and `rows.filter` leave, with
 * the rows a checkbox hides still listed, unticked.
 */
export function listedRows(
  display: Pick<
    RowArrangementDisplay,
    'arrangedRows' | 'rowNarrowing' | 'narrowRows'
  >,
) {
  return shownUnder(display, [])
}

/** The rows `rows.kept` and `rows.filter` leave, less those `hidden` names. */
function shownUnder(
  display: Pick<
    RowArrangementDisplay,
    'arrangedRows' | 'rowNarrowing' | 'narrowRows'
  >,
  hidden: readonly string[],
) {
  return display.narrowRows(display.arrangedRows, {
    ...display.rowNarrowing,
    hidden,
  })
}

/** The rows the display draws with `hidden` as its `rows.hidden`. */
export function drawnUnder(
  display: Pick<
    RowArrangementDisplay,
    'arrangedRows' | 'rowNarrowing' | 'narrowRows' | 'drawsRow'
  >,
  hidden: readonly string[],
) {
  return shownUnder(display, hidden).filter(row => display.drawsRow(row))
}

/**
 * The names whose hiding would leave no row drawn: the last row's, and a name
 * every drawn row answers to, as a species does for its MAF copies.
 */
export function namesHoldingAll(
  display: Pick<
    RowArrangementDisplay,
    'arrangedRows' | 'rowNarrowing' | 'narrowRows' | 'rowAlias' | 'drawsRow'
  >,
  hidden: readonly string[],
): ReadonlySet<string> {
  const names = drawnUnder(display, hidden).map(row => row.name)
  const answersTo = (name: string) => display.rowAlias?.(name) ?? name
  const first = names[0]
  return new Set(
    first === undefined
      ? []
      : [
          ...(names.length === 1 ? [first] : []),
          ...(names.every(name => answersTo(name) === answersTo(first))
            ? [answersTo(first)]
            : []),
        ],
  )
}

type SwatchDisplay = Pick<
  RowArrangementDisplay,
  'rowColorPaintsMarks' | 'uncoloredRowColor'
>

/**
 * What a swatch draws as: a square where a row's color paints its plot, and
 * where it only marks the label, the thin bar it draws there.
 */
export function swatchShape(display: SwatchDisplay) {
  return display.rowColorPaintsMarks ? 'square' : 'bar'
}

/**
 * The color rows with none of their own show: the one their plot draws in,
 * and none where a row's color only marks its label, which then has no bar.
 */
export function uncoloredSwatch(display: SwatchDisplay) {
  return display.rowColorPaintsMarks ? display.uncoloredRowColor : undefined
}

/**
 * Whether the table shows its swatch column: while some row draws a color or
 * has a pin, so rows with no color to show draw no empty boxes beside their
 * checkboxes. The row ⋮ sets a color while it is hidden.
 */
export function showsSwatches(
  display: SwatchDisplay & Pick<RowArrangementDisplay, 'arrangedRows'>,
  pins: ReadonlyMap<string, string>,
) {
  return (
    pins.size > 0 ||
    uncoloredSwatch(display) !== undefined ||
    display.arrangedRows.some(row => row.rowColor !== undefined)
  )
}

/**
 * Each value of `field` among `rows` in the order they first list it, ''
 * standing for "(no value)": the order the value swatches and a header's ▾
 * list both show, which no pick or sort moves.
 */
export function firstSeenValues(rows: readonly Row[], field: string) {
  return [...new Set(rows.map(row => rowFieldValue(row, field)))]
}

/** A predicate as `rows.filter` stores it, with no unset member. */
export function predicateSnapshot(p: FieldPredicate) {
  return Object.fromEntries(
    Object.entries(p).filter(([, value]) => value !== undefined),
  )
}

const MENU_KEYS = new Set(['field', 'noneOf', 'valid'])

/**
 * Whether `p` is the entry a header menu writes on `field`: values it hides
 * (`noneOf`) and, for "(no value)", `valid: true`, and nothing else.
 */
function isMenuEntry(p: FieldPredicate, field: string) {
  return (
    p.field === field &&
    (p.noneOf !== undefined || p.valid === true) &&
    Object.entries(p).every(
      ([key, value]) => value === undefined || MENU_KEYS.has(key),
    )
  )
}

/** The values of `field` the header menu hides, '' standing for "(no value)". */
export function hiddenValues(
  filter: readonly FieldPredicate[],
  field: string,
): string[] {
  const p = filter.find(entry => isMenuEntry(entry, field))
  return p
    ? [...(p.noneOf ?? []).map(String), ...(p.valid === true ? [''] : [])]
    : []
}

/**
 * Whether a row whose `field` is `value` passes every `filter` entry on that
 * field, the header menu's own and any other, '' being a row with no value.
 */
export function valueShows(
  filter: readonly FieldPredicate[],
  field: string,
  value: string,
) {
  return (
    filteredRows(
      [{ name: '', [field]: value }],
      filter.filter(p => p.field === field),
    ).length > 0
  )
}

/**
 * `filter` with the header menu's entry on `field` hiding `hidden`: `noneOf` lists
 * the values, and '' among them adds `valid: true`, which also drops the rows
 * with no value. No entry while it hides none; the other entries stay.
 */
export function withHiddenValues(
  filter: readonly FieldPredicate[],
  field: string,
  hidden: readonly string[],
): FieldPredicate[] {
  const values = hidden.filter(value => value !== '')
  const entry: FieldPredicate = {
    field,
    ...(values.length > 0 ? { noneOf: values } : {}),
    ...(hidden.includes('') ? { valid: true } : {}),
  }
  const at = filter.findIndex(p => isMenuEntry(p, field))
  const rest = filter.filter((_, i) => i !== at)
  const written = hidden.length > 0 ? [entry] : []
  return at === -1
    ? [...rest, ...written]
    : [...rest.slice(0, at), ...written, ...rest.slice(at)]
}

/** `filter` with `value` of `field` hidden or shown in turn. */
export function toggledValue(
  filter: readonly FieldPredicate[],
  field: string,
  value: string,
) {
  const hidden = hiddenValues(filter, field)
  return withHiddenValues(
    filter,
    field,
    hidden.includes(value)
      ? hidden.filter(v => v !== value)
      : [...hidden, value],
  )
}
