import { fitAnchor, viewPathOf } from './annotationOverlay.ts'

import type {
  AnchorFit,
  AnchorGeometry,
  AnnotationAnchor,
} from './annotationOverlay.ts'
import type { JSHandle, Page } from 'puppeteer'

export interface GraphPane {
  // The two axis scales, which are NOT always the same number: a
  // reference-anchored layout states y as a row pitch in screen px and pins
  // scaleY at 1, while scaleX is the zoom. `scale` is the x one.
  scale?: number
  scaleX?: number
  scaleY?: number
  translateX?: number
  translateY?: number
  nodePositions?: Record<string, { x: number; y: number }[]>
  graph?: {
    nodes: {
      id: string
      length?: number
      stable?: {
        rank?: number
        refName?: string
        start?: number
        end?: number
      }
    }[]
  }
}

// The graph pane an anchor addresses, and the canvas it draws on. The graph is
// one canvas with no element per node, so the pane is asked where it put one
// instead, the way a locus anchor asks the LGV. The pane is the addressed view
// itself when that is a GraphGenomeView, and otherwise a LinearGraphDisplay
// among the view's tracks, the one `trackId` names or the first: the display
// itself from plugin 4.0.7, its nested `pane` before that.
//
// Puppeteer serializes this into the page, so it closes over nothing.
export function locateGraphPaneInPage(
  viewPath: number[],
  trackId: string | undefined,
) {
  interface Display extends GraphPane {
    type?: string
    pane?: GraphPane
  }
  interface Track {
    configuration?: { trackId?: string }
    displays?: Display[]
  }
  interface View extends GraphPane {
    id: string
    views?: View[]
    tracks?: Track[]
  }
  let view = (window as unknown as { JBrowseSession?: View }).JBrowseSession
  for (const i of viewPath) {
    view = view?.views?.[i]
  }
  if (!view) {
    return undefined
  }
  const container = `[data-testid="view-container-${CSS.escape(view.id)}"]`
  let pane: GraphPane | undefined = view
  let scope = container
  if (view.tracks) {
    const paneOf = (d: Display) =>
      d.pane ?? (d.type === 'LinearGraphDisplay' ? d : undefined)
    const track = view.tracks.find(
      t =>
        t.displays?.some(paneOf) &&
        (trackId === undefined || t.configuration?.trackId === trackId),
    )
    const display = track?.displays?.find(paneOf)
    pane = display ? paneOf(display) : undefined
    const id = track?.configuration?.trackId ?? ''
    scope = `[data-testid="trackRenderingContainer-${CSS.escape(view.id)}-${CSS.escape(id)}"] [data-testid="linear-graph-display"]`
  }
  const canvas = document.querySelector(
    `${scope} [data-testid="graph-genome-canvas"]`,
  )
  return pane && canvas ? { pane, canvas } : undefined
}

export type LocatedGraphPane = NonNullable<
  ReturnType<typeof locateGraphPaneInPage>
>

// Where the located pane drew one GFA segment, in viewport CSS px: its
// `nodePositions` in graph world units through the transform the renderer
// draws with, and the point halfway along its drawn line, which a force-directed
// drawing that bends a long node into an arc keeps ON the node where the centre
// of its bounds is not. Undefined when the node isn't there, so the caller can
// fail the spec by name rather than acting on (0,0). Serialized into the page
// too.
export function nodeGeometryInPage(
  located: LocatedGraphPane | undefined,
  nodeId: string,
): AnchorGeometry | undefined {
  if (!located) {
    return undefined
  }
  const { pane, canvas } = located
  // nodePositions is keyed by the node's drawn id, which carries the
  // orientation the cut walked the segment in ('s2037+'), so a spec may name
  // either that or the bare GFA segment id
  const positions = pane.nodePositions
  const pts =
    positions?.[nodeId] ??
    positions?.[`${nodeId}+`] ??
    positions?.[`${nodeId}-`]
  if (!pts?.length) {
    return undefined
  }
  const r = canvas.getBoundingClientRect()
  const scaleX = pane.scaleX ?? pane.scale ?? 1
  const scaleY = pane.scaleY ?? pane.scale ?? 1
  const tx = pane.translateX ?? 0
  const ty = pane.translateY ?? 0
  const screen = pts.map(p => ({ x: p.x * scaleX + tx, y: p.y * scaleY + ty }))
  const xs = screen.map(p => p.x)
  const ys = screen.map(p => p.y)
  const left = Math.min(...xs)
  const top = Math.min(...ys)
  // Halfway along the drawn line rather than its middle vertex: an anchored
  // node is a two-point line, whose "middle" vertex is its left end, where it
  // meets its neighbour, and the app's hit test there answers the neighbour.
  const legs = screen
    .slice(1)
    .map((p, i) => Math.hypot(p.x - screen[i]!.x, p.y - screen[i]!.y))
  let rest = legs.reduce((sum, leg) => sum + leg, 0) / 2
  let mid = screen[0]!
  for (const [i, leg] of legs.entries()) {
    const from = screen[i]!
    const to = screen[i + 1]!
    if (rest <= leg) {
      const t = leg > 0 ? rest / leg : 0
      mid = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }
      break
    }
    rest -= leg
    mid = to
  }
  return {
    left: r.left + left,
    top: r.top + top,
    width: Math.max(...xs) - left,
    height: Math.max(...ys) - top,
    midX: r.left + mid.x,
    midY: r.top + mid.y,
  }
}

export function locateGraphPane(
  page: Page,
  anchor: Pick<AnnotationAnchor, 'view' | 'trackId'>,
): Promise<JSHandle<LocatedGraphPane | undefined>> {
  return page.evaluateHandle(
    locateGraphPaneInPage,
    viewPathOf(anchor),
    anchor.trackId,
  )
}

/** Where the graph pane drew `anchor.graphNode`, read as `fit` asks. */
export async function graphNodeRect(
  page: Page,
  anchor: AnnotationAnchor,
  fit: AnchorFit,
) {
  const located = await locateGraphPane(page, anchor)
  try {
    const geom = await located.evaluate(
      nodeGeometryInPage,
      anchor.graphNode ?? '',
    )
    return geom && fitAnchor(geom, fit)
  } finally {
    await located.dispose()
  }
}

// What a click/hover acts on: a point on the node itself.
export async function graphNodePoint(page: Page, anchor: AnnotationAnchor) {
  const rect = await graphNodeRect(page, anchor, 'point')
  return rect
    ? { x: rect.left + (anchor.dx ?? 0), y: rect.top + (anchor.dy ?? 0) }
    : undefined
}
