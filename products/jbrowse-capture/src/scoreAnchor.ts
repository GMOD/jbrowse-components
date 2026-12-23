import { withViewHandle } from './annotationOverlay.ts'
import { rowRect } from './rowAnchor.ts'

import type {
  AnchorTrack,
  AnnotationRect,
  AnnotationRegion,
  LocatedView,
  ResolvedAnnotationAnchor,
} from './annotationOverlay.ts'
import type { Page } from 'puppeteer'

interface ScoreMark {
  start: number
  end: number
  score: number
  y: number
}

interface ScoreTrack extends AnchorTrack {
  displays?: {
    domain?: readonly [number, number]
    scoreMarksAt?: (region: {
      refName: string
      start: number
      end: number
    }) => ScoreMark[]
  }[]
}

interface PlacedScore {
  score: number
  rect: AnnotationRect
}

// Every value a score display drew at the locus and where, in viewport CSS px,
// from its own `scoreMarksAt`, with the span of its axis; undefined on a track
// with no score display. A value's box is a line at its height, over the part
// of the locus its record covers. Serialized into the page, so it closes over
// nothing.
export function scoresInPage(
  { view, track, container }: LocatedView<ScoreTrack>,
  region: AnnotationRegion,
) {
  const display = track?.displays?.find(
    d => typeof d.scoreMarksAt === 'function',
  )
  if (!view || !display?.scoreMarksAt || !container) {
    return undefined
  }
  const { refName, start, end } = region
  const r = container.getBoundingClientRect()
  const [min, max] = display.domain ?? [0, 0]
  const placed: PlacedScore[] = display
    .scoreMarksAt({ refName, start, end })
    .flatMap(mark => {
      const x = view.getHighlightCoords?.({
        refName,
        start: Math.max(start, Math.min(mark.start, end)),
        end: Math.min(end, Math.max(mark.end, start)),
        assemblyName: view.assemblyNames?.[0],
      })
      return x
        ? [
            {
              score: mark.score,
              rect: {
                left: r.left + x.left,
                top: r.top + mark.y,
                width: end === start ? 0 : x.width,
                height: 0,
              },
            },
          ]
        : []
    })
  return { placed, axisSpan: Math.abs(max - min) }
}

// How far from the stated score a drawn value may be, as a part of the axis:
// under what an arrow head covers, and over what rounding a score for the spec
// or a zoomed-out bin's averaging moves it.
const TOLERANCE = 0.05

/**
 * The drawn value nearest `score`. Throws where the nearest is off by more
 * than the tolerance, or nothing is drawn.
 */
export function nearestScore(
  { trackId, loc, row }: ResolvedAnnotationAnchor,
  score: number,
  { placed, axisSpan }: { placed: PlacedScore[]; axisSpan: number },
) {
  const off = (p: PlacedScore) => Math.abs(p.score - score)
  const [nearest] = placed.toSorted((a, b) => off(a) - off(b))
  if (!nearest || off(nearest) > axisSpan * TOLERANCE) {
    throw new Error(
      `the callout on ${row === undefined ? '' : `row "${row}" of `}${trackId} at ${loc} points at a score of ${score}, but ${
        nearest
          ? `the nearest the track draws there is ${+nearest.score.toPrecision(4)}`
          : 'the track draws no score there'
      }`,
    )
  }
  return nearest.rect
}

/** Where the anchor's track drew the value it states, on its row if it names one. */
export async function scoreRect(
  page: Page,
  anchor: ResolvedAnnotationAnchor,
  score: number,
) {
  const { region, row } = anchor
  const scores =
    region &&
    (await withViewHandle(page, anchor, located =>
      located.evaluate(scoresInPage, region),
    ))
  const strip = row === undefined ? undefined : await rowRect(page, anchor, row)
  if (!scores || (row !== undefined && !strip)) {
    return undefined
  }
  const { placed, axisSpan } = scores
  return nearestScore(anchor, score, {
    axisSpan,
    placed: strip
      ? placed.filter(
          ({ rect }) =>
            rect.top >= strip.top && rect.top <= strip.top + strip.height,
        )
      : placed,
  })
}
