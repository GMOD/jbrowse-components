// A video tour as the route a reader takes in the app themselves: the steps
// that act on something, without the waits and holds that only a camera needs.
// jbrowse-web plays the result from its `tour` URL param
// (products/jbrowse-web/src/tour).
import { PARK_CURSOR } from './screenshot-spec-types.ts'

import type {
  Tour,
  TourAnchor,
  TourStep,
} from '../../products/jbrowse-web/src/tour/tour.ts'
import type { ActionAnchor } from './screenshot-spec-types.ts'
import type { VideoSpec, VideoStep } from './video-spec-types.ts'

// What the app's player resolves. An anchor naming anything else (a feature, a
// row, a chord, a graph node) is one it cannot ring yet.
const ANCHOR_KEYS = new Set([
  'selector',
  'text',
  'trackId',
  'loc',
  'band',
  'view',
  'fracY',
  'dx',
  'dy',
])

function tourAnchor(anchor: ActionAnchor): TourAnchor | undefined {
  const { selector, text, trackId, loc, band, view, fracY, dx, dy } = anchor
  return Object.keys(anchor).every(key => ANCHOR_KEYS.has(key)) &&
    !Array.isArray(view)
    ? { selector, text, trackId, loc, band, view, fracY, dx, dy }
    : undefined
}

type Projected =
  | { kind: 'step'; step: TourStep }
  | { kind: 'camera' }
  | { kind: 'unplayable' }

const played = (step: TourStep): Projected => ({ kind: 'step', step })
const CAMERA: Projected = { kind: 'camera' }
const UNPLAYABLE: Projected = { kind: 'unplayable' }

function project(step: VideoStep): Projected {
  if (step.type === 'press') {
    return played({ type: 'press', key: step.key })
  } else if (step.type === 'drag') {
    const fromAnchor = step.fromAnchor && tourAnchor(step.fromAnchor)
    const toAnchor = step.toAnchor && tourAnchor(step.toAnchor)
    return fromAnchor && toAnchor
      ? played({ type: 'drag', fromAnchor, toAnchor })
      : UNPLAYABLE
  } else if (
    step.type === 'click' ||
    step.type === 'rightclick' ||
    step.type === 'hover' ||
    step.type === 'type'
  ) {
    const { selector, text } = step
    const anchor = step.anchor && tourAnchor(step.anchor)
    const target = { selector, text, anchor }
    const named = selector !== undefined || text !== undefined || !!anchor
    return step.type === 'hover' && selector === PARK_CURSOR.selector
      ? CAMERA
      : !named || (step.anchor && !anchor)
        ? UNPLAYABLE
        : step.type === 'type'
          ? played({ type: 'type', value: step.value, ...target })
          : played({ type: step.type, ...target })
  } else {
    return CAMERA
  }
}

// Undefined for a tour the app cannot play end to end, since a route that
// strands the reader halfway is worse than the plain session.
export function tourOf(spec: VideoSpec): Tour | undefined {
  const projected = spec.steps.map(step => ({
    say: step.say,
    ...project(step),
  }))
  const steps: TourStep[] = []
  let pending: string | undefined
  for (const entry of projected) {
    if (entry.kind === 'step') {
      steps.push({ ...entry.step, say: entry.say ?? pending })
      pending = undefined
    } else {
      pending = entry.say ?? pending
    }
  }
  return projected.some(entry => entry.kind === 'unplayable') ||
    steps.length === 0
    ? undefined
    : { goal: spec.goal, steps, done: pending }
}
