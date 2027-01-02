import {
  fullConfSnapshot,
  refusingUndeclaredKeys,
} from '@jbrowse/core/configuration'
import { rampKeyOf } from '@jbrowse/core/ui/rampKey'
import { NO_VALUE_LABEL } from '@jbrowse/core/util/categoricalField'
import {
  abgrAlpha,
  abgrToHex,
  cssColorToHex,
} from '@jbrowse/core/util/colorBits'
import { adapterAssemblyNames } from '@jbrowse/core/util/tracks'
import { colorSnapshotOf } from '@jbrowse/display-kit/colorConfigSchema'
import { fieldPredicateArray } from '@jbrowse/display-kit/fieldPredicateConfigSchema'
import { types } from '@jbrowse/mobx-state-tree'

import { orderAttributeLabels } from './TrackColorsMixin.ts'
import {
  colorByScales,
  colorKeyOptions,
  colorByShortLabel,
  getColorBySwatch,
} from './colorLegend.ts'
import { colorPaintOf, hasColorKey, isAttributeLabels } from './colorRamps.ts'
import { legendChipAlpha } from './colorUtils.ts'
import { liftSyntenyViewSettings } from './liftSyntenyViewSettings.ts'
import { opacityFadeOf, opacityLevel } from './opacityChannel.ts'
import { opacityDefaultUnder, pickedOutNames } from './pickOut.ts'
import { paintedField } from './syntenyColorBy.ts'
import { syntenyEncodingConfigSchema } from './syntenyEncodingConfigSchema.ts'
import { rowFetchRegions } from './syntenyFetchWindow.ts'
import { syntenyIndelsConfigSchema } from './syntenyIndelsConfigSchema.ts'
import {
  opacitySnapshotOf,
  syntenyOpacityConfigSchema,
} from './syntenyOpacityConfigSchema.ts'
import { syntenyTrackPalette } from './trackColors.ts'

import type { RefNamePosition } from './colorFunctions.ts'
import type { AttributeRange, SyntenyColorPaint } from './colorRamps.ts'
import type { SyntenyOpacitySnapshot } from './syntenyOpacityConfigSchema.ts'
import type { Region } from '@jbrowse/core/util'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'
import type {
  IAnyType,
  Instance,
  ModelPropertiesDeclaration,
} from '@jbrowse/mobx-state-tree'

// What the synteny and dotplot tables share: an axis as a host describes it,
// the view's color and opacity settings read off their config objects, a
// fetch's per-feature channels as table columns, and the key the view shows.

export interface AxisRegionArgs {
  refName: string
  start: number
  end: number
  reversed?: boolean
}

/**
 * One axis of a comparative view as a host writes it: the regions it shows,
 * end to end, the assembly they are on (unset, the adapter's own name for
 * that side), the pixels it draws them across, which sets the zoom, and the
 * order a color by contig name hands its palette out in: `refNamePosition`,
 * the axis's assembly's own (`Assembly.getRefNamePosition`), else the
 * contigs of `refNames` in order, else the regions'. `displayedRegions` are
 * what the view displays, which `regions` are windows into: one locus's
 * whole contig, as the browser shows a locus; unset, `regions` themselves.
 */
export interface AxisArgs {
  regions: AxisRegionArgs[]
  displayedRegions?: AxisRegionArgs[]
  assemblyName?: string
  width: number
  refNames?: string[]
  refNamePosition?: RefNamePosition
}

export interface ComparativeAxis {
  regions: Region[]
  refNames: string[]
  refNamePosition?: RefNamePosition
  bpPerPx: number
  assemblyName: string
  /** cumulative bp before each region, no padding, as the views lay them out */
  before: number[]
}

/** `AxisArgs` resolved against the adapter: side 0 is the adapter's query, 1 its target. */
export function comparativeAxis(
  axis: AxisArgs,
  adapterConfig: Record<string, unknown>,
  side: 0 | 1,
): ComparativeAxis {
  const names = adapterAssemblyNames(adapterConfig)
  const assemblyName = axis.assemblyName ?? names[side] ?? names[0] ?? ''
  const regions = axis.regions.map(r => ({ ...r, assemblyName }))
  const before: number[] = []
  let total = 0
  for (const r of regions) {
    before.push(total)
    total += r.end - r.start
  }
  return {
    regions,
    refNames: axis.refNames ?? [...new Set(regions.map(r => r.refName))],
    refNamePosition: axis.refNamePosition,
    assemblyName,
    before,
    bpPerPx: total / Math.max(1, axis.width),
  }
}

/**
 * An axis framed as the view frames it: `window`, the regions the host asked
 * for at the zoom their width sets, and `frame`, the displayed regions they
 * are windows into at that zoom, scrolled `offsetPx` to the window, with
 * `fetchRegions`, the window and the view's pan buffer, snapped and clamped
 * to the frame (`rowFetchRegions`). A window no displayed region holds
 * frames itself.
 */
export function comparativeFrame(
  axis: AxisArgs,
  adapterConfig: Record<string, unknown>,
  side: 0 | 1,
) {
  const window = comparativeAxis(axis, adapterConfig, side)
  const displayed = comparativeAxis(
    { ...axis, regions: axis.displayedRegions ?? axis.regions },
    adapterConfig,
    side,
  )
  const holding = window.regions.map(w =>
    displayed.regions.findIndex(
      d => d.refName === w.refName && d.start <= w.start && d.end >= w.end,
    ),
  )
  const frame = {
    ...(holding.includes(-1) ? window : displayed),
    bpPerPx: window.bpPerPx,
  }
  const first = window.regions[0]
  const at = holding.includes(-1) ? 0 : (holding[0] ?? 0)
  const held = frame.regions[at]
  const offsetBp =
    first && held
      ? frame.before[at]! +
        (held.reversed ? held.end - first.end : first.start - held.start)
      : 0
  const offsetPx = offsetBp / window.bpPerPx
  return {
    window,
    frame,
    offsetPx,
    fetchRegions: rowFetchRegions({
      displayedRegions: frame.regions,
      minimumBlockWidth: 0,
      width: axis.width,
      bpPerPx: window.bpPerPx,
      offsetPx,
    }),
  }
}

/**
 * A cumulative-bp coordinate back on its region: the index of the region it
 * falls in and the genomic coordinate there. `hint` is another coordinate of
 * the same shape, which settles a point on the seam between two regions.
 */
export function locateCum(axis: ComparativeAxis, cum: number, hint = cum) {
  const { regions, before } = axis
  const mid = (cum + hint) / 2
  let i = 0
  for (let k = 0; k < regions.length; k++) {
    const r = regions[k]!
    if (mid >= before[k]! && mid <= before[k]! + (r.end - r.start)) {
      i = k
      break
    }
  }
  const r = regions[i]!
  const off = Math.min(Math.max(cum - before[i]!, 0), r.end - r.start)
  return { region: i, coord: r.reversed ? r.end - off : r.start + off }
}

/**
 * Both ends of a span from `a` to `b` in cumulative bp back on the axis: the
 * region `a` falls in, and the genomic coordinate of each end.
 */
export function locateSpan(axis: ComparativeAxis, a: number, b: number) {
  const from = locateCum(axis, a, b)
  return {
    region: from.region,
    from: from.coord,
    to: locateCum(axis, b, a).coord,
  }
}

/** The order `query` and `target` painting hand the palette out in: the axis's assembly's, else its contigs'. */
export function axisNamePosition(axis: ComparativeAxis) {
  return axis.refNamePosition ?? positionIn(axis.refNames)
}

/** Each of `refNames` by its index, the order a palette is handed out in. */
export function positionIn(refNames: readonly string[]) {
  const position = new Map(refNames.map((name, i) => [name, i]))
  return (refName: string) => position.get(refName)
}

/**
 * The `RefNamePosition` a chromosome-painting field hands its palette out by,
 * as `refNamePositionFor` reads it off two axes a host laid out: `query`
 * reads the first axis's contigs, `target` the second's.
 */
export function axesNamePositionFor(
  field: string | undefined,
  [query, target]: readonly [ComparativeAxis, ComparativeAxis],
) {
  return field === 'query'
    ? axisNamePosition(query)
    : field === 'target'
      ? axisNamePosition(target)
      : undefined
}

export type ColorArg = string | Record<string, unknown> | undefined
export type OpacityArg = number | SyntenyOpacitySnapshot | undefined
export type FilterArg = readonly FieldPredicate[] | undefined

const sharedParts = {
  encoding: types.stripDefault(syntenyEncodingConfigSchema, {}),
  filter: types.stripDefault(fieldPredicateArray(), []),
  indels: types.stripDefault(syntenyIndelsConfigSchema, {}),
}

/** The settings of a view `V` beyond those every comparative view's tables read. */
export type ViewParts<V> = Record<
  Exclude<keyof V, keyof typeof sharedParts>,
  IAnyType
>

/**
 * A comparative view's settings as its tables read them: `encoding`, `filter`
 * and `indels`, which the linear synteny and dotplot views share, and the
 * view's own `parts`, each through the type the view holds it in, so every
 * default is the view's. A snapshot's v4.3.0 spellings lift first
 * (`liftSyntenyViewSettings`); then `create` refuses a key no part declares,
 * at any depth, naming the keys it takes.
 */
export function comparativeViewSettings<P extends ModelPropertiesDeclaration>(
  parts: P,
) {
  const properties = { ...sharedParts, ...parts }
  const keys = Object.keys(properties)
  const model = types
    .model('view', properties)
    .preProcessSnapshot((snap: Record<string, unknown> | undefined) => {
      const lifted = liftSyntenyViewSettings(snap) ?? {}
      const unknown = Object.keys(lifted).filter(k => !keys.includes(k))
      if (unknown.length > 0) {
        throw new Error(
          `view takes no ${unknown.join(', ')}; its keys are ${keys.join(', ')}`,
        )
      }
      return lifted
    })
  return {
    create: (...args: Parameters<typeof model.create>) =>
      refusingUndeclaredKeys(() => model.create(...args)),
  }
}

export interface ViewColorSettings {
  /** the sequences picked out, whose alignments draw over the rest */
  pickedOut: readonly string[]
  field: string | undefined
  valueColor?: string
  paint: SyntenyColorPaint
  names?: readonly string[]
  title?: string
  descending?: boolean
  trackColor: string
  fade?: SyntenyOpacitySnapshot
  level: number
  attributeRanges: Record<string, AttributeRange>
  /** `encoding.color` and `encoding.opacity` as config objects, every slot filled, `value` the view's default opacity where unset */
  config: {
    encoding: {
      color: Record<string, unknown>
      opacity: Record<string, unknown>
    }
  }
}

/**
 * The view's `encoding.color` and `encoding.opacity` as the color pass reads
 * them: the field painted (`reference` resolved to the query side, as a two-row view does),
 * the constant under it, the ramp or label settings, the opacity level every
 * alignment draws at and the fade a field applies under it.
 */
export function viewColorSettings({
  encoding,
  defaultOpacity,
  attributeRanges,
}: {
  encoding: Instance<typeof syntenyEncodingConfigSchema>
  defaultOpacity: number
  attributeRanges: Record<string, AttributeRange>
}): ViewColorSettings {
  const conf = encoding.color
  const setting = colorSnapshotOf(conf)
  const field0 = paintedField(setting)
  const field = field0 === 'reference' ? 'query' : field0
  const opacitySnap = opacitySnapshotOf(encoding.opacity)
  const ordered = orderAttributeLabels(
    attributeRanges,
    setting.scale.domain,
    setting.scale.range,
  )
  const pickedOut = pickedOutNames(field0, setting.scale)
  const unsetOpacity = opacityDefaultUnder(defaultOpacity, pickedOut)
  return {
    field,
    pickedOut,
    valueColor: setting.value,
    paint: colorPaintOf(conf),
    names: setting.scale.names,
    title: setting.legend.title,
    descending: setting.legend.descending,
    trackColor: syntenyTrackPalette[0]!,
    fade: opacityFadeOf(opacitySnap),
    level: opacityLevel(opacitySnap, unsetOpacity, ordered),
    attributeRanges: ordered,
    config: {
      encoding: {
        color: fullConfSnapshot(conf),
        opacity: fullConfSnapshot(
          syntenyOpacityConfigSchema.create({
            ...opacitySnap,
            value: opacitySnap.value ?? unsetOpacity,
          }),
        ),
      },
    },
  }
}

/**
 * The per-feature channels a fetch carried, as columns: a number channel as
 * its numbers (NaN where a feature has none), a text column as its labels.
 * `mappingQual` is written as `mapq`, the name the view paints it under.
 */
function attributeColumns(
  attributes: Record<string, Float32Array>,
  attributeRanges: Record<string, AttributeRange>,
) {
  const out: Record<string, (number | string | null)[]> = {}
  for (const [name, range] of Object.entries(attributeRanges)) {
    const values = attributes[name]
    if (!values) {
      continue
    }
    const key = name === 'mappingQual' ? 'mapq' : name
    out[key] = isAttributeLabels(range)
      ? Array.from(values, v => (Number.isNaN(v) ? null : range.labels[v]!))
      : Array.from(values, v => (Number.isNaN(v) ? null : v))
  }
  return out
}

/**
 * The blocks the alignments table lists, the `drawn` ones in fetch order:
 * `pick` reads a per-block column at them, `named` a column of ids into
 * `dict`, `attributes` is every channel the fetch carried
 * (`attributeColumns`), and `rowOf` a block's row.
 */
export function drawnRows(
  drawn: ReadonlySet<number>,
  {
    attributes,
    attributeRanges,
  }: {
    attributes: Record<string, Float32Array>
    attributeRanges: Record<string, AttributeRange>
  },
) {
  const rows = [...drawn].sort((a, b) => a - b)
  const index = new Map(rows.map((f, row) => [f, row]))
  function pick<T>(column: ArrayLike<T>) {
    return rows.map(f => column[f]!)
  }
  return {
    rows,
    pick,
    named: (dict: readonly string[], ids: ArrayLike<number>) =>
      rows.map(f => dict[ids[f]!]!),
    attributes: Object.fromEntries(
      Object.entries(attributeColumns(attributes, attributeRanges)).map(
        ([key, column]) => [key, pick(column)],
      ),
    ),
    rowOf: (f: number) => index.get(f)!,
  }
}

/** A packed ABGR color as `#rrggbb`, and its own alpha, 0 to 1. */
export function unpack(abgr: number) {
  return { color: abgrToHex(abgr), alpha: abgrAlpha(abgr) / 255 }
}

/**
 * The key the view shows for its color field: the chips the legend lists,
 * each in the color its alignments paint before the band's opacity, and a
 * ramp's bar as `ramps` (`rampKeyOf`), its no-value row a chip.
 * `legendAlpha` is the alpha the view composites the chips over the band's
 * ground at: the band's opacity, floored at `LEGEND_CHIP_ALPHA_FLOOR` so a
 * faint band's key still tells its colors apart.
 */
export function comparativeLegend(
  settings: ViewColorSettings,
  {
    filter,
    pointBased = false,
    cigarOps,
    trackName,
  }: {
    filter: readonly FieldPredicate[]
    pointBased?: boolean
    cigarOps?: number
    trackName?: string
  },
) {
  const keyed = hasColorKey(settings.field)
  const opts = {
    ...colorKeyOptions({
      field: settings.field,
      filter,
      paint: settings.paint,
      attributeRanges: settings.attributeRanges,
      names: settings.names,
      descending: settings.descending,
    }),
    pointBased,
    cigarOps,
    trackChips:
      trackName === undefined
        ? undefined
        : [{ label: trackName, color: settings.trackColor }],
  }
  const swatch = keyed ? getColorBySwatch(settings.field, opts) : undefined
  const title = settings.title ?? colorByShortLabel(settings.field)
  const chips =
    swatch?.kind === 'chips'
      ? swatch.chips.flatMap(c =>
          c.color === undefined
            ? []
            : [{ label: c.label, color: cssColorToHex(c.color) }],
        )
      : swatch?.missingColor === undefined
        ? []
        : [{ label: NO_VALUE_LABEL, color: cssColorToHex(swatch.missingColor) }]
  return {
    legend: {
      label: chips.map(c => c.label),
      color: chips.map(c => c.color),
    },
    legendTitle: title,
    legendAlpha: legendChipAlpha(settings.level),
    ramps: keyed
      ? colorByScales(settings.field, { ...opts, title })
          .filter(scale => scale.kind === 'ramp')
          .map(rampKeyOf)
      : [],
  }
}
