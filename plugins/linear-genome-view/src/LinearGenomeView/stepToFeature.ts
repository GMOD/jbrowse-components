import {
  getBpDisplayStr,
  getContainingTrack,
  getContainingView,
  getSession,
} from '@jbrowse/core/util'
import { getRpcSessionId } from '@jbrowse/core/util/tracks'
import { onTrackAssembly } from '@jbrowse/display-kit/foundationView'
import { isAlive } from '@jbrowse/mobx-state-tree'
import SkipNextIcon from '@mui/icons-material/SkipNext'
import SkipPreviousIcon from '@mui/icons-material/SkipPrevious'

import type { LinearGenomeViewModel } from './model.ts'
import type { BaseTrackModel } from '@jbrowse/core/pluggableElementTypes/models'
import type { MenuItem } from '@jbrowse/core/ui'
import type { Feature, Region } from '@jbrowse/core/util'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

/** 1 steps rightward on screen, -1 leftward. */
export type StepDirection = 1 | -1

interface Span {
  start: number
  end: number
}

/** Which fetched features a display draws, read as each step starts. */
export interface StepSettings {
  /** predicates the worker tests, on fields only its record holds */
  filters?: FieldPredicate[]
  /**
   * What the worker sends of each feature beside its position, as
   * CoreGetFeatures' `fields`; unset, the whole feature
   */
  fields?: Record<string, string>
  /** what the main thread tests after them */
  drawn?: (features: Feature[]) => Feature[] | Promise<Feature[]>
}

const FIRST_SPAN_BP = 1000
const SPAN_GROWTH = 8
const MAX_SPAN_BP = FIRST_SPAN_BP * SPAN_GROWTH ** 7
const MAX_READ_BYTES = 1_000_000
// What one step may read before it gives up, so a filter that hides
// everything ahead costs seconds rather than the rest of the file
const MAX_STEP_BYTES = 20_000_000
const MAX_STEP_READS = 200

/**
 * The nearest feature wholly past `edge`, the 0-based bp at the side of the
 * screen the step heads for. Reads outward in spans that grow while they come
 * back empty, each cut to `MAX_READ_BYTES` first: past a gap, the next span
 * can be the dense part. `isCurrent` turning false stops it between reads.
 */
export async function findFeaturePast({
  displayedRegions,
  edge,
  direction,
  readBytes,
  readFeatures,
  isCurrent = () => true,
}: {
  displayedRegions: readonly Region[]
  edge: { index: number; bp: number }
  direction: StepDirection
  readBytes: (region: Region) => Promise<number | undefined>
  readFeatures: (region: Region) => Promise<Span[]>
  isCurrent?: () => boolean
}) {
  let reads = 0
  let bytesRead = 0
  let searchedBp = 0
  // kept from one region to the next, or a run of small contigs would each
  // start over
  let span = FIRST_SPAN_BP
  for (
    let index = edge.index;
    index >= 0 && index < displayedRegions.length;
    index += direction
  ) {
    const region = displayedRegions[index]!
    const rising = (direction === 1) !== !!region.reversed
    const passed =
      direction === 1
        ? displayedRegions.slice(0, index)
        : displayedRegions.slice(index + 1)
    let from =
      index === edge.index ? edge.bp : rising ? region.start : region.end
    while (rising ? from < region.end : from > region.start) {
      if (reads >= MAX_STEP_READS || bytesRead >= MAX_STEP_BYTES) {
        return { status: 'gaveUp' as const, searchedBp }
      }
      const size = await affordableSpan(span, bp =>
        readBytes(spanPast(region, from, bp, rising)),
      )
      const read = spanPast(region, from, size.span, rising)
      const features = isCurrent() ? await readFeatures(read) : []
      if (!isCurrent()) {
        return { status: 'stopped' as const }
      }
      const nearest = nearestPast(features, region, from, rising, passed)
      if (nearest) {
        return {
          status: 'found' as const,
          ...nearest,
          index,
          refName: region.refName,
          rising,
        }
      }
      reads++
      bytesRead += size.bytes
      searchedBp += read.end - read.start
      from = rising ? read.end : read.start
      span = Math.min(size.span * SPAN_GROWTH, MAX_SPAN_BP)
    }
  }
  return { status: 'end' as const }
}

// The largest cut of `span` within `MAX_READ_BYTES`. Where even the smallest is
// over, an index coarser than that, the largest costing no more than it does.
async function affordableSpan(
  span: number,
  bytesOf: (span: number) => Promise<number | undefined>,
) {
  let cut = { span, bytes: (await bytesOf(span)) ?? 0 }
  let cheapest = cut
  while (cut.span > FIRST_SPAN_BP && cut.bytes > MAX_READ_BYTES) {
    const smaller = cut.span / SPAN_GROWTH
    cut = { span: smaller, bytes: (await bytesOf(smaller)) ?? 0 }
    if (cut.bytes < cheapest.bytes) {
      cheapest = cut
    }
  }
  return cut.bytes > MAX_READ_BYTES ? cheapest : cut
}

function spanPast(region: Region, from: number, span: number, rising: boolean) {
  return {
    ...region,
    start: rising
      ? Math.max(region.start, Math.floor(from))
      : Math.max(region.start, Math.floor(from - span)),
    end: rising
      ? Math.min(region.end, Math.ceil(from + span))
      : Math.min(region.end, Math.ceil(from)),
  }
}

// A feature running past the region's end is as long as the region shows it.
// One running in over the end the step enters by, off a region already
// `passed`, is the rest of a feature the step has been by.
function nearestPast(
  features: Span[],
  region: Region,
  from: number,
  rising: boolean,
  passed: readonly Region[],
) {
  let nearest: Span | undefined
  for (const f of features) {
    const start = Math.max(f.start, region.start)
    const end = Math.min(f.end, region.end)
    if (
      rising
        ? start >= from && (!nearest || start < nearest.start)
        : end <= from && (!nearest || end > nearest.end)
    ) {
      const runsIn = rising ? f.start < region.start : f.end > region.end
      if (
        !runsIn ||
        !passed.some(
          r =>
            r.refName === region.refName &&
            r.assemblyName === region.assemblyName &&
            f.start < r.end &&
            f.end > r.start,
        )
      ) {
        nearest = { start, end }
      }
    }
  }
  return nearest
}

// Where the view is, to tell whether anything else has moved it
function placeOf(view: LinearGenomeViewModel) {
  const { offsetPx, bpPerPx, displayedRegions } = view
  return { offsetPx, bpPerPx, displayedRegions }
}

type Place = ReturnType<typeof placeOf>

function isAt(view: LinearGenomeViewModel, place: Place) {
  const now = isAlive(view) ? placeOf(view) : undefined
  return (
    now?.offsetPx === place.offsetPx &&
    now.bpPerPx === place.bpPerPx &&
    now.displayedRegions === place.displayedRegions
  )
}

async function step(
  self: IStateTreeNode,
  view: LinearGenomeViewModel,
  direction: StepDirection,
  { filters, fields, drawn = features => features }: StepSettings,
) {
  const session = getSession(self)
  const { rpcManager } = session
  const { adapterConfig } = getContainingTrack(self) as BaseTrackModel
  const sessionId = getRpcSessionId(self)
  const onTrack = onTrackAssembly(self)
  const started = placeOf(view)
  const screenBp = view.width * view.bpPerPx
  const { index, offset } = view.pxToBp(direction === 1 ? view.width : 0)
  const edgeRegion = view.displayedRegions[index]!
  const isCurrent = () => isAlive(self) && isAt(view, started)
  const outcome = await findFeaturePast({
    displayedRegions: started.displayedRegions,
    edge: {
      index,
      // not `coord`, the 1-based base under the pixel; rounded, since a whole
      // base computed off pixels can land a hair to either side
      bp:
        Math.round(
          (edgeRegion.reversed
            ? edgeRegion.end - offset
            : edgeRegion.start + offset) * 1e6,
        ) / 1e6,
    },
    direction,
    isCurrent,
    readBytes: async region =>
      onTrack(region.assemblyName)
        ? // eslint-disable-next-line no-restricted-syntax -- reports nothing: an index read, with no surface up to show a phase
          rpcManager.call(sessionId, 'CoreGetRegionByteEstimate', {
            adapterConfig,
            regions: [region],
            scope: 'wholeRequest',
          })
        : 0,
    readFeatures: async region => {
      if (!onTrack(region.assemblyName)) {
        return []
      }
      // eslint-disable-next-line no-restricted-syntax -- reports nothing: each read is capped small, with no surface up to show a phase
      const features = await rpcManager.call(sessionId, 'CoreGetFeatures', {
        adapterConfig,
        regions: [region],
        filters,
        fields,
      })
      return isCurrent()
        ? (await drawn(features)).map(f => ({
            start: f.get('start'),
            end: f.get('end'),
          }))
        : []
    },
  })
  const side = direction === 1 ? 'right' : 'left'
  if (outcome.status === 'found') {
    const { start, end, rising, refName, index } = outcome
    // one longer than the screen shows the end the step arrives at
    const coord =
      end - start <= screenBp ? (start + end) / 2 : rising ? start : end
    view.centerAt(coord, refName, index)
    return { movedTo: placeOf(view) }
  }
  if (outcome.status === 'end') {
    session.notify(`No more features to the ${side}`, 'info')
  } else if (outcome.status === 'gaveUp') {
    session.notify(
      `No features in the next ${getBpDisplayStr(outcome.searchedBp)} to the ${side}`,
      'info',
    )
  }
  return outcome.status === 'stopped'
    ? undefined
    : { movedTo: started, nothingFor: { self, direction } }
}

interface StepResult {
  movedTo?: Place
  nothingFor?: { self: IStateTreeNode; direction: StepDirection }
}

const lastStep = new WeakMap<object, Promise<StepResult | undefined>>()

/**
 * Center the view on the nearest feature this display draws off the side of
 * the screen `direction` names. A click made while a step runs waits for it, so
 * quick clicks each count, and is dropped where something else has moved the
 * view since, or that step already found nothing the same way.
 */
export function stepToFeature(
  self: IStateTreeNode,
  direction: StepDirection,
  settings: () => StepSettings,
) {
  const view = getContainingView(self) as LinearGenomeViewModel
  const clickedAt = placeOf(view)
  const prior = lastStep.get(view) ?? Promise.resolve(undefined)
  const next = prior.then(async before => {
    const { movedTo, nothingFor } = before ?? {}
    if (nothingFor?.self === self && nothingFor.direction === direction) {
      return before
    }
    if (isAlive(self) && isAt(view, movedTo ?? clickedAt)) {
      try {
        return await step(self, view, direction, settings())
      } catch (e) {
        console.error(e)
        if (isAlive(self)) {
          getSession(view).notifyError(`${e}`, e)
        }
      }
    }
    return undefined
  })
  lastStep.set(view, next)
  void next.then(() => {
    if (lastStep.get(view) === next) {
      lastStep.delete(view)
    }
  })
  return next
}

/** Rows that step the view between a display's features, menu left open. */
export function stepToFeatureMenuItems(
  self: IStateTreeNode,
  settings: () => StepSettings = () => ({}),
): MenuItem[] {
  return 'centerAt' in getContainingView(self)
    ? [
        {
          label: 'Next feature',
          icon: SkipNextIcon,
          keepMenuOpen: true,
          onClick: () => {
            void stepToFeature(self, 1, settings)
          },
        },
        {
          label: 'Previous feature',
          icon: SkipPreviousIcon,
          keepMenuOpen: true,
          onClick: () => {
            void stepToFeature(self, -1, settings)
          },
        },
      ]
    : []
}
