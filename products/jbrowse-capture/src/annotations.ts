import {
  ANNOTATION_OVERLAY_ID,
  assertOverlayDrawn,
  drawAnnotationOverlay,
  parseAnnotationLocus,
} from './annotationOverlay.ts'
import { assertValidAnnotations } from './annotationSpec.ts'
import {
  CALLOUT_FONT,
  CALLOUT_FONT_FAMILY,
  loadCalloutFontInPage,
} from './calloutFont.ts'
import { domainRect } from './domainAnchor.ts'
import { dotplotAnchorRect } from './dotplotAnchor.ts'
import { featureRect } from './featureAnchor.ts'
import { graphNodeRect } from './graphAnchor.ts'
import { laneRect } from './laneAnchor.ts'
import { rowRect } from './rowAnchor.ts'
import { scoreRect } from './scoreAnchor.ts'
import { residueRect } from './structureAnchor.ts'

import type {
  AnchorFit,
  Annotation,
  AnnotationAnchor,
  PayloadAnnotation,
} from './annotationOverlay.ts'
import type { Page } from 'puppeteer'

// Attach the parsed region so page context never parses strings, plus the
// viewport rect of the anchor kinds that resolve out here rather than in the
// overlay: a graph node, a dotplot's pair of axes, a structure's residue and
// an alignment's domain. Each draws into a canvas, so there is no element in the
// page for the overlay to measure and the view's own layout is the only thing that knows where they went.
//
// `fit` is the same question for every kind of anchor: does this callout WRAP
// the thing it names, or point at it? A force-directed graph node bends, so the
// centre of its bounding box can sit off the node, and a pointer wants a point
// ON it; a ring centres there and grows to take the node in (a dotplot block's
// cell is a rectangle either way). A one-base locus is the same shape of
// question — the base's own column for a box or a ring, the zero-width position
// between two bases for a pill or an arrow head — which is what
// parseAnnotationLocus's `wrap` decides.
//
// A click asks a third thing: a point ON a bent node or a residue, but the
// base's own column for a locus or a row, since a click cannot land on the edge
// between two bases. So `wrapBase` is split from `fit` for it.
async function withRegion(
  page: Page,
  anchor: AnnotationAnchor,
  fit: AnchorFit,
  wrapBase = fit !== 'point',
) {
  const isDotplot = anchor.hLoc !== undefined || anchor.vLoc !== undefined
  const resolved = {
    ...anchor,
    region: anchor.loc ? parseAnnotationLocus(anchor.loc, wrapBase) : undefined,
  }
  return {
    ...resolved,
    rect: anchor.graphNode
      ? await graphNodeRect(page, anchor, fit)
      : anchor.feature
        ? await featureRect(page, resolved, anchor.feature)
        : anchor.score !== undefined
          ? await scoreRect(page, resolved, anchor.score)
          : anchor.row
            ? await rowRect(page, resolved, anchor.row)
            : anchor.lane
              ? await laneRect(page, resolved, anchor.lane)
              : isDotplot
                ? await dotplotAnchorRect(page, anchor, wrapBase)
                : anchor.residue
                  ? await residueRect(page, anchor, anchor.residue, fit)
                  : anchor.domain
                    ? await domainRect(page, anchor, anchor.domain)
                    : undefined,
  }
}

const optionalRegion = (
  page: Page,
  anchor: AnnotationAnchor | undefined,
  fit: AnchorFit,
) => (anchor ? withRegion(page, anchor, fit) : undefined)

/**
 * Where a click or hover on `anchor` lands, in viewport CSS px, and the rect it
 * resolved to: the same resolution, alignment and nudge a callout on that
 * anchor draws at, so a figure's click and its arrow cannot part. Undefined
 * when the anchor names nothing on the page; throws when it is malformed, as a
 * callout on it would.
 */
export async function resolveAnchor(page: Page, anchor: AnnotationAnchor) {
  assertValidAnnotations([{ type: 'circle', anchor }])
  const probe: PayloadAnnotation = {
    type: 'circle',
    anchor: await withRegion(page, anchor, 'point', true),
  }
  const { unresolved, targets } = await page.evaluate(
    drawAnnotationOverlay,
    [probe],
    ANNOTATION_OVERLAY_ID,
    false,
  )
  return unresolved.length > 0 ? undefined : targets[0]
}

/** Remove the callout overlay a previous `drawAnnotations` left on the page. */
export async function clearAnnotations(page: Page) {
  await page.evaluate(id => {
    document.getElementById(id)?.remove()
  }, ANNOTATION_OVERLAY_ID)
}

/**
 * Draw callouts (arrows, boxes, labels, badges) over the page as one fixed SVG
 * overlay, so the next screenshot includes them. Each anchor resolves against
 * the live session — a locus through the view model, a graph node or dotplot
 * cell through its view's layout, page chrome by selector or text — so nothing
 * is a measured pixel. Throws when an anchor resolves to nothing or a callout
 * lands outside the viewport, rather than writing a figure with a callout
 * parked in the corner or missing.
 */
export async function drawAnnotations(page: Page, annotations: Annotation[]) {
  assertValidAnnotations(annotations)
  await clearAnnotations(page)
  await page.evaluate(loadCalloutFontInPage, CALLOUT_FONT_FAMILY, CALLOUT_FONT)
  const items: PayloadAnnotation[] = await Promise.all(
    annotations.map(async a => {
      // a box or trapezoid wraps what it names, a ring rings it, and a badge,
      // arrow or label points at it
      const fit: AnchorFit =
        a.type === 'box' || a.type === 'trapezoid'
          ? 'bounds'
          : a.type === 'circle' && !a.text
            ? 'ring'
            : 'point'
      return {
        ...a,
        anchor: await optionalRegion(page, a.anchor, fit),
        fromAnchor: await optionalRegion(page, a.fromAnchor, fit),
      }
    }),
  )
  assertOverlayDrawn(
    await page.evaluate(drawAnnotationOverlay, items, ANNOTATION_OVERLAY_ID),
  )
}
