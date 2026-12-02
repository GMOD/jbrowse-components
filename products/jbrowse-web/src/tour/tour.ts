// A guided tour: the steps a reader takes through the app, each naming what to
// act on. The docs site derives one from each video tour spec
// (website/scripts/video-tour.ts) and hands it over in the `tour` URL param.
export interface TourAnchor {
  selector?: string
  text?: string
  trackId?: string
  loc?: string
  // a selector inside the view whose vertical strip the locus lands in
  band?: string
  view?: number
  fracY?: number
  dx?: number
  dy?: number
}

export interface TourTarget {
  selector?: string
  text?: string
  anchor?: TourAnchor
}

interface Said {
  // what this phase of the tour is for, shown until a later step replaces it
  say?: string
}

export type PointStep = Said &
  TourTarget & { type: 'click' | 'rightclick' | 'hover' }
export type TypeStep = Said & TourTarget & { type: 'type'; value: string }
export type PressStep = Said & { type: 'press'; key: string }
export type DragStep = Said & {
  type: 'drag'
  fromAnchor: TourAnchor
  toAnchor: TourAnchor
}

export type TourStep = PointStep | TypeStep | PressStep | DragStep

export interface Tour {
  goal: string
  steps: TourStep[]
  // what the reader is looking at once the last step is taken
  done?: string
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

function str(record: Record<string, unknown>, key: string) {
  const v = record[key]
  return typeof v === 'string' ? v : undefined
}

function num(record: Record<string, unknown>, key: string) {
  const v = record[key]
  return typeof v === 'number' ? v : undefined
}

function anchorOf(v: unknown): TourAnchor | undefined {
  return isRecord(v)
    ? {
        selector: str(v, 'selector'),
        text: str(v, 'text'),
        trackId: str(v, 'trackId'),
        loc: str(v, 'loc'),
        band: str(v, 'band'),
        view: num(v, 'view'),
        fracY: num(v, 'fracY'),
        dx: num(v, 'dx'),
        dy: num(v, 'dy'),
      }
    : undefined
}

function stepOf(v: unknown): TourStep | undefined {
  if (isRecord(v)) {
    const type = str(v, 'type')
    const say = str(v, 'say')
    const target = {
      selector: str(v, 'selector'),
      text: str(v, 'text'),
      anchor: anchorOf(v.anchor),
    }
    const value = str(v, 'value')
    const key = str(v, 'key')
    const fromAnchor = anchorOf(v.fromAnchor)
    const toAnchor = anchorOf(v.toAnchor)
    return type === 'click' || type === 'rightclick' || type === 'hover'
      ? { type, say, ...target }
      : type === 'type' && value !== undefined
        ? { type, say, value, ...target }
        : type === 'press' && key !== undefined
          ? { type, say, key }
          : type === 'drag' && fromAnchor && toAnchor
            ? { type, say, fromAnchor, toAnchor }
            : undefined
  }
  return undefined
}

function tourOf(v: unknown): Tour | undefined {
  const steps =
    isRecord(v) && Array.isArray(v.steps) ? v.steps.map(stepOf) : undefined
  const known = steps?.filter(step => step !== undefined)
  // a step this build cannot read would leave the reader stranded mid-route
  return isRecord(v) && known && steps && known.length === steps.length
    ? { goal: str(v, 'goal') ?? '', steps: known, done: str(v, 'done') }
    : undefined
}

export function parseTour(text: string) {
  try {
    return tourOf(JSON.parse(text))
  } catch {
    return undefined
  }
}

// The line a step shows is the last `say` at or before it.
export function sayAt(tour: Tour, index: number) {
  return tour.steps.slice(0, index + 1).findLast(step => step.say !== undefined)
    ?.say
}
