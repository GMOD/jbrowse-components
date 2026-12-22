import {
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
  /** what the main thread tests after them */
  drawn?: (features: Feature[]) => Feature[] | Promise<Feature[]>
}

const FIRST_SPAN_BP = 1000
const SPAN_GROWTH = 8
const MAX_READ_BYTES = 1_000_000

/**
 * The nearest feature wholly past `edge`, the bp at the side of the screen the
 * step heads for, or undefined where the displayed regions hold no more. Reads
 * outward in spans that grow while they come back empty, each cut to
 * `MAX_READ_BYTES` first: past a gap, the next span can be the dense part.
 */
export async function findFeaturePast({
  displayedRegions,
  edge,
  direction,
  readBytes,
  readFeatures,
}: {
  displayedRegions: readonly Region[]
  edge: { index: number; coord: number }
  direction: StepDirection
  readBytes: (region: Region) => Promise<number | undefined>
  readFeatures: (region: Region) => Promise<Span[]>
}) {
  for (
    let index = edge.index;
    index >= 0 && index < displayedRegions.length;
    index += direction
  ) {
    const region = displayedRegions[index]!
    const rising = (direction === 1) !== !!region.reversed
    let from =
      index === edge.index ? edge.coord : rising ? region.start : region.end
    let span = FIRST_SPAN_BP
    while (rising ? from < region.end : from > region.start) {
      let read = spanPast(region, from, span, rising)
      while (
        span > FIRST_SPAN_BP &&
        ((await readBytes(read)) ?? 0) > MAX_READ_BYTES
      ) {
        span /= SPAN_GROWTH
        read = spanPast(region, from, span, rising)
      }
      const nearest = nearestPast(
        await readFeatures(read),
        region,
        from,
        rising,
      )
      if (nearest) {
        return { ...nearest, index, refName: region.refName, rising }
      }
      from = rising ? read.end : read.start
      span *= SPAN_GROWTH
    }
  }
  return undefined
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

// A feature running past the region's end is as long as the region shows it
function nearestPast(
  features: Span[],
  region: Region,
  from: number,
  rising: boolean,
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
      nearest = { start, end }
    }
  }
  return nearest
}

async function step(
  self: IStateTreeNode,
  view: LinearGenomeViewModel,
  direction: StepDirection,
  { filters, drawn = features => features }: StepSettings,
) {
  const session = getSession(self)
  const { rpcManager } = session
  const { adapterConfig } = getContainingTrack(self) as BaseTrackModel
  const sessionId = getRpcSessionId(self)
  const onTrack = onTrackAssembly(self)
  const screenBp = view.width * view.bpPerPx
  const found = await findFeaturePast({
    displayedRegions: view.displayedRegions,
    edge: view.pxToBp(direction === 1 ? view.width : 0),
    direction,
    readBytes: async region =>
      onTrack(region.assemblyName)
        ? // eslint-disable-next-line no-restricted-syntax -- reports nothing: an index read, with no surface up to show a phase
          rpcManager.call(sessionId, 'CoreGetRegionByteEstimate', {
            adapterConfig,
            regions: [region],
            scope: 'wholeRequest',
          })
        : 0,
    readFeatures: async region =>
      onTrack(region.assemblyName)
        ? (
            await drawn(
              // eslint-disable-next-line no-restricted-syntax -- reports nothing: each read is capped small, with no surface up to show a phase
              await rpcManager.call(sessionId, 'CoreGetFeatures', {
                adapterConfig,
                regions: [region],
                filters,
              }),
            )
          ).map(f => ({ start: f.get('start'), end: f.get('end') }))
        : [],
  })
  if (isAlive(view)) {
    if (found) {
      const { start, end, rising, refName, index } = found
      // one longer than the screen shows the end the step arrives at
      const coord =
        end - start <= screenBp ? (start + end) / 2 : rising ? start : end
      view.centerAt(coord, refName, index)
    } else {
      session.notify(
        `No more features to the ${direction === 1 ? 'right' : 'left'}`,
        'info',
      )
    }
  }
}

const lastStep = new WeakMap<object, Promise<void>>()

/**
 * Center the view on the nearest feature this display draws off the side of
 * the screen `direction` names. A step waits for the one before it, so quick
 * clicks each count.
 */
export function stepToFeature(
  self: IStateTreeNode,
  direction: StepDirection,
  settings: () => StepSettings,
) {
  const view = getContainingView(self) as LinearGenomeViewModel
  const next = (lastStep.get(view) ?? Promise.resolve()).then(async () => {
    if (isAlive(self)) {
      try {
        await step(self, view, direction, settings())
      } catch (e) {
        console.error(e)
        getSession(view).notifyError(`${e}`, e)
      }
    }
  })
  lastStep.set(view, next)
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
