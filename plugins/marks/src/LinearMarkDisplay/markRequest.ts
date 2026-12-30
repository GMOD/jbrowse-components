/**
 * The worker request as the config declares it: each mark's encoding and step
 * list in the wire form `CoreGetEncodedLayers` takes, every slot written out so
 * a slot left at its default and one written at it are one fetch.
 */
import { aggregateFieldName } from '@jbrowse/core/util/aggregateFieldName'
import { withImpliedField } from '@jbrowse/core/util/colorScale'
import {
  isExpressionEntry,
  predicatesOf,
} from '@jbrowse/core/util/fieldPredicate'
import { isFieldPair } from '@jbrowse/core/util/stepOutputs'
import { compareStructural } from 'mobx'

import { binStepWidth } from './autoBin.ts'
import { markShapeScale } from './configSchema.ts'
import { colorLanesOf, markColorOf, wireColorOf } from './markColor.ts'
import { zoomInRange } from './markList.ts'
import {
  MARK_SPECS,
  answersHover,
  interpolationOf,
  markLanes,
  plotsValue,
  readsValue,
} from './markSpecs.ts'
import {
  DEFAULT_BIN_AS,
  DEFAULT_BIN_FIELD,
  DEFAULT_CELLS_FIELD,
  DEFAULT_COVERAGE_AS,
  DEFAULT_FLATTEN_FIELD,
  DEFAULT_FORMULA_AS,
  DEFAULT_PILEUP_AS,
  DEFAULT_PILEUP_FIELDS,
  DEFAULT_TEXT_FIELD,
  DEFAULT_WINDOW_FRAME,
  DEFAULT_X2,
  isWindowFrame,
} from './markVocabulary.ts'
import { stepChannels } from './stepChannels.ts'

import type { MarkConfig, MarkTransformStepConfig } from './configSchema.ts'
import type { MarkColorConfig } from './inheritedColor.ts'
import type { ColorSource } from './markColor.ts'
import type { MarkEntry } from './markList.ts'
import type { MarkSpec } from './markSpecs.ts'
import type { StepChannels } from './stepChannels.ts'
import type {
  AggregateOp,
  LayerRequest,
  PathSpec,
  ShapeEncoding,
  SizeRef,
  MarkEncoding,
  TransformStep,
} from '@jbrowse/core/util/markEncoding'
import type { Region } from '@jbrowse/core/util/types/data'

// The config's raw slot values as the worker's encoding, each channel left
// unwritten taking what the mark's steps fill: a `jexl:` string crosses
// untouched, which is why nothing here reads through `getConf`.
export function encodingOf(
  mark: MarkConfig,
  filled: StepChannels = {},
  inherited?: MarkColorConfig,
  unset?: ColorSource,
): MarkEncoding {
  const { x, shape, strokeWidth } = mark.encoding
  const text = withImpliedField(
    { value: mark.encoding.text.value, field: mark.encoding.text.field },
    DEFAULT_TEXT_FIELD,
  )
  const y = mark.encoding.y || filled.y
  const row = mark.encoding.row || filled.row
  const spec: MarkSpec = MARK_SPECS[mark.mark.type]
  const channels = spec.channels as readonly string[]
  // The request carries only what the mark's type reads, so editing a slot it
  // draws nothing from refetches no region.
  const reads = (channel: string) => channels.includes(channel)
  // Only a mark whose far foot may lie elsewhere reaches the other end a
  // `mate` step found; a span or bar behind one keeps its own interval.
  const x2 =
    mark.encoding.x2.pos === DEFAULT_X2 &&
    !mark.encoding.x2.refName &&
    spec.farFoot
      ? (filled.x2 ?? mark.encoding.x2)
      : mark.encoding.x2
  const shapeEncoding: ShapeEncoding =
    markShapeScale(shape) === 'none'
      ? shape.value
      : {
          field: shape.field,
          scale: 'ordinal',
          range:
            shape.scale.range.length > 0 ? [...shape.scale.range] : undefined,
          domain:
            shape.scale.domain.length > 0 ? [...shape.scale.domain] : undefined,
        }
  return {
    x,
    // A far end on another sequence names the field holding which; a plain
    // position crosses as the field alone.
    x2: x2.refName ? { refName: x2.refName, pos: x2.pos } : x2.pos,
    // The field alone: the worker reads a value, and the scale it is read
    // through is the display's `encoding.y`. Shipping that scale would put the
    // axis type and its bounds in the fetch's inputs, so a menu toggle
    // between linear and log would refetch every region to no effect.
    y: reads('y') && y ? y : undefined,
    row: (reads('row') && row) || undefined,
    // The display paints every color but a `jexl:` callback off what the
    // worker reads (`markColor.ts`), so an edit to one refetches nothing.
    color: wireColorOf(
      markColorOf(mark, filled, undefined, [], inherited, unset),
    ),
    ...(reads('shape') ? { shape: shapeEncoding } : {}),
    ...(reads('text') && text.field
      ? { text: text.field }
      : reads('text') && text.value !== undefined
        ? { text: { value: text.value } }
        : {}),
    // A link's stroke width crosses as the worker's `size`, the lane it
    // fills.
    ...(reads('strokeWidth') && strokeWidth.field !== ''
      ? { size: sizeRefOf(strokeWidth) }
      : {}),
  }
}

function sizeRefOf({
  field,
  scale,
}: MarkConfig['encoding']['strokeWidth']): SizeRef {
  const { type, domainMin, domainMax, range } = scale
  return {
    field,
    scale: type,
    ...(domainMin === undefined ? {} : { domainMin }),
    ...(domainMax === undefined ? {} : { domainMax }),
    ...(range.length === 2
      ? { range: [Number(range[0]), Number(range[1])] as [number, number] }
      : {}),
  }
}

function pairOf(
  values: readonly string[],
  fallback: readonly [string, string],
): [string, string] {
  return isFieldPair(values) ? [values[0], values[1]] : [...fallback]
}

/**
 * The field a position lane's number came from: the one a `bin` read where
 * the bin wrote the lane's field, since the bin writes NaN edges for a feature
 * lacking it, and the lane's own field where a later step made it anew.
 */
export function positionSource(
  steps: readonly MarkTransformStepConfig[],
  field: string,
): string {
  for (const step of steps.toReversed()) {
    if (
      step.type === 'bin' &&
      pairOf(step.as, DEFAULT_BIN_AS).includes(field)
    ) {
      return intervalFields(step) ? field : step.field || DEFAULT_BIN_FIELD
    }
    if (
      step.type === 'coverage' ||
      step.type === 'flatten' ||
      step.type === 'cells' ||
      (step.type === 'formula' && step.as === field)
    ) {
      return field
    }
  }
  return field
}

// A window's frame as the worker takes it: the one written where the step
// reads it, else the default, which the rule list names.
function frameOf(frame: unknown): [number | null, number | null] {
  return isWindowFrame(frame) ? [frame[0], frame[1]] : [...DEFAULT_WINDOW_FRAME]
}

function binEdgesOf(step: { as: readonly string[] }) {
  return pairOf(step.as, DEFAULT_BIN_AS)
}

// The interval a `bin` cuts at its edges, where its `fields` names two; any
// other number bins by `field`, as the rule list says.
function intervalFields(step: {
  fields: readonly string[]
}): [string, string] | undefined {
  return isFieldPair(step.fields) ? [step.fields[0], step.fields[1]] : undefined
}

/**
 * The edges the last `bin` of the display's own steps wrote, which a mark's
 * `aggregate` behind it groups by when it names no fields of its own, as one
 * behind a bin in the mark's own steps does.
 */
export function lastBinEdges(steps: readonly MarkTransformStepConfig[]) {
  const bin = steps.findLast(step => step.type === 'bin')
  return bin?.type === 'bin' ? binEdgesOf(bin) : undefined
}

// An aggregate's or a window's ops as the worker's: an emptied field or
// weight left off, and each named as the channel reader named it.
function opsOf(
  ops: readonly {
    op: AggregateOp['op']
    field: string
    weight: string
    as: string
  }[],
) {
  return ops.map((o): AggregateOp => {
    const op = {
      op: o.op,
      field: o.field || undefined,
      weight: o.weight || undefined,
    }
    return { ...op, as: o.as || aggregateFieldName(op) }
  })
}

/**
 * A step list as the worker's, with an `auto` bin resolved at `bpPerPx` and
 * an emptied name written as the default the channel reader assumed for it.
 * `binEdges` is what an aggregate naming no groupby groups by before any bin
 * of this list: the display's last bin's, for a mark's list. With no
 * `bpPerPx` it is the fetch's settings key rather than the worker's
 * ({@link binStepWidth}).
 */
export function stepsOf(
  steps: readonly MarkTransformStepConfig[],
  bpPerPx: number | undefined,
  binEdges?: [string, string],
): TransformStep[] {
  return steps.map((step): TransformStep => {
    switch (step.type) {
      case 'filter':
        return { type: 'filter', expr: step.expr }
      case 'formula':
        return {
          type: 'formula',
          expr: step.expr,
          as: step.as || DEFAULT_FORMULA_AS,
        }
      case 'bin': {
        binEdges = binEdgesOf(step)
        const width = binStepWidth(step.step, bpPerPx)
        const fields = intervalFields(step)
        return fields
          ? { type: 'bin', step: width, fields, as: binEdges }
          : {
              type: 'bin',
              step: width,
              field: step.field || DEFAULT_BIN_FIELD,
              as: binEdges,
            }
      }
      case 'aggregate':
        return {
          type: 'aggregate',
          groupby:
            step.groupby.length > 0 ? [...step.groupby] : (binEdges ?? []),
          ops: opsOf(step.ops),
        }
      case 'window':
        return {
          type: 'window',
          groupby: [...step.groupby],
          frame: frameOf(step.frame),
          ops: opsOf(step.ops),
        }
      case 'coverage':
        return { type: 'coverage', as: step.as || DEFAULT_COVERAGE_AS }
      case 'flatten':
        return {
          type: 'flatten',
          field: step.field || DEFAULT_FLATTEN_FIELD,
          index: step.index,
          key: step.key,
          keepEmpty: step.keepEmpty,
        }
      case 'cells':
        return { type: 'cells', field: step.field || DEFAULT_CELLS_FIELD }
      case 'pileup':
        return {
          type: 'pileup',
          as: step.as || DEFAULT_PILEUP_AS,
          fields: pairOf(step.fields, DEFAULT_PILEUP_FIELDS),
          padding: step.padding,
        }
      case 'mate':
        return { type: 'mate' }
    }
  })
}

/**
 * Whether a mark plots a `y`, named or filled by its steps, and so folds into
 * the axis and stands at its value.
 */
export function marksValue(mark: MarkConfig, channels: StepChannels) {
  return plotsValue(mark.mark.type) && (mark.encoding.y !== '' || !!channels.y)
}

/** A mark's type, zoom range and whether it stands at a value, what the mark list is built from. */
export function markEntryOf(
  mark: MarkConfig,
  channels: StepChannels,
): MarkEntry {
  const valued = marksValue(mark, channels)
  const { type } = mark.mark
  // The one `interpolate`, as the link and the line shapes each name it.
  const interpolate = interpolationOf(type, mark.mark.interpolate)
  return {
    type,
    minBpPerPx: mark.minBpPerPx,
    maxBpPerPx: mark.maxBpPerPx,
    placed: !readsValue(type) || valued,
    valued,
    linkShape:
      interpolate === 'linear'
        ? 'line'
        : interpolate === 'arc'
          ? 'arc'
          : interpolate === 'nested'
            ? 'nested'
            : 'dome',
    ...(type === 'link' && mark.mark.bandPosition
      ? { bandPosition: mark.mark.bandPosition }
      : {}),
    interpolate: interpolate === 'linear' ? 'linear' : 'step',
  }
}

/**
 * A `filter` list as the worker's steps: each expression its own step, and
 * the field tests one step of predicates; none for an empty list.
 */
export function filterStepsOf(list: unknown): TransformStep[] {
  const entries = predicatesOf(list)
  const predicates = entries.filter(p => !isExpressionEntry(p))
  return [
    ...entries
      .filter(isExpressionEntry)
      .map(p => ({ type: 'filter' as const, expr: p.field })),
    ...(predicates.length > 0 ? [{ type: 'filter' as const, predicates }] : []),
  ]
}

/**
 * One mark's worker request at `bpPerPx`: its encoding, its steps (its own
 * `transform`, then its `filter`), and the lanes its type reads. A mark that
 * may plot a value but names none asks for no `y` lane, so the worker fills
 * no zeros for it to stand at; the same for a stroke width no field feeds.
 * `tooltip` is the field naming each feature on the hover, which a mark
 * answering hovers asks the `tooltip` lane for; empty, none does.
 *
 * An `auto` bin of the mark's own resolves at the bound it next draws at
 * ({@link zoomInRange}), so a zoom outside its range moves nothing.
 */
export function markLayerRequest(
  mark: MarkConfig,
  channels: StepChannels,
  bpPerPx: number,
  binEdges?: [string, string],
  inherited?: MarkColorConfig,
  unset?: ColorSource,
  tooltip = '',
): LayerRequest {
  return markLayerRequestAt(
    mark,
    channels,
    bpPerPx,
    binEdges,
    inherited,
    unset,
    tooltip,
  )
}

// `markLayerRequest` over a zoom that may be absent, in which case the request
// is the fetch's settings key rather than the worker's (`stepsOf`). Not in the
// plugin's exports: a caller outside states a zoom.
function markLayerRequestAt(
  mark: MarkConfig,
  channels: StepChannels,
  bpPerPx: number | undefined,
  binEdges?: [string, string],
  inherited?: MarkColorConfig,
  unset?: ColorSource,
  tooltip = '',
): LayerRequest {
  const transform = [
    ...stepsOf(
      mark.transform,
      bpPerPx === undefined ? undefined : zoomInRange(mark, bpPerPx),
      binEdges,
    ),
    ...filterStepsOf(mark.filter),
  ]
  const color = markColorOf(mark, channels, undefined, [], inherited, unset)
  const named = tooltip !== '' && answersHover(mark.mark.type)
  const lanes = markLanes(mark.mark.type, colorLanesOf(color)).filter(
    lane =>
      (lane !== 'y' || marksValue(mark, channels)) &&
      (lane !== 'size' || mark.encoding.strokeWidth.field !== ''),
  )
  const encoding = encodingOf(mark, channels, inherited, unset)
  return {
    encoding: named ? { ...encoding, tooltip } : encoding,
    lanes: named ? [...lanes, 'tooltip'] : lanes,
    ...(transform.length > 0 ? { transform } : {}),
    ...(specOfMark(mark).path ? { path: pathOf(mark, color) } : {}),
  }
}

/**
 * The steps that run before each mark's encode, in order: the shared steps
 * (the display's, then the facet's), then the mark's own.
 */
export function markStepListsOf(
  marks: readonly MarkConfig[],
  sharedSteps: readonly MarkTransformStepConfig[] = [],
): MarkTransformStepConfig[][] {
  return marks.map(m => [...sharedSteps, ...m.transform])
}

/**
 * The channels each mark's steps fill where its encoding leaves them
 * unwritten.
 */
export function markChannelsOf(
  marks: readonly MarkConfig[],
  sharedSteps: readonly MarkTransformStepConfig[] = [],
) {
  return markStepListsOf(marks, sharedSteps).map(steps => stepChannels(steps))
}

/**
 * The worker request for a mark list, one layer per mark: an `aggregate`
 * naming no groupby groups by the last `bin` of the shared steps, a mark
 * naming no color paints `inherited`, and one where neither names one paints
 * `unset`; every mark answering hovers reads `tooltip`, the field naming
 * the hovered feature, where it is not empty.
 */
export function layerRequestsOf(
  marks: readonly MarkConfig[],
  channels: readonly StepChannels[],
  bpPerPx: number,
  sharedSteps: readonly MarkTransformStepConfig[] = [],
  inherited?: MarkColorConfig,
  unset?: ColorSource,
  tooltip = '',
) {
  return layerRequestsAt(
    marks,
    channels,
    bpPerPx,
    sharedSteps,
    inherited,
    unset,
    tooltip,
  )
}

/**
 * `layerRequestsOf` over a zoom that may be absent, in which case every
 * `auto` bin stands at `AUTO_BIN_KEY_STEP` and the requests are the fetch's
 * settings key rather than the worker's. In-package only, and not in the
 * plugin's exports: a request built this way is never sent.
 */
export function layerRequestsAt(
  marks: readonly MarkConfig[],
  channels: readonly StepChannels[],
  bpPerPx: number | undefined,
  sharedSteps: readonly MarkTransformStepConfig[] = [],
  inherited?: MarkColorConfig,
  unset?: ColorSource,
  tooltip = '',
) {
  const binEdges = lastBinEdges(sharedSteps)
  return marks.map((m, i) =>
    markLayerRequestAt(
      m,
      channels[i]!,
      bpPerPx,
      binEdges,
      inherited,
      unset,
      tooltip,
    ),
  )
}

function specOfMark(mark: MarkConfig): MarkSpec {
  return MARK_SPECS[mark.mark.type]
}

// A path's series split by its ordinal color's field, as a Vega-Lite line
// is, and the gap it breaks at where the mark writes one.
function pathOf(mark: MarkConfig, color: ColorSource): PathSpec {
  return {
    ...(color.kind === 'categories' ? { by: color.encoding.field } : {}),
    ...(mark.mark.gapBp === undefined ? {} : { gapBp: mark.mark.gapBp }),
  }
}

/**
 * The request with every layer asking which fetched feature each instance
 * draws where a `flatten` may fan features out into their child features, so
 * a hover on one block answers the whole feature in every mark.
 */
export function withRootLane<
  R extends {
    layers: LayerRequest[]
    transform: TransformStep[]
    facet?: { transform?: TransformStep[] }
  },
>(request: R): R {
  const fansFeatures = (steps: readonly TransformStep[] | undefined) =>
    steps?.some(step => step.type === 'flatten')
  return fansFeatures(request.transform) ||
    fansFeatures(request.facet?.transform) ||
    request.layers.some(layer => fansFeatures(layer.transform))
    ? {
        ...request,
        layers: request.layers.map(layer => ({
          ...layer,
          lanes: [...layer.lanes, 'root'],
        })),
      }
    : request
}

/**
 * A region widened to the edges of the bins of each width in `steps` around
 * it, inside its displayed region: the span whose features fill every bin the
 * region touches.
 */
export function toBinEdges(
  region: Region,
  steps: readonly number[],
  bounds: Region,
) {
  return {
    ...region,
    start: Math.max(
      bounds.start,
      Math.min(
        region.start,
        ...steps.map(step => Math.floor(region.start / step) * step),
      ),
    ),
    end: Math.min(
      bounds.end,
      Math.max(
        region.end,
        ...steps.map(step => Math.ceil(region.end / step) * step),
      ),
    ),
  }
}

/** Whether what was `read` for a `loaded` span fills every bin it touches. */
export function holdsWholeBins(
  read: Region,
  loaded: Region,
  steps: readonly number[],
  bounds: Region,
) {
  const { start, end } = toBinEdges(loaded, steps, bounds)
  return read.start <= start && read.end >= end
}

/** A region with `pad` bp more on each side, inside its displayed region. */
export function padRegion(region: Region, pad: number, bounds: Region) {
  return pad > 0
    ? {
        ...region,
        start: Math.max(bounds.start, region.start - pad),
        end: Math.min(bounds.end, region.end + pad),
      }
    : region
}

interface PathRequest {
  adapterConfig?: unknown
  transform?: readonly TransformStep[]
  facet?: { transform?: readonly TransformStep[] }
  layers: readonly {
    encoding: MarkEncoding
    transform?: readonly TransformStep[]
    path?: PathSpec
  }[]
}

// What decides layer `i`'s rows and series, and so how far apart they stand;
// where its line breaks does not.
function rowsOf(request: PathRequest, i: number) {
  const { adapterConfig, transform, facet, layers } = request
  const layer = layers[i]
  return {
    adapterConfig,
    transform,
    facet,
    steps: layer?.transform,
    by: layer?.path?.by,
    row: layer?.encoding.row,
  }
}

/**
 * The bp a region's fetch reads past each end so the rows it loads average
 * whole `window` frames: the widest frame any drawn line spans in the rows the
 * region holds, which the worker measures. Both sides of the frame go on each
 * end, room for a stretch sparser than the median row it measures. 0 where the
 * region holds no rows made by the steps the line runs now.
 */
export function windowPadBp(
  request: PathRequest,
  visible: readonly boolean[],
  held: { layers: readonly { frameBp?: number }[]; request?: PathRequest },
) {
  let pad = 0
  for (const [i, layer] of request.layers.entries()) {
    if (
      visible[i] &&
      layer.path &&
      held.request &&
      compareStructural(rowsOf(held.request, i), rowsOf(request, i))
    ) {
      pad = Math.max(pad, held.layers[i]?.frameBp ?? 0)
    }
  }
  return Math.ceil(pad)
}

interface SteppedRequest {
  transform: readonly TransformStep[]
  facet?: { transform?: readonly TransformStep[] }
  layers: readonly { transform?: readonly TransformStep[] }[]
}

/** Whether a request runs any step over the features it fetches. */
export function runsSteps({ transform, facet, layers }: SteppedRequest) {
  return [transform, facet?.transform, ...layers.map(l => l.transform)].some(
    steps => steps !== undefined && steps.length > 0,
  )
}

// The `bin` steps ahead of the marks `visible` keeps, or of every mark.
function binsOf(request: SteppedRequest, visible?: readonly boolean[]) {
  return [
    ...request.transform,
    ...(request.facet?.transform ?? []),
    ...request.layers.flatMap((layer, i) =>
      (visible?.[i] ?? true) ? (layer.transform ?? []) : [],
    ),
  ].flatMap(step => (step.type === 'bin' && step.step > 0 ? [step] : []))
}

/** Each width, in bp, that a drawn mark's steps bin by. */
export function drawnBinSteps(
  request: SteppedRequest,
  visible: readonly boolean[],
) {
  return [...new Set(binsOf(request, visible).map(bin => bin.step))]
}

/**
 * Whether any mark bins by where a feature ends, one this zoom hides included,
 * since a zoom into its range fetches nothing. A feature ending on a bin's edge
 * counts in the bin starting there and holds no base of it, so a read from that
 * edge leaves it out.
 */
export function binsByEnd(request: SteppedRequest) {
  return binsOf(request).some(bin => bin.field === 'end')
}
