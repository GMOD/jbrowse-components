import { withViewHandle } from './annotationOverlay.ts'

import type {
  AnchorTrack,
  AnnotationRect,
  AnnotationRegion,
  LocatedView,
  ResolvedAnnotationAnchor,
} from './annotationOverlay.ts'
import type { Page } from 'puppeteer'

interface FeatureTrack extends AnchorTrack {
  displays?: {
    featuresNamed?: (name: string) => { box: AnnotationRect | undefined }[]
  }[]
}

// Where a track's display drew a feature it names, in viewport CSS px, from the
// boxes its `featuresNamed` keeps for every laid-out feature, drawn or not. A
// name is a miss unless it labels one feature and that one drew; `region` picks
// the copy overlapping that locus and narrows the box to the part it covers.
// Serialized into the page, so it closes over nothing.
export function featureRectInPage(
  { view, track, container }: LocatedView<FeatureTrack>,
  name: string,
  region: AnnotationRegion | undefined,
) {
  const display = track?.displays?.find(
    d => typeof d.featuresNamed === 'function',
  )
  const matches = display?.featuresNamed?.(name) ?? []
  const span =
    region &&
    view?.getHighlightCoords?.({
      ...region,
      assemblyName: view.assemblyNames?.[0],
    })
  const candidates = span
    ? matches.filter(
        ({ box: b }) =>
          b && b.left < span.left + span.width && b.left + b.width > span.left,
      )
    : matches
  const box = candidates.length === 1 ? candidates[0]?.box : undefined
  if (!box || !container || (region && !span)) {
    return undefined
  }
  const r = container.getBoundingClientRect()
  const covered = span
    ? {
        left: span.left,
        right: span.left + (region.end > region.start ? span.width : 0),
      }
    : { left: box.left, right: box.left + box.width }
  const clamp = (x: number) =>
    Math.min(Math.max(x, box.left), box.left + box.width)
  const left = clamp(covered.left)
  return {
    left: r.left + left,
    top: r.top + box.top,
    width: clamp(covered.right) - left,
    height: box.height,
  }
}

/** The box the anchor's track drew the feature `name` in. */
export const featureRect = (
  page: Page,
  anchor: ResolvedAnnotationAnchor,
  name: string,
) =>
  withViewHandle(page, anchor, located =>
    located.evaluate(featureRectInPage, name, anchor.region),
  )
