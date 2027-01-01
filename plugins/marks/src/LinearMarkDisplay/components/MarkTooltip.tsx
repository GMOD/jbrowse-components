import HoverTooltip from '@jbrowse/core/ui/HoverTooltip'
import { LegendSwatchGlyph } from '@jbrowse/core/ui/LegendSwatchGlyph'
import SanitizedHTML from '@jbrowse/core/ui/SanitizedHTML'
import { abgrToCssRgba } from '@jbrowse/core/util/colorBits'
import { isJexl } from '@jbrowse/core/util/jexlStrings'
import { NO_VALUE_LABEL } from '@jbrowse/core/util/markEncoding'
import { SHAPE_CODES, SHAPE_NAMES } from '@jbrowse/core/util/shapeNames'
import { keySlot } from '@jbrowse/render-core/marks'
import { toP } from '@jbrowse/wiggle-core'
import { observer } from 'mobx-react'

import { hitLocString } from '../findMarkHit.ts'
import {
  categoryLabel,
  valueRow,
  colorSection,
  shapeLabel,
  shapeSection,
} from '../legend.ts'

import type { FacetLayout } from '../facet.ts'
import type { MarkHitInfo } from '../findMarkHit.ts'
import type { MarkLegendSection } from '../legend.ts'
import type { MouseState } from '@jbrowse/core/ui'
import type { LegendSwatch } from '@jbrowse/core/ui/legendSpec'
import type { MarkEncoding } from '@jbrowse/core/util/markEncoding'
import type { RowTable } from '@jbrowse/render-core/marks'

export interface MarkTooltipModel {
  hoveredFeature: MarkHitInfo | undefined
  /** a line over the rest, for a host drawing several plots */
  heading?: string
  showTooltip: boolean
  encodings: MarkEncoding[]
  legendSections: MarkLegendSection[]
  facetLayout: FacetLayout
  drawnRows: readonly { label?: string }[]
  rowTable: RowTable | undefined
}

/** One channel of the hovered mark: what it was read from, and what it says. */
interface ChannelRow {
  channel: string
  field?: string
  value?: string | number
  swatch?: LegendSwatch
}

const SWATCH_PX = 10

// A whole number prints whole, as a count of a million is one.
function numberText(n: number) {
  return Number.isInteger(n) ? n : toP(n)
}

// A `jexl:` channel names itself rather than printing its expression, which is
// a line of code where every other channel is a field name.
function channelName(ref: string) {
  return isJexl(ref) ? 'jexl' : ref
}

function shapeNameOf(code: number | undefined) {
  return SHAPE_NAMES.find(name => SHAPE_CODES[name] === code)
}

function colorRow(
  hit: MarkHitInfo,
  encoding: MarkEncoding | undefined,
  sections: MarkLegendSection[],
): ChannelRow | undefined {
  const { color, colorValue } = hit
  if (hit.heldColor) {
    return undefined
  }
  const swatch =
    color === undefined ? undefined : { color: abgrToCssRgba(color) }
  const section = colorSection(sections, hit.markIndex)
  if (section) {
    const row =
      colorValue === undefined
        ? undefined
        : valueRow(section, colorValue, hit.colorMissing)
    return {
      channel: 'color',
      field: section.scale.field,
      value:
        colorValue === undefined
          ? color === undefined
            ? undefined
            : categoryLabel(section, color)
          : Number.isNaN(colorValue)
            ? row?.label
            : `${numberText(colorValue)}${row ? ` (${row.label})` : ''}`,
      swatch: row?.color ? { color: row.color } : swatch,
    }
  }
  if (!swatch) {
    return undefined
  }
  const declared = encoding?.color
  return {
    channel: 'color',
    field:
      typeof declared === 'string' && isJexl(declared) ? 'jexl' : undefined,
    swatch,
  }
}

function shapeRow(
  hit: MarkHitInfo,
  encoding: MarkEncoding | undefined,
  sections: MarkLegendSection[],
): ChannelRow | undefined {
  const name = shapeNameOf(hit.glyph)
  if (!name) {
    return undefined
  }
  const swatch: LegendSwatch = { color: 'currentColor', shape: name }
  const section = shapeSection(sections, hit.markIndex)
  if (section) {
    return {
      channel: 'shape',
      field: section.scale.field,
      value: shapeLabel(section, name),
      swatch,
    }
  }
  const declared = encoding?.shape
  return typeof declared === 'string' && isJexl(declared)
    ? { channel: 'shape', field: 'jexl', value: name, swatch }
    : undefined
}

function strokeWidthRow(
  hit: MarkHitInfo,
  encoding: MarkEncoding | undefined,
): ChannelRow | undefined {
  const { size } = hit
  const declared = encoding?.size
  const field = typeof declared === 'object' ? declared.field : undefined
  return size === undefined || field === undefined
    ? undefined
    : {
        channel: 'strokeWidth',
        field: channelName(field),
        value: Number.isNaN(size) ? NO_VALUE_LABEL : numberText(size),
      }
}

function rowRow(
  hit: MarkHitInfo,
  encoding: MarkEncoding | undefined,
  facetLayout: FacetLayout,
  rows: readonly { label?: string }[],
  rowTable: RowTable | undefined,
): ChannelRow | undefined {
  const band = hit.row === undefined ? undefined : keySlot(hit.row, rowTable)
  if (band === undefined) {
    return undefined
  }
  const section = facetLayout.sections.find(
    s => band >= s.firstRow && band < s.firstRow + s.rowCount,
  )
  if (section) {
    return {
      channel: 'row',
      value:
        (facetLayout.rows ? rows[band]?.label : undefined) ?? section.label,
    }
  }
  return encoding?.row === undefined
    ? undefined
    : { channel: 'row', field: channelName(encoding.row), value: String(band) }
}

/**
 * Every channel the hovered mark encodes, each off the hovered instance: the
 * value channel, then color, shape, stroke width and the band, so a reader
 * sees the fields the plot was drawn from rather than the two it happens to
 * print.
 */
function markTooltipRows(
  hit: MarkHitInfo,
  encoding: MarkEncoding | undefined,
  sections: MarkLegendSection[],
  facetLayout: FacetLayout,
  rows: readonly { label?: string }[],
  rowTable: RowTable | undefined,
): ChannelRow[] {
  const { y } = hit
  return [
    y !== undefined && encoding?.y
      ? {
          channel: 'y',
          field: channelName(encoding.y),
          value: numberText(y),
        }
      : undefined,
    colorRow(hit, encoding, sections),
    shapeRow(hit, encoding, sections),
    strokeWidthRow(hit, encoding),
    rowRow(hit, encoding, facetLayout, rows, rowTable),
  ].filter(row => row !== undefined)
}

const MarkTooltip = observer(function MarkTooltip({
  model,
  mouseState,
}: {
  model: MarkTooltipModel
  mouseState: MouseState | undefined
}) {
  const { encodings, legendSections } = model
  const hit = model.showTooltip ? model.hoveredFeature : undefined
  return (
    <HoverTooltip hit={hit} mouseState={mouseState}>
      {hit ? (
        <div>
          {model.heading ? <div>{model.heading}</div> : null}
          {hit.tooltip ? (
            <div>
              <SanitizedHTML html={hit.tooltip} />
            </div>
          ) : null}
          <div>{hitLocString(hit)}</div>
          {markTooltipRows(
            hit,
            encodings[hit.markIndex],
            legendSections,
            model.facetLayout,
            model.drawnRows,
            model.rowTable,
          ).map(({ channel, field, value, swatch }) => (
            <div key={channel}>
              {swatch ? (
                <svg
                  width={SWATCH_PX}
                  height={SWATCH_PX}
                  style={{ marginRight: 4, verticalAlign: 'middle' }}
                >
                  <LegendSwatchGlyph swatch={swatch} size={SWATCH_PX} />
                </svg>
              ) : null}
              {field}
              {field !== undefined && value !== undefined ? ': ' : null}
              {value}
            </div>
          ))}
        </div>
      ) : null}
    </HoverTooltip>
  )
})

export default MarkTooltip
