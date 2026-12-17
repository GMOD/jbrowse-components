import { withViewHandle } from './annotationOverlay.ts'

import type {
  AnchorTrack,
  AnchorView,
  AnnotationRegion,
  LocatedView,
  ResolvedAnnotationAnchor,
} from './annotationOverlay.ts'
import type { Page } from 'puppeteer'

interface Lane {
  assemblyName: string
  label: string
  glyphTop: number
}

interface LaneDisplay {
  laneStack: { lanes: Lane[]; glyphHeight: number }
  scrollTop: number
  height: number
  // the lane name the display keys a lane by: an alias resolved to its
  // assembly, a copy lane's (`{grape}chr9`) contig to its canonical refName
  laneKey?: (lane: string) => string
}

interface LaneTrack extends AnchorTrack {
  displays?: Partial<LaneDisplay>[]
}

// Where a multi-way synteny display drew the lane it names, in viewport CSS px:
// the strip its genes and baseline take, across the track, or across `region`
// in the view's coordinates, as every `loc` is: the anchor column the lane's
// record sits under. The stack scrolls up by `scrollTop`. A name matches a
// lane's name, any spelling the display's `laneKey` resolves to it (an
// assembly alias, a copy lane's `{grape}chr9` contig alias) or the label its
// header shows; it is a miss unless exactly one lane matches and some of it is
// in the display's height.
// Serialized into the page, so it closes over nothing.
export function laneRectInPage(
  { view, track, container }: LocatedView<LaneTrack>,
  name: string,
  region: AnnotationRegion | undefined,
) {
  const isLaneDisplay = (d: Partial<LaneDisplay>): d is LaneDisplay =>
    Array.isArray(d.laneStack?.lanes) &&
    typeof d.laneStack.glyphHeight === 'number' &&
    typeof d.scrollTop === 'number' &&
    typeof d.height === 'number'

  function stripIn(display: LaneDisplay, view: AnchorView, container: Element) {
    const { lanes, glyphHeight } = display.laneStack
    const keyOf = display.laneKey ?? ((lane: string) => lane)
    const key = keyOf(name)
    const named = lanes.filter(
      l =>
        l.assemblyName === name ||
        l.label === name ||
        keyOf(l.assemblyName) === key,
    )
    const lane = named.length === 1 ? named[0] : undefined
    if (!lane) {
      return undefined
    }
    const r = container.getBoundingClientRect()
    const top = Math.max(0, lane.glyphTop - display.scrollTop)
    const bottom = Math.min(
      display.height,
      lane.glyphTop + glyphHeight - display.scrollTop,
    )
    const x = region
      ? view.getHighlightCoords?.({
          ...region,
          assemblyName: view.assemblyNames?.[0],
        })
      : { left: 0, width: r.width }
    return x && bottom > top
      ? {
          left: r.left + x.left,
          top: r.top + top,
          // getHighlightCoords floors a point locus at 3px wide
          width: region && region.end === region.start ? 0 : x.width,
          height: bottom - top,
        }
      : undefined
  }

  const display = track?.displays?.find(isLaneDisplay)
  return view && display && container
    ? stripIn(display, view, container)
    : undefined
}

/** The strip the anchor's multi-way synteny display drew lane `name` in. */
export const laneRect = (
  page: Page,
  anchor: ResolvedAnnotationAnchor,
  name: string,
) =>
  withViewHandle(page, anchor, located =>
    located.evaluate(laneRectInPage, name, anchor.region),
  )
