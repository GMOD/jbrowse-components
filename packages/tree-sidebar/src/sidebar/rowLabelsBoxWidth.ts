import { max, measureText } from '@jbrowse/core/util'

import { fittedLabel } from './fittedLabel.ts'

import type { RowAnnotationColumn, LabelledRow } from '../types.ts'
import type { ExportTextStyle } from '@jbrowse/display-kit/types'

/**
 * Below this a label's text is illegible, so the row draws as a color swatch
 * only. The swatch still draws at a fraction of a pixel a row (1,987 canids in
 * 640px is 0.32px), where the color is the only thing carrying row identity.
 */
const MIN_TEXT_ROW_HEIGHT = 6

const SCREEN_LABEL_FONT_SIZE = 12

/**
 * Widest a row label's text may draw, in ems: about 20 characters, which holds
 * sample and species names whole. A longer name is cut with an ellipsis rather
 * than setting the width of the whole strip.
 */
const ROW_LABEL_MAX_EMS = 10

const ROW_LABEL_PAD = 10

/**
 * Width of a row color or `rows.annotations` column at any row height: the
 * label font size, so a strip reads at the scale of the names beside it.
 */
export const ROW_SWATCH_WIDTH = SCREEN_LABEL_FONT_SIZE

/** Width of the bar a row's color draws at its label's left. */
export const ROW_COLOR_BAR_WIDTH = 4

const TEXT_INSET = 4

/**
 * Px the row color takes at the labels' left, none where no row has one: its
 * bar where the names draw and it stands alone, else a column as wide as the
 * annotations beside it, which is its swatch where no name draws.
 */
export function rowColorWidth(
  rows: readonly LabelledRow[],
  rowHeight: number,
  annotations: readonly RowAnnotationColumn[] = [],
) {
  return rows.some(s => s.rowColor)
    ? rowLabelsCarryText(rowHeight) && annotations.length === 0
      ? ROW_COLOR_BAR_WIDTH
      : ROW_SWATCH_WIDTH
    : 0
}

/**
 * Px of color at the labels' left: the row color, then a
 * `ROW_SWATCH_WIDTH` column per annotation at any row height. Fixed
 * widths, since the labels cover the plot's first region.
 */
function rowColorsWidth(
  rows: readonly LabelledRow[],
  rowHeight: number,
  annotations: readonly RowAnnotationColumn[] = [],
) {
  return (
    rowColorWidth(rows, rowHeight, annotations) +
    annotations.length * ROW_SWATCH_WIDTH
  )
}

/**
 * The x of each color column's center, from the labels' left: the row
 * color's where a row has one, then each annotation's.
 */
export function rowColorColumnCenters(
  rows: readonly LabelledRow[],
  rowHeight: number,
  annotations: readonly RowAnnotationColumn[] = [],
) {
  const rowColor = rowColorWidth(rows, rowHeight, annotations)
  return [
    ...(rowColor > 0 ? [rowColor / 2] : []),
    ...annotations.map(
      (_, column) => rowColor + (column + 0.5) * ROW_SWATCH_WIDTH,
    ),
  ]
}

/** The line one color column's label takes above the first row. */
export const ROW_COLUMN_LABEL_LINE_HEIGHT = SCREEN_LABEL_FONT_SIZE

const COLUMN_LABEL_TICK_LENGTH = 4
export const COLUMN_LABEL_TEXT_GAP = 2
const COLUMN_LABEL_END_PAD = 4

export function columnLabelFontSize(text?: ExportTextStyle) {
  return rowLabelFontSize(ROW_COLUMN_LABEL_LINE_HEIGHT, text)
}

/** Where the color columns' labels start, right of the last column's leader. */
export function columnLabelTextX(centers: readonly number[]) {
  return (
    (centers.at(-1) ?? 0) + COLUMN_LABEL_TICK_LENGTH + COLUMN_LABEL_TEXT_GAP
  )
}

// Px from the labels' left the color columns' labels reach, 0 where none draws.
function columnLabelsWidth(
  labels: readonly string[],
  rows: readonly LabelledRow[],
  rowHeight: number,
  annotations: readonly RowAnnotationColumn[] | undefined,
  text: ExportTextStyle | undefined,
) {
  const centers = rowColorColumnCenters(rows, rowHeight, annotations)
  const drawn = labels.slice(0, centers.length)
  return drawn.length
    ? columnLabelTextX(centers) +
        max(
          drawn.map(label =>
            measureText(label, columnLabelFontSize(text), text?.fontFamily),
          ),
          0,
        ) +
        COLUMN_LABEL_END_PAD
    : 0
}

/** Px the color columns' labels take above the first row, a line each. */
export function rowColumnLabelsHeight(labels: readonly string[] = []) {
  return labels.length * ROW_COLUMN_LABEL_LINE_HEIGHT
}

/**
 * Where a label's text starts: past the row color bar and the annotation
 * columns, so every name in the column starts at the same x.
 */
export function rowLabelTextX(
  rows: readonly LabelledRow[],
  annotations?: readonly RowAnnotationColumn[],
) {
  return rowColorsWidth(rows, MIN_TEXT_ROW_HEIGHT, annotations) + TEXT_INSET
}

/**
 * Whether a row this tall draws its name rather than a bare color swatch. A
 * display asks it too before drawing a color key, which would only restate
 * names the rows already show.
 */
export function rowLabelsCarryText(rowHeight: number) {
  return rowHeight >= MIN_TEXT_ROW_HEIGHT
}

/** The sidebar's text size: the export's, or the screen's. */
export function sidebarFontSize(text?: ExportTextStyle) {
  return text?.fontSize ?? SCREEN_LABEL_FONT_SIZE
}

export function rowLabelFontSize(rowHeight: number, text?: ExportTextStyle) {
  return Math.min(rowHeight, sidebarFontSize(text))
}

export function rowLabelFullText(row: LabelledRow) {
  return row.label ?? row.name
}

export function rowLabelText(
  row: LabelledRow,
  rowHeight: number,
  text?: ExportTextStyle,
) {
  const fontSize = rowLabelFontSize(rowHeight, text)
  return fittedLabel(
    rowLabelFullText(row),
    ROW_LABEL_MAX_EMS * fontSize,
    fontSize,
    text?.fontFamily,
  )
}

/** A row subtitle's size against its label's: a step smaller. */
const SUBTITLE_SCALE = 0.85

export function rowSubtitleFontSize(rowHeight: number, text?: ExportTextStyle) {
  return rowLabelFontSize(rowHeight, text) * SUBTITLE_SCALE
}

/**
 * A row's `rows.subtitle` value as drawn, in parentheses and cut with an
 * ellipsis past the width a label may take.
 */
export function rowSubtitleText(
  subtitle: string,
  rowHeight: number,
  text?: ExportTextStyle,
) {
  const fontSize = rowSubtitleFontSize(rowHeight, text)
  return fittedLabel(
    `(${subtitle})`,
    ROW_LABEL_MAX_EMS * fontSize,
    fontSize,
    text?.fontFamily,
  )
}

function labelWidth(label: string, rowHeight: number, text?: ExportTextStyle) {
  const fontSize = rowLabelFontSize(rowHeight, text)
  return Math.min(
    measureText(label, fontSize, text?.fontFamily),
    ROW_LABEL_MAX_EMS * fontSize,
  )
}

/** The space the label's own font puts between a label and its subtitle. */
function subtitleGap(rowHeight: number, text?: ExportTextStyle) {
  return measureText(' ', rowLabelFontSize(rowHeight, text), text?.fontFamily)
}

function rowTextWidth(
  row: LabelledRow,
  rowHeight: number,
  text: ExportTextStyle | undefined,
  subtitle: string | undefined,
) {
  const label = rowLabelFullText(row)
  return subtitle
    ? labelWidth(label, rowHeight, text) +
        subtitleGap(rowHeight, text) +
        measureText(
          rowSubtitleText(subtitle, rowHeight, text),
          rowSubtitleFontSize(rowHeight, text),
          text?.fontFamily,
        )
    : labelWidth(label, rowHeight, text)
}

/**
 * Px the row labels take, and the color columns' labels above them where those
 * reach further, so a long column label stays inside the labels' box.
 */
export function rowLabelsBoxWidth(
  rows: LabelledRow[],
  rowHeight: number,
  text?: ExportTextStyle,
  annotations?: readonly RowAnnotationColumn[],
  subtitles?: ReadonlyMap<string, string>,
  columnLabels: readonly string[] = [],
) {
  return Math.max(
    rowLabelsCarryText(rowHeight)
      ? max(
          rows.map(row =>
            rowTextWidth(row, rowHeight, text, subtitles?.get(row.name)),
          ),
          0,
        ) +
          ROW_LABEL_PAD +
          rowLabelTextX(rows, annotations) -
          TEXT_INSET
      : Math.max(
          rowColorsWidth(rows, rowHeight, annotations),
          ROW_SWATCH_WIDTH,
        ),
    columnLabelsWidth(columnLabels, rows, rowHeight, annotations, text),
  )
}
