// The callout overlay behind `jb2capture --annotations`, the website's figure
// generator and the desktop selenium harness
// (`products/jbrowse-desktop/test/annotations.ts`). Puppeteer injects
// `drawAnnotationOverlay` into page context through `annotations.ts`, selenium
// through `executeScript`, so a callout drawn on a desktop figure, a web figure
// and a reader's own capture is the same shape, color and geometry.
//
// Everything below the types is deliberately import-free: the function is
// serialized to source and evaluated in the page, so anything it closes over
// out here would be undefined in there.

import type { JSHandle, Page } from 'puppeteer'

// What an annotation attaches itself to, resolved at capture time so the
// callout tracks the real thing instead of a hand-measured pixel. In
// decreasing order of preference:
//
// - `trackId` + `loc`: MODEL anchoring. Reads the live LGV model
//   (`window.JBrowseSession`) for the track's rendering container and the
//   locus's pixel position, so a callout lands on a genomic coordinate. Nothing
//   to re-measure when a track height, viewport width, or zoom changes. Use
//   this for anything pointing at data.
// - `graphNode`: MODEL anchoring for a graph pane, a graph track's or a
//   GraphGenomeView's. A graph is one canvas with no element per node, so a
//   callout at a node used to be a raw viewport coordinate that only held while
//   the layout was deterministic — changing `layout.mode` silently moved every
//   one of them. This reads the pane's own `nodePositions` through its
//   `scale`/`translateX`/`translateY`, so a node is named by its GFA segment id
//   and the layout can change underneath it.
// - `hLoc`/`vLoc`: a dotplot's cell, read off the two axes' own layout.
// - `residue`: a protein view's residue, projected through the Mol* camera.
// - `domain`: a protein domain an MSA view drew, read off its own row and column
//   layout.
// - `selector`: the first matching element.
// - `text`: the smallest-area element whose visible text matches — for menu
//   items and buttons with no testid. Scans the whole document, so prefer
//   `selector` where one exists.
//
// A `view` on either DOM anchor scopes the lookup to that view's own
// container, which is what tells the rows of a synteny stack apart: each
// row's scalebar carries the same `refLabel-prefix` chip, and two rows of one
// assembly caption it with the same name.
export interface AnnotationAnchor {
  selector?: string
  text?: string
  // GFA segment id in a graph track of the `view`-th view (`trackId` picks one
  // when it holds several), or in that view when it is a GraphGenomeView. The
  // resolved rect is the node's drawn polyline bounds in viewport px.
  graphNode?: string
  // a feature or record the `trackId` track drew, by either line its label
  // shows, name or description (`rs334`, `CYP1A2`, a MANE transcript's `CDH1`
  // under its `NM_004360.5`). The resolved rect is the box the display drew it in,
  // so it holds when a band is added above it, where a `fracY` would land on
  // another row. A name labelling more than one laid-out feature, drawn or
  // not, is a miss unless a `loc` picks one drawn copy; so is one drawn
  // nowhere. A common label (`C -> T <1%`) wants its `loc`. A `loc` also
  // narrows the box to the part of the feature it covers, so a codon is
  // `{ trackId, feature: 'TP53', loc: <codon> }`. Resolved by the caller
  // (`featureAnchor.ts`) through the display's own `featuresNamed`.
  feature?: string
  // a row the `trackId` row display drew, by its name or the label its
  // sidebar shows (`Gaur`, `Child hap1`), a band of rows by its label
  // (`In(2L)t`), or a LinearMarkDisplay's facet panel by its chip's label or
  // its value. The resolved rect is the strip the row or band takes, across
  // the `loc` where one is given, so it holds when a band is added above the
  // rows. A name matching more than one row or band is a miss, as is a row
  // not drawn: narrowed away, hidden or scrolled out of sight. With `fracY`
  // the strip collapses to a line at that fraction of its height. On a display
  // drawing its records as columns (`drawsGenomicCoordinates: false`, a
  // VariantTrack in columns layout) the `loc` names the column of the record
  // there: a point locus that column's centre, a span its run of columns.
  // Resolved by the caller (`rowAnchor.ts`) through the display's own row
  // geometry.
  row?: string
  // the genotype the callout says its `row` has at its `loc`, as `0/1`: allele
  // order and phase are not compared, `./.` is no call, and a row drawn per
  // haplotype has one allele. The capture fails where the variant track
  // `trackId` draws another genotype, on any row of a band. Several, where any
  // of them bears the callout out.
  genotype?: string | string[]
  // a value the `trackId` score display plots at the `loc`, on its axis: the
  // callout lands on the drawn value nearest it, a point's centre or a bar's
  // end, so it holds when the axis rescales, where a `fracY` drifts. A miss
  // where none is within a twentieth of the axis. With a `row`, on that row.
  // Resolved by the caller (`scoreAnchor.ts`).
  score?: number
  // a lane of the `trackId` multi-way synteny track (the LGV synteny lanes
  // track), by its lane name (an assembly name, or a copy or piece lane's
  // `{grape}chr9`), an alias the display resolves to it, or the label its
  // header shows (`Gorilla`). The resolved rect is the strip the lane's genes and baseline
  // take, across the `loc` where one is given: the view's coordinates, as for
  // every anchor, so the anchor column the lane's record sits under. A name
  // matching more than one lane is a miss, as is a lane scrolled out of
  // sight. With `fracY` the strip collapses to a
  // line at that fraction of its height. Resolved by the caller
  // (`laneAnchor.ts`) through the display's own lane stack.
  lane?: string
  // the two axes of a DotplotView, as `4A` (the whole chromosome) or
  // `4A:1-5,000,000`. The resolved rect is the grid cell the pair makes, which
  // for two bare refNames is the box an off-diagonal block sits in. Naming one
  // axis spans the plot on the other. Resolved by the caller
  // (`dotplotAnchor.ts`) — the plot is one canvas, so there is
  // nothing here to measure.
  hLoc?: string
  vLoc?: string
  // a residue of a protein view's structure, as `<auth_asym_id>:<auth_seq_id>`
  // (`B:6`). The resolved rect is where the camera drew its atoms. Resolved by
  // the caller (`structureAnchor.ts`): the structure is one WebGL canvas.
  residue?: string
  // a domain an MSA view drew over its rows, by the feature's name (`NACHT`).
  // The resolved rect is the domain's columns in the topmost row on screen that
  // has one, the row's full height whatever the mark fills of it. Resolved by the caller (`domainAnchor.ts`): the
  // alignment is canvases with no element per domain.
  domain?: string
  // which view to resolve against: an index into `session.views` (default 0
  // for a model anchor; a `selector`/`text` anchor without one searches the
  // whole document). An array descends through nested `.views` — `[0, 1]` is
  // the second LGV of a comparative/breakpoint-split view.
  view?: number | number[]
  // config `trackId` of the track supplying the y band and the x origin. Its
  // rendering container is the same element the blocks draw into, so a locus
  // resolved against it lands exactly where the feature is painted. On its own
  // (no `loc`) it anchors to the whole track. With `graphNode` it names the
  // graph track the node is in.
  trackId?: string
  // '8:127,735,434' or '8:127,700,000-127,800,000' — 1-based, commas optional,
  // aliases resolved through the assembly (so 'chr8' works on a bare-named
  // assembly). Without `trackId` the view's whole tracks area is used, or its
  // ruler on a synteny row collapsed to one.
  loc?: string
  // collapses the resolved rect to a line at this fraction of its height: 0 =
  // top, 1 = bottom. Omit to anchor to the whole rect (what a `box` wants).
  //
  // A fraction only means something when the track FITS the capture. A display
  // taller than the viewport runs off the bottom edge, and a fraction of its
  // height then lands outside the frame — there, use `fracY: 0` with a `dy`, so
  // the offset is measured down from the track's top edge (see
  // `tcga/cohort_cnv_genome`, ~1105px of stack in a 1120px viewport).
  fracY?: number
  // which point of the resolved rect the callout attaches to, before `dx`/`dy`.
  // Both default to 'center'. A badge or a label that has to sit BESIDE a
  // control rather than on top of it needs this: the element's own width is
  // what separates them, and that width is only known at capture time, so a
  // hand-written `dx` off the center would have to encode it (and would move
  // the moment the label inside the control changed). `box` ignores these — it
  // always wraps the whole rect.
  //
  // Read on `fromAnchor` too, so an arrow's two ends align the same way: both
  // ends of a vertical arrow down a track say `alignX: 'left'` and mean it.
  alignX?: 'left' | 'center' | 'right'
  alignY?: 'top' | 'center' | 'bottom'
  // px nudge off the resolved position, for readability only — separating two
  // labels whose loci are a few px apart, or lifting an arrow tail clear of the
  // pill it leaves from. On the annotation's primary `anchor` this is equivalent
  // to the annotation's own `dx`/`dy`; on `fromAnchor` it is the only `dx`/`dy`
  // there is, the annotation's own applying to the head.
  dx?: number
  dy?: number
  // a HORIZONTAL SUB-SPAN of the resolved rect, as two fractions of its width.
  // Only 'trapezoid' reads it, and it exists for the one case that rect has no
  // finer handle in: a compose part, which is a flat image with no elements
  // inside it, where the thing a lineage indicator has to point at is a
  // FRACTION of a wider figure (one chromosome of six, one window of a genome).
  //
  // A fraction, not a pixel, so it is derived rather than measured — the caller
  // computes it from the same region lengths the part's own spec lays out, and
  // the ~0.5% the app frame's own margin costs is under a pixel of slant at any
  // real figure width.
  fracX?: [number, number]
}

// A callout drawn over the captured page (SVG overlay) before the screenshot,
// to reproduce the red arrows / boxes / text labels that hand-made teaching
// figures use. Coordinates are viewport CSS px.
//
// Prefer `anchor` over raw x/y in every case: an anchored callout resolves its
// geometry at capture time, a hand-tuned coordinate goes stale silently.
// `dx`/`dy` nudge the anchored position.
export const ANNOTATION_TYPES = [
  'arrow',
  'box',
  'text',
  'circle',
  'legend',
  'trapezoid',
] as const

export interface Annotation {
  // arrow: tail -> head; box: x/y/width/height (ring around a region);
  // text: x/y baseline; circle: filled numbered badge (with text) or an outline
  // ring around the anchored element (without text); legend: a color key pill,
  // one swatch-and-label row per `entries` item; trapezoid: a lineage wedge
  // joining `fromAnchor`'s facing edge to `anchor`'s, which is how a zoomed
  // panel is shown to come FROM a span of a wider one
  type: (typeof ANNOTATION_TYPES)[number]
  // for 'legend': the color key itself. A display that identifies its rows by a
  // color the figure never names (thousands of sub-pixel rows, an overlay whose
  // in-app legend is off screen) needs the mapping in the frame; authoring it
  // from the track's own subadapter colors keeps it from drifting off the data.
  entries?: { label: string; color: string }[]
  from?: { x: number; y: number }
  to?: { x: number; y: number }
  x?: number
  y?: number
  width?: number
  height?: number
  radius?: number // circle radius (default 16, or derived from anchored element)
  // gap in CSS px between the anchored element's box and the drawn 'box' or
  // ring (default 6). Raise it when the element carries its own label outside
  // its bounding box, which a graph node does: the box is drawn to the node's
  // stroke and the renderer writes "43 bp" across it, so at the default the
  // border lands over the first character. This is a padding, not a position —
  // it stays anchored and does not have to be re-measured when a layout moves.
  // On an 'arrow', the head stops this far short of its target along its own
  // line, so an arrow into a ring aims at the ring's centre and ends at its rim
  // from whichever side the tail lies.
  pad?: number
  text?: string
  color?: string // default red (#e3242b); also the 'text' pill border color
  textColor?: string // circle badge label color (circle default white); for
  // 'text', the label color (default black)
  // for 'text': a rounded pill is always drawn behind the label so callouts read
  // over busy page content. It defaults to white with a red border and black
  // text, and every callout should keep that unless a figure has a reason to
  // depart from it — one worth having is PAIRING, where the same fact is called
  // out in two figures and a shared pill color is what says they are the same
  // fact. Tint the fill lightly: the label is black by default and the leader
  // takes `color`, so a saturated fill costs the contrast both rely on.
  background?: string
  // for 'text': wrap the label onto multiple lines once it exceeds this width in
  // CSS px (default 420). A newline in `text` is a hard break — so a callout can
  // author a list — and each line still wraps to maxWidth on its own; a blank
  // line becomes a paragraph gap.
  maxWidth?: number
  // for 'text': which end of the pill sits at x. 'end' right-aligns it, which
  // is what a label placed to the LEFT of what it names needs — the pill has to
  // end at the control's edge, and its own width is only known once the text is
  // measured in the page.
  //
  // A `leader` pill ignores this for placement — `dx`'s sign already says which
  // side the label hangs on — and reads it only as the justification of a
  // multi-line label.
  textAlign?: 'start' | 'end'
  // for 'text': draw the pill's own arrow back to what it names, and make ONE
  // annotation of the label and the arrow.
  //
  // A label and a separate arrow cannot be kept together by hand. The tail has
  // to sit at the pill's edge, the pill's width is only known once its text is
  // measured in the page, and a spec can only guess it: the same pair of
  // hand-written offsets left "IGF1" floating 50px clear of its arrow and
  // swallowed "IGF2BP2"'s tail inside the pill, because the two labels are
  // different lengths. With `leader` the tail is the measured pill's own
  // boundary in the target's direction, so neither can happen at any label
  // length, font size or placement.
  //
  // The anchor is then what the callout NAMES, and `dx`/`dy` place the label off
  // it: `dx`'s sign picks the side, its magnitude is the gap between the target
  // and the pill's facing edge (so a column of callouts lines up whatever each
  // one says), and `dy` centres the pill on that line. A `dx` of 0 stacks the
  // label above or below instead: the pill centres on the target's x and `dy`
  // is the gap to its facing edge. A gap under ~54px (at the default stroke)
  // draws a shorter head; under 34px there is no room for one and it is a miss.
  leader?: boolean
  fontSize?: number // label size: text default 22, legend 20, circle 18; text and legend floor at 13
  strokeWidth?: number // box/circle stroke width (default 5); arrow line+head (default 4)
  fillOpacity?: number // box: tint the interior with a translucent wash of color
  anchor?: AnnotationAnchor
  // for 'arrow' with an anchored head: the tail can be anchored too, so a
  // callout's whole geometry is model-derived. Same shape as `anchor`, read the
  // same way (`alignX`/`alignY` included); `from` is the raw-pixel fallback.
  // A 'box' with both wraps the two rects together, e.g. a run of tracks.
  fromAnchor?: AnnotationAnchor
  dx?: number
  dy?: number
}

export interface AnnotationRegion {
  refName: string
  start: number
  end: number
}

export type AnchorLocus = Partial<AnnotationRegion> & { refName: string }

/** The view an anchor addresses, as a path down nested `.views`. */
export const viewPathOf = (anchor: Pick<AnnotationAnchor, 'view'>) =>
  Array.isArray(anchor.view) ? anchor.view : [anchor.view ?? 0]

export interface AnchorTrack {
  configuration?: { trackId?: string }
}

// The structural slice of a live view the anchors read: `window.JBrowseSession`
// is untyped from a harness script.
export interface AnchorView {
  id: string
  views?: AnchorView[]
  tracks?: AnchorTrack[]
  assemblyNames?: string[]
  getHighlightCoords?: (region: {
    assemblyName?: string
    refName: string
    start: number
    end: number
  }) => { left: number; width: number } | undefined
}

export interface LocatedView<T = AnchorTrack, V = AnchorView> {
  view: V | undefined
  track: T | undefined
  container: Element | null
}

/**
 * The view at `viewPath`, the track `trackId` names in it and that track's
 * rendering container. Runs in page context, so it closes over nothing.
 */
export function locateViewInPage(viewPath: number[], trackId?: string) {
  let view = (window as unknown as { JBrowseSession?: AnchorView })
    .JBrowseSession
  for (const i of viewPath) {
    view = view?.views?.[i]
  }
  return view && trackId
    ? {
        view,
        track: view.tracks?.find(t => t.configuration?.trackId === trackId),
        container: document.querySelector(
          `[data-testid="trackRenderingContainer-${CSS.escape(view.id)}-${CSS.escape(trackId)}"]`,
        ),
      }
    : { view, track: undefined, container: null }
}

/** Locate the anchor's view in the page once, and hand `act` a handle on it. */
export async function withViewHandle<R>(
  page: Page,
  anchor: Pick<AnnotationAnchor, 'view' | 'trackId'>,
  act: (located: JSHandle<ReturnType<typeof locateViewInPage>>) => Promise<R>,
) {
  const located = await page.evaluateHandle(
    locateViewInPage,
    viewPathOf(anchor),
    anchor.trackId,
  )
  try {
    return await act(located)
  } finally {
    await located.dispose()
  }
}

// An anchor as it crosses into page context: a locus already parsed out here
// (page context stays a pure lookup), plus the viewport rect of the anchor
// kinds that resolve outside the page because they draw to one canvas.
export type ResolvedAnnotationAnchor = AnnotationAnchor & {
  region?: AnnotationRegion
  rect?: AnnotationRect
}

export type PayloadAnnotation = Omit<Annotation, 'anchor' | 'fromAnchor'> & {
  anchor?: ResolvedAnnotationAnchor
  fromAnchor?: ResolvedAnnotationAnchor
}

export const ANNOTATION_OVERLAY_ID = '__screenshot_annotation_overlay'

// A locus authored on an anchor, pre-parsed out here in node so the
// page-context code stays a pure lookup. 1-based inclusive in, interbase out,
// matching core's parseLocString (which needs an assembly-aware isValidRefName
// callback we don't have out here — the refName is instead resolved through the
// assembly's aliases inside the view's own getHighlightCoords).
//
// Splits on the LAST colon, so a refName may contain colons as long as
// coordinates follow it.
export function parseAnnotationLocus(
  locus: string,
  // What a SINGLE coordinate means, which depends on the callout drawn from it.
  // An arrow head or a text pill points AT the position, and the zero-width
  // interval between two bases is the honest answer for that — it is what the
  // callout centres on. A box has to wrap it, and a box built on that same
  // zero-width region is centred on the boundary rather than around the base:
  // the column ends up in one half of the frame with the stroke drawn over it,
  // which is what "the boxes cover up the variant they are trying to show"
  // looked like at one base per ~6 css px. `wrap` asks for the base's own
  // column instead, which a click always wants: it cannot land on an edge.
  wrap = false,
): AnnotationRegion {
  const { refName, start, end } = parseAnchorLocus(locus, wrap)
  if (start === undefined || end === undefined || start < 0 || end < start) {
    throw new Error(
      `annotation anchor loc "${locus}" is not <refName>:<start>[-<end>], 1-based with start before end`,
    )
  }
  return { refName, start, end }
}

/**
 * `refName`, `refName:start` or `refName:start-end`, the coordinates optional:
 * a dotplot axis takes a bare refName as the whole chromosome.
 */
export function parseAnchorLocus(locus: string, wrap = false): AnchorLocus {
  const cleaned = locus.replaceAll(/[\s,]/g, '')
  const match = /^(.+):(\d+)(?:(?:\.\.|-)(\d+))?$/.exec(cleaned)
  const span = (start: number, end: string | undefined) => ({
    start,
    end: end ? Number(end) : wrap ? start + 1 : start,
  })
  return match
    ? { refName: match[1]!, ...span(Number(match[2]) - 1, match[3]) }
    : { refName: cleaned }
}

// The two ways a callout fails to say what its spec asked it to, each entry a
// JSON blob naming the item. Both are empty on a good run, and either one is an
// error at the caller — kept apart because they need different fixes: an
// unresolved anchor is a stale selector or a renamed label, while an off-frame
// draw is a correct anchor the capture cannot see.
export interface AnnotationOverlayProblems {
  unresolved: string[]
  offFrame: string[]
  collisions: string[]
  // per item, the point its anchor names (aligned, nudged by the anchor's own
  // dx/dy) and the rect it resolved to: what a click on the same anchor acts on
  targets: ({ x: number; y: number; rect: AnnotationRect } | undefined)[]
}

export interface AnnotationRect {
  left: number
  top: number
  width: number
  height: number
}

// What a canvas anchor resolves to: the bounds of what it names, and a point
// guaranteed to be ON it, which the centre of the bounds is not for a node bent
// into an arc.
export interface AnchorGeometry extends AnnotationRect {
  midX: number
  midY: number
}

// How a callout reads an anchor: a box wraps its bounds, a pointer names its
// point, and a ring centres on the point and grows to take in the bounds.
export type AnchorFit = 'bounds' | 'point' | 'ring'

export function fitAnchor(
  { midX, midY, ...bounds }: AnchorGeometry,
  fit: AnchorFit,
) {
  const reachX = Math.max(midX - bounds.left, bounds.left + bounds.width - midX)
  const reachY = Math.max(midY - bounds.top, bounds.top + bounds.height - midY)
  return fit === 'bounds'
    ? bounds
    : fit === 'point'
      ? { left: midX, top: midY, width: 0, height: 0 }
      : {
          left: midX - reachX,
          top: midY - reachY,
          width: reachX * 2,
          height: reachY * 2,
        }
}

/** Throw for what `drawAnnotationOverlay` reports it could not draw. */
export function assertOverlayDrawn({
  unresolved,
  offFrame,
  collisions,
}: Pick<AnnotationOverlayProblems, 'unresolved' | 'offFrame' | 'collisions'>) {
  if (unresolved.length > 0) {
    throw new Error(
      `annotation anchors resolved to nothing: ${unresolved.join(', ')}`,
    )
  }
  if (offFrame.length > 0) {
    throw new Error(
      `annotations drew outside the capture: ${offFrame.join(', ')}`,
    )
  }
  if (collisions.length > 0) {
    throw new Error(`callouts cover each other: ${collisions.join(', ')}`)
  }
}

// Draw the annotations as a fixed SVG overlay covering the viewport so the
// callouts composite into the screenshot, reproducing the red arrows / boxes /
// text labels of hand-made teaching figures without an external image editor.
//
// Runs in PAGE CONTEXT (serialized to source by both harnesses), so it takes no
// imports and returns plain data: the anchors that resolved to nothing, and the
// items that resolved but drew outside the capture. The caller turns either into
// a thrown error rather than leaving a callout parked at the origin or shipping
// a figure the callout is missing from.
export function drawAnnotationOverlay(
  items: PayloadAnnotation[],
  overlayId: string,
  draw = true,
): AnnotationOverlayProblems {
  function svgEl<K extends keyof SVGElementTagNameMap>(
    tag: K,
    attrs: Record<string, string | number> = {},
  ) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
    for (const [name, value] of Object.entries(attrs)) {
      el.setAttribute(name, String(value))
    }
    return el
  }
  // CALLOUT_FONT_FAMILY, spelled out since page context takes no imports
  const FONT_FAMILY = "'JBrowse Callout', system-ui, sans-serif"
  const svg = svgEl('svg', {
    id: overlayId,
    style:
      'position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483647;pointer-events:none',
  })

  type Anchor = ResolvedAnnotationAnchor | undefined

  // Model anchoring. The app already knows where a locus is painted, so ask
  // it rather than re-deriving the layout from measured pixels: the track's
  // rendering container is the element the blocks draw into, and
  // getHighlightCoords maps a region into that same space (aliases
  // resolved, scroll subtracted).
  function viewAt(path: number | number[] | undefined) {
    let view = (window as unknown as { JBrowseSession?: AnchorView })
      .JBrowseSession
    for (const i of Array.isArray(path) ? path : [path ?? 0]) {
      view = view?.views?.[i]
    }
    return view
  }

  // The element a view's own DOM sits in: app-core's ViewContainer around a
  // session view, or the LinearGenomeView's own box, which is all a row of a
  // synteny stack has.
  const viewContainerSelector = (view: AnchorView) =>
    ['view-container', 'linear-genome-view']
      .map(t => `[data-testid="${t}-${CSS.escape(view.id)}"]`)
      .join(', ')

  // A view's own area without a `trackId`: its tracks, or the ruler alone on a
  // synteny row collapsed to it (`scalebarOnly`), which draws no tracks area.
  // Both start at the view's left edge, so getHighlightCoords lands on either.
  function viewArea(view: AnchorView) {
    const container = document.querySelector(viewContainerSelector(view))
    return (
      container?.querySelector('[data-testid="tracksContainer"]') ??
      container?.querySelector('[data-testid="rubberband_controls"]')
    )
  }

  function modelRect(anchor: NonNullable<Anchor>): AnnotationRect | undefined {
    const view = viewAt(anchor.view)
    const el = !view
      ? null
      : anchor.trackId
        ? document.querySelector(
            `[data-testid="trackRenderingContainer-${CSS.escape(view.id)}-${CSS.escape(anchor.trackId)}"]`,
          )
        : viewArea(view)
    const r = el?.getBoundingClientRect()
    const { region } = anchor
    // the view's own assembly, so getHighlightCoords resolves the locus's
    // refName through it: without a name it cannot, and a 'chr1' authored
    // against an assembly whose canonical refName is '1' resolves to nothing
    const coords =
      region &&
      view?.getHighlightCoords?.({
        ...region,
        assemblyName: view.assemblyNames?.[0],
      })
    return !r
      ? undefined
      : !region
        ? r
        : coords
          ? {
              left: r.left + coords.left,
              top: r.top,
              // getHighlightCoords floors width at 3px so a zoomed-out band
              // stays visible; a point locus wants a true zero
              width: region.end > region.start ? coords.width : 0,
              height: r.height,
            }
          : undefined
  }

  // Resolve an anchor to a live element: a CSS selector, or the
  // smallest-area element whose visible text matches (so a callout can point
  // at a menu item / button without a testid).
  function domRect(anchor: NonNullable<Anchor>): AnnotationRect | undefined {
    let scope: ParentNode | null = document.body
    if (anchor.view !== undefined) {
      const view = viewAt(anchor.view)
      scope = view ? document.querySelector(viewContainerSelector(view)) : null
    }
    if (!scope) {
      return undefined
    }
    // an earlier overlay's pills carry callout text, never what a spec names
    const overlay = document.getElementById(overlayId)
    const outsideOverlay = (el: Element) => !overlay?.contains(el)
    if (anchor.selector) {
      return [...scope.querySelectorAll(anchor.selector)]
        .find(outsideOverlay)
        ?.getBoundingClientRect()
    }
    if (anchor.text) {
      const want = anchor.text.trim().toLowerCase()
      let best: AnnotationRect | undefined
      let bestArea = Number.POSITIVE_INFINITY
      for (const el of scope.querySelectorAll('*')) {
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
        const txt = (el.textContent !== null ? el.textContent : '')
          .trim()
          .toLowerCase()
        const matches =
          txt === want || (el.childElementCount === 0 && txt.includes(want))
        // getBoundingClientRect forces layout, so only measure the elements
        // that actually matched — this scan walks the whole document, and on
        // a page like the 1104-row TCGA stack measuring every node instead
        // costs thousands of synchronous layouts
        if (matches && outsideOverlay(el)) {
          const rect = el.getBoundingClientRect()
          const area = rect.width * rect.height
          if (rect.width > 0 && rect.height > 0 && area < bestArea) {
            best = rect
            bestArea = area
          }
        }
      }
      return best
    }
    return undefined
  }

  // a selector/text anchor is always a DOM lookup, so the two kinds can't
  // be silently mixed into an anchor that resolves through neither
  const isModel = (anchor: NonNullable<Anchor>) =>
    anchor.selector === undefined &&
    anchor.text === undefined &&
    (anchor.trackId !== undefined ||
      anchor.loc !== undefined ||
      anchor.view !== undefined)

  const misses: string[] = []
  function anchorRect(anchor: Anchor) {
    if (!anchor) {
      return undefined
    }
    // a graph-node, dotplot, residue or domain anchor arrives already resolved by the
    // caller — each is one canvas with nothing per feature to measure in here
    // — and an unresolved one carries no rect, so it falls through to the
    // miss below. Named by key rather than by a flag the resolver sets: the
    // desktop harness resolves none, and its feature or row anchor would then
    // read as a model anchor and box the whole track.
    const preResolved =
      anchor.graphNode !== undefined ||
      anchor.feature !== undefined ||
      anchor.score !== undefined ||
      anchor.row !== undefined ||
      anchor.lane !== undefined ||
      anchor.hLoc !== undefined ||
      anchor.vLoc !== undefined ||
      anchor.residue !== undefined ||
      anchor.domain !== undefined
    const rect = preResolved
      ? anchor.rect
      : isModel(anchor)
        ? modelRect(anchor)
        : domRect(anchor)
    if (!rect) {
      misses.push(JSON.stringify(anchor))
      return undefined
    }
    // built field by field, not spread: domRect hands back a live DOMRect,
    // whose left/top/width/height are prototype getters and so survive
    // neither a spread nor Object.assign
    const { fracY } = anchor
    return {
      left: rect.left + (anchor.dx ?? 0),
      top:
        rect.top +
        (fracY === undefined ? 0 : fracY * rect.height) +
        (anchor.dy ?? 0),
      width: rect.width,
      height: fracY === undefined ? rect.height : 0,
    }
  }

  function unionRect(a: AnnotationRect, b: AnnotationRect) {
    const left = Math.min(a.left, b.left)
    const top = Math.min(a.top, b.top)
    return {
      left,
      top,
      width: Math.max(a.left + a.width, b.left + b.width) - left,
      height: Math.max(a.top + a.height, b.top + b.height) - top,
    }
  }

  // Which point of a resolved rect an anchor names. Both ends of an arrow read
  // it, so a tail can sit at an element's edge the same way a head can.
  function anchorPoint(rect: AnnotationRect, anchor: Anchor) {
    const alignX = anchor?.alignX ?? 'center'
    const alignY = anchor?.alignY ?? 'center'
    return {
      x:
        alignX === 'left'
          ? rect.left
          : alignX === 'right'
            ? rect.left + rect.width
            : rect.left + rect.width / 2,
      y:
        alignY === 'top'
          ? rect.top
          : alignY === 'bottom'
            ? rect.top + rect.height
            : rect.top + rect.height / 2,
    }
  }

  // Apply anchoring: fill in x/y (the anchor's point on the element) and, for
  // box/ring shapes, width/height (element bounds + padding), then nudge by
  // dx/dy.
  const resolved = items.map(a => {
    const dx = a.dx ?? 0
    const dy = a.dy ?? 0
    const from = a.fromAnchor ? anchorRect(a.fromAnchor) : undefined
    const tail = from ? anchorPoint(from, a.fromAnchor) : a.from
    const anchored = anchorRect(a.anchor)
    const r =
      a.type === 'box' && from && anchored
        ? unionRect(from, anchored)
        : anchored
    if (!r) {
      return {
        ...a,
        from: tail,
        x: (a.x ?? 0) + dx,
        y: (a.y ?? 0) + dy,
        target: undefined as { x: number; y: number } | undefined,
        fromRect: from,
        toRect: undefined as AnnotationRect | undefined,
      }
    }
    const pad = a.pad ?? 6
    // a numbered badge stays a fixed small disc; a hollow ring grows to wrap
    // the anchored element
    const ringRadius = Math.max(r.width, r.height) / 2 + pad
    const { x: px, y: py } = anchorPoint(r, a.anchor)
    // A box's pad goes outward where there is room and inward where there is
    // not. An element flush against the window edge — a docked drawer, a panel
    // pinned to the right — has no outside on that side, so a stroke drawn
    // there is off frame: the track-settings figure kept exactly one of its four
    // edges, a red line hovering in the page margin with nothing to read it
    // against. Clamped to the stroke's own half-width so the whole line lands.
    const inset = (a.strokeWidth ?? 5) / 2
    // A box wholly past an edge keeps its place, so it is reported off frame.
    const clamp = (
      start: number,
      end: number,
      limit: number,
    ): [number, number] =>
      end > inset && start < limit - inset
        ? [Math.max(inset, start), Math.min(limit - inset, end)]
        : [start, end]
    const [boxLeft, boxRight] = clamp(
      r.left - pad + dx,
      r.left + r.width + pad + dx,
      window.innerWidth,
    )
    const [boxTop, boxBottom] = clamp(
      r.top - pad + dy,
      r.top + r.height + pad + dy,
      window.innerHeight,
    )
    return {
      ...a,
      from: tail,
      x: a.type === 'box' ? boxLeft : px + dx,
      y: a.type === 'box' ? boxTop : py + dy,
      // the anchored point BEFORE the annotation's own dx/dy, which for a
      // `leader` pill is the difference between where the label sits and what it
      // names — the arrow needs both
      target: { x: px, y: py },
      width: a.width ?? boxRight - boxLeft,
      height: a.height ?? boxBottom - boxTop,
      radius: a.radius ?? (a.text ? 16 : ringRadius),
      // A trapezoid is the one shape that needs both anchors as RECTS rather
      // than as points: its two horizontal edges are the two elements' facing
      // edges, so the widths are the geometry and not a decoration on it.
      fromRect: from,
      toRect: r,
    }
  })

  const targets = resolved.map(a =>
    a.target && a.toRect ? { ...a.target, rect: a.toRect } : undefined,
  )
  const offFrame: string[] = []
  const collisions: string[] = []
  if (draw) {
    renderOverlay()
  }
  return { unresolved: misses, offFrame, collisions, targets }

  function renderOverlay() {
    // arrowhead length in marker units (path spans x:0..ARROW_LEN); the line
    // is shortened by this much (scaled by strokeWidth, since markerUnits
    // defaults to strokeWidth) so it ends at the arrowhead's base
    const ARROW_LEN = 8
    const defs = svgEl('defs')
    svg.append(defs)

    // A box framing data passes under the app's floating color keys, as the data
    // itself does; otherwise its stroke runs through a key's entries. A box on a
    // selector or text anchor names chrome, maybe the key itself, so it stays on
    // top.
    const keyRects = [
      ...document.querySelectorAll('[data-testid="floating-legend"]'),
    ]
      .map(el => el.getBoundingClientRect())
      .filter(r => r.width > 0 && r.height > 0)
    const keyMaskId = `${overlayId}-under-keys`
    if (keyRects.length > 0) {
      const mask = svgEl('mask', { id: keyMaskId, maskUnits: 'userSpaceOnUse' })
      const hole = (r: AnnotationRect, fill: string) => {
        mask.append(
          svgEl('rect', {
            x: r.left,
            y: r.top,
            width: r.width,
            height: r.height,
            fill,
          }),
        )
      }
      hole(
        {
          left: 0,
          top: 0,
          width: window.innerWidth,
          height: window.innerHeight,
        },
        '#fff',
      )
      for (const r of keyRects) {
        hole(r, '#000')
      }
      defs.append(mask)
    }
    const onChrome = (anchor: Anchor) =>
      anchor?.selector !== undefined || anchor?.text !== undefined
    const passesUnderKeys = (a: (typeof resolved)[number]) =>
      keyRects.length > 0 &&
      a.anchor !== undefined &&
      !onChrome(a.anchor) &&
      !onChrome(a.fromAnchor)
    // One marker per distinct arrow color. A single shared marker recolored
    // per arrow would paint every head in whichever color was drawn last.
    const markerIds = new Map<string, string>()
    // `scale` shrinks the head for a leader too short for a full one
    function arrowMarker(color: string, scale = 1) {
      const markerKey = `${color} ${scale}`
      const existing = markerIds.get(markerKey)
      if (existing) {
        return existing
      }
      const id = `arrowhead-${markerIds.size}`
      // anchored at its BASE (refX=0) so the line stops at the base and the
      // triangle extends forward to the target, covering the line end — this
      // avoids the butt-capped line poking past the sharp tip as a "nub"
      const marker = svgEl('marker', {
        id,
        markerWidth: 10 * scale,
        markerHeight: 10 * scale,
        refX: 0,
        refY: 3 * scale,
        orient: 'auto',
      })
      marker.append(
        svgEl('path', {
          d: `M0,0 L${ARROW_LEN * scale},${3 * scale} L0,${6 * scale} Z`,
          fill: color,
        }),
      )
      defs.append(marker)
      markerIds.set(markerKey, id)
      return id
    }
    // A white outline around a line and its head, so a red arrow still reads
    // over red data, as a box reads by its border. A filter rather than a
    // second, wider line under it, so the arrow stays one element and its
    // head needs no second marker. Sized to the viewport, not the line's
    // bounding box, which a vertical or horizontal line has none of.
    const ARROW_HALO_PX = 1.5
    let arrowHaloId: string | undefined
    function arrowHalo() {
      if (arrowHaloId === undefined) {
        arrowHaloId = `${overlayId}-arrow-halo`
        const filter = svgEl('filter', {
          id: arrowHaloId,
          filterUnits: 'userSpaceOnUse',
          x: 0,
          y: 0,
          width: window.innerWidth,
          height: window.innerHeight,
        })
        const merge = svgEl('feMerge')
        merge.append(
          svgEl('feMergeNode', { in: 'halo' }),
          svgEl('feMergeNode', { in: 'SourceGraphic' }),
        )
        filter.append(
          svgEl('feMorphology', {
            in: 'SourceAlpha',
            operator: 'dilate',
            radius: ARROW_HALO_PX,
            result: 'grown',
          }),
          svgEl('feFlood', { 'flood-color': '#fff' }),
          svgEl('feComposite', {
            in2: 'grown',
            operator: 'in',
            result: 'halo',
          }),
          merge,
        )
        defs.append(filter)
      }
      return arrowHaloId
    }
    // One line with a head on it, shared by the `arrow` annotation and by the
    // arrow a `leader` pill draws for itself, so the two cannot end up different
    // marks in the same figure. Undefined when the two ends are no further apart
    // than the head is long: the line pulled back to the head's base would then
    // run past the tail, and the head would point away from the target.
    function drawArrowLine(
      from: { x: number; y: number },
      to: { x: number; y: number },
      color: string,
      strokeWidth: number,
      headScale = 1,
    ) {
      // pull the line endpoint back to the arrowhead's base so the triangle
      // (placed base-first at the endpoint) extends forward to the true target;
      // the line end is then hidden under the filled head
      const ddx = to.x - from.x
      const ddy = to.y - from.y
      const dist = Math.hypot(ddx, ddy)
      const headLen = ARROW_LEN * strokeWidth * headScale
      // the arrowhead marker uses markerUnits=strokeWidth, so a thinner line
      // also shrinks the head proportionally
      return dist > headLen
        ? svgEl('line', {
            x1: from.x,
            y1: from.y,
            x2: to.x - (ddx / dist) * headLen,
            y2: to.y - (ddy / dist) * headLen,
            stroke: color,
            'stroke-width': strokeWidth,
            'marker-end': `url(#${arrowMarker(color, headScale)})`,
            filter: `url(#${arrowHalo()})`,
          })
        : undefined
    }

    function shortOf(
      from: { x: number; y: number },
      to: { x: number; y: number },
      pad: number,
    ) {
      const dist = Math.hypot(to.x - from.x, to.y - from.y)
      const keep = dist > pad ? (dist - pad) / dist : 0
      return {
        x: from.x + (to.x - from.x) * keep,
        y: from.y + (to.y - from.y) * keep,
      }
    }

    // How much air a leader leaves at each end: clear of the pill's border so the
    // tail and its halo are not drawn on it, and short of the target so the head
    // names a point without covering it.
    const LEADER_TAIL_GAP = 5 + 2 * ARROW_HALO_PX
    const LEADER_HEAD_GAP = 14
    // A leader too short for those gaps and a full head keeps going rather
    // than failing: its head gap closes to this, then its head shrinks to as
    // little as half, over a shaft at least this long. A pill stacked 45px over
    // a row (`dx: 0, dy: -45`) is a reasonable leader and used to be a miss,
    // since the full head and both gaps take 54px at the default stroke.
    const LEADER_MIN_HEAD_GAP = 6
    const LEADER_MIN_HEAD_SCALE = 0.5
    const LEADER_MIN_SHAFT = 4

    // The arrow a `leader` pill draws back to what it names. The tail is the point
    // where the target's direction leaves the MEASURED pill, so it is the pill's
    // own edge at any label length and at any angle; nothing here is a written
    // offset. Undefined when the pill covers the target or leaves too little room
    // for the head, which the caller reports rather than drawing a backwards
    // arrow.
    function leaderArrow(
      pill: AnnotationRect,
      target: { x: number; y: number },
      color: string,
      strokeWidth: number,
    ) {
      const midX = pill.left + pill.width / 2
      const midY = pill.top + pill.height / 2
      const dx = target.x - midX
      const dy = target.y - midY
      const dist = Math.hypot(dx, dy)
      if (dist === 0) {
        return undefined
      }
      // the pill boundary along that direction: whichever of the two half-extents
      // the ray reaches first
      const edge = Math.min(
        Math.abs(dx) > 0 ? pill.width / 2 / Math.abs(dx) : Infinity,
        Math.abs(dy) > 0 ? pill.height / 2 / Math.abs(dy) : Infinity,
      )
      const at = (d: number) => ({
        x: midX + (dx / dist) * d,
        y: midY + (dy / dist) * d,
      })
      const start = edge * dist + LEADER_TAIL_GAP
      const headLen = ARROW_LEN * strokeWidth
      const roomy = dist - LEADER_HEAD_GAP - start > headLen
      const end = dist - (roomy ? LEADER_HEAD_GAP : LEADER_MIN_HEAD_GAP)
      const headScale = roomy
        ? 1
        : Math.min(1, (end - start - LEADER_MIN_SHAFT) / headLen)
      const line =
        headScale >= LEADER_MIN_HEAD_SCALE
          ? drawArrowLine(at(start), at(end), color, strokeWidth, headScale)
          : undefined
      return line && { line, from: at(start), to: at(end) }
    }

    // append the overlay now (before drawing) so text getBBox() resolves for
    // the optional background pill below
    document.body.append(svg)
    // Text pills paint last, over every arrow and box, whatever order the spec
    // listed them in. An arrow that names a pill has to start inside it: the
    // pill's width is only known once the text is measured in the page, so a
    // spec can place the tail near the pill but never exactly at its edge, and
    // the leftover line drawn across the white callout reads as a mistake.
    // Sorting here rather than asking every spec to list its pills last, which
    // is a rule nothing would check.
    const isPill = (t: string) => t === 'text' || t === 'legend'
    // the white rounded pill behind a text callout and a legend, so the two
    // read as one annotation vocabulary
    const pillRect = (r: AnnotationRect, stroke: string, fill: string) =>
      svgEl('rect', {
        x: r.left,
        y: r.top,
        width: r.width,
        height: r.height,
        rx: 6,
        fill,
        stroke,
        'stroke-width': 3,
      })
    const drawOrder = [
      ...resolved.filter(a => !isPill(a.type)),
      ...resolved.filter(a => isPill(a.type)),
    ]

    // What the collision check below reads: every pill as drawn, and every
    // arrow from its tail to the tip of its head, each tagged with the callout
    // it belongs to.
    type Point = { x: number; y: number }
    const drawnPills: { owner: number; rect: AnnotationRect }[] = []
    const drawnArrows: { owner: number; from: Point; to: Point }[] = []

    // An anchor that resolves and THEN draws outside the capture is the other
    // half of the miss above, and the half nothing caught: the callout is correct,
    // the spec is correct, and the figure ships without it. Measured from what was
    // actually drawn rather than from the intended geometry, because a pill's own
    // size is only known once its text is measured in the page.
    //
    // Reported only when the item lands ENTIRELY outside. A partial clip is left
    // alone deliberately — a box already clamps its pad inward at the frame edge,
    // so the shapes that reach the edge do so on purpose, and a threshold on
    // "mostly visible" would fire on those without a measurement to set it from.
    // jsdom, where this file's unit tests run, measures every element as a zero
    // rect; taken at face value that calls every callout off-frame. A zero-sized
    // overlay root is how "no layout here" reads from inside page context.
    const canMeasure = svg.getBoundingClientRect().width > 0
    function reportIfOffFrame(a: (typeof drawOrder)[number], from: number) {
      const drawn = [...svg.children].slice(from)
      if (!canMeasure || drawn.length === 0) {
        return
      }
      let left = Infinity
      let top = Infinity
      let right = -Infinity
      let bottom = -Infinity
      for (const el of drawn) {
        const r = el.getBoundingClientRect()
        left = Math.min(left, r.left)
        top = Math.min(top, r.top)
        right = Math.max(right, r.right)
        bottom = Math.max(bottom, r.bottom)
      }
      // Does the drawn box INTERSECT the viewport — not does the intersection
      // have area. A perfectly vertical arrow (both ends on one x, which two
      // anchors sharing a locus give you) has a zero-width box, and measured as
      // an area it has none wherever it sits: an arrow in the middle of the frame
      // reported as invisible and failed its whole figure.
      //
      // A pill is the exception to leaving partial clips alone: nothing clamps
      // it, so any part past the edge is cut text.
      const inside = isPill(a.type)
        ? left >= -1 &&
          right <= window.innerWidth + 1 &&
          top >= -1 &&
          bottom <= window.innerHeight + 1
        : right >= 0 &&
          left <= window.innerWidth &&
          bottom >= 0 &&
          top <= window.innerHeight
      if (inside) {
        return
      }
      offFrame.push(
        JSON.stringify({
          type: a.type,
          text: a.text,
          anchor: a.anchor,
          drawn: { left, top, right, bottom },
          viewport: { width: window.innerWidth, height: window.innerHeight },
        }),
      )
    }

    for (const [owner, a] of drawOrder.entries()) {
      const drawnFrom = svg.childElementCount
      const color = a.color ?? '#e3242b'
      const cx = a.x
      const cy = a.y
      if (a.type === 'arrow' && a.from) {
        // anchored arrow: head points at the resolved element center
        const target = {
          x: a.anchor ? cx : (a.to?.x ?? 0),
          y: a.anchor ? cy : (a.to?.y ?? 0),
        }
        const to = shortOf(a.from, target, a.pad ?? 0)
        const strokeWidth = a.strokeWidth ?? 4
        const line = drawArrowLine(a.from, to, color, strokeWidth)
        if (line) {
          svg.append(line)
          drawnArrows.push({ owner, from: a.from, to })
        } else {
          misses.push(
            JSON.stringify({
              arrow: `its ends are no more than its ${ARROW_LEN * strokeWidth}px head apart, so the head would point backwards — move the tail further from the head`,
              from: a.from,
              to,
              anchor: a.anchor,
              fromAnchor: a.fromAnchor,
            }),
          )
        }
      } else if (a.type === 'trapezoid' && a.fromRect && a.toRect) {
        // The lineage wedge: `fromAnchor` is the span the zoom came FROM,
        // `anchor` the panel it opened into, and the two horizontal edges are
        // those two elements' own facing edges. Which pair of edges face each
        // other is read off the rects rather than declared, so the same
        // annotation works whichever way round the composition stacks its parts.
        const A = a.fromRect
        const B = a.toRect
        const span = (
          r: AnnotationRect,
          anchor?: { fracX?: [number, number] },
        ): [number, number] => {
          const [f0, f1] = anchor?.fracX ?? [0, 1]
          return [r.left + r.width * f0, r.left + r.width * f1]
        }
        const [aLeft, aRight] = span(A, a.fromAnchor)
        const [bLeft, bRight] = span(B, a.anchor)
        const aAbove = A.top + A.height / 2 < B.top + B.height / 2
        const aY = aAbove ? A.top + A.height : A.top
        const bY = aAbove ? B.top : B.top + B.height
        svg.append(
          svgEl('polygon', {
            points: `${aLeft},${aY} ${aRight},${aY} ${bRight},${bY} ${bLeft},${bY}`,
            fill: color,
            'fill-opacity': a.fillOpacity ?? 0.14,
            stroke: 'none',
          }),
        )
        // Only the SLANTED sides are stroked. The other two are the panels' own
        // edges, and a line drawn along one of them reads as a border the figure
        // grew rather than as part of the wedge.
        const sides: [number, number][] = [
          [aLeft, bLeft],
          [aRight, bRight],
        ]
        for (const [x1, x2] of sides) {
          svg.append(
            svgEl('line', {
              x1,
              y1: aY,
              x2,
              y2: bY,
              stroke: color,
              'stroke-width': a.strokeWidth ?? 3,
            }),
          )
        }
      } else if (a.type === 'trapezoid') {
        // A trapezoid with only one end is not a shape. Reported rather than
        // skipped, because the caller turns misses into a thrown error and a
        // silently-undrawn lineage wedge is exactly the kind of thing that gets
        // committed.
        misses.push(
          JSON.stringify({
            trapezoid: 'needs both anchor and fromAnchor to resolve',
            anchor: a.anchor,
            fromAnchor: a.fromAnchor,
          }),
        )
      } else if (a.type === 'box') {
        // a positive fillOpacity tints the box with a translucent wash of its
        // own color (a "light green/orange" highlight); otherwise hollow
        svg.append(
          svgEl('rect', {
            x: cx,
            y: cy,
            width: a.width ?? 0,
            height: a.height ?? 0,
            rx: 4,
            fill: a.fillOpacity ? color : 'none',
            ...(a.fillOpacity ? { 'fill-opacity': a.fillOpacity } : {}),
            stroke: color,
            'stroke-width': a.strokeWidth ?? 5,
            ...(passesUnderKeys(a) ? { mask: `url(#${keyMaskId})` } : {}),
          }),
        )
      } else if (a.type === 'circle') {
        // filled badge when it carries a label, hollow ring otherwise
        svg.append(
          svgEl('circle', {
            cx,
            cy,
            r: a.radius ?? 16,
            stroke: color,
            'stroke-width': a.strokeWidth ?? 5,
            fill: a.text ? color : 'none',
          }),
        )
        if (a.text) {
          const text = svgEl('text', {
            x: cx,
            y: cy,
            fill: a.textColor ?? '#fff',
            'text-anchor': 'middle',
            'dominant-baseline': 'central',
            'font-family': FONT_FAMILY,
            'font-size': a.fontSize ?? 18,
            'font-weight': 700,
          })
          text.textContent = a.text
          svg.append(text)
        }
      } else if (a.type === 'legend' && a.entries?.length) {
        // A color key: swatch + label per row, in one white pill styled like the
        // text callout so the two read as the same annotation vocabulary. The
        // pill's width comes from the measured labels, so nothing here is a
        // hand-tuned box that goes stale when an entry is renamed.
        const fontSize = Math.max(a.fontSize ?? 20, 13)
        const swatch = fontSize
        const gap = Math.round(fontSize * 0.5)
        const rowHeight = Math.round(fontSize * 1.5)
        const padX = 12
        const padY = 10
        const group = svgEl('g')
        svg.append(group)
        const labels = svgEl('text', {
          fill: '#000',
          'font-family': FONT_FAMILY,
          'font-size': fontSize,
          'font-weight': 600,
          'dominant-baseline': 'central',
        })
        group.append(labels)
        for (const [i, entry] of a.entries.entries()) {
          const tspan = svgEl('tspan', {
            x: 0,
            y: i * rowHeight + rowHeight / 2,
          })
          tspan.textContent = entry.label
          labels.append(tspan)
        }
        const labelWidth = labels.getBBox().width
        // right-align the whole pill on x when asked, which is what a key placed
        // against the frame's right edge needs: its width is only known here
        const width = padX * 2 + swatch + gap + labelWidth
        const height = padY * 2 + a.entries.length * rowHeight
        const left = a.textAlign === 'end' ? cx - width : cx
        const top = cy
        group.prepend(pillRect({ left, top, width, height }, color, '#fff'))
        drawnPills.push({ owner, rect: { left, top, width, height } })
        for (const [i, entry] of a.entries.entries()) {
          group.append(
            svgEl('rect', {
              x: left + padX,
              y: top + padY + i * rowHeight + (rowHeight - swatch) / 2,
              width: swatch,
              height: swatch,
              rx: 3,
              fill: entry.color,
              stroke: '#0006',
              'stroke-width': 1,
            }),
          )
        }
        labels.setAttribute(
          'transform',
          `translate(${left + padX + swatch + gap},${top + padY})`,
        )
        // the labels were appended before the swatches so getBBox measured them
        // in isolation; move them back on top so nothing overlaps a swatch
        group.append(labels)
      } else if (a.type === 'text' && a.text) {
        // Callout style: white pill, red border, black text, larger default
        // font, with word-wrapping once a line exceeds maxWidth. `background`
        // and `textColor` override the first and third; see their doc comments
        // for when that is worth doing.
        const fontSize = Math.max(a.fontSize ?? 22, 13)
        const font = {
          'font-family': FONT_FAMILY,
          'font-size': fontSize,
          'font-weight': 600,
        }
        const maxWidth = a.maxWidth ?? 420
        const measure = (s: string) => {
          const t = svgEl('text', font)
          t.textContent = s
          svg.append(t)
          const w = t.getBBox().width
          t.remove()
          return w
        }
        // A newline in the text is a hard break, so a callout can author a
        // list; each resulting paragraph then word-wraps on its own within
        // maxWidth. (Splitting the whole string on /\s+/ instead silently
        // flattened an authored list into one run-on paragraph.) An empty
        // paragraph — from a blank line — becomes a '' entry, drawn below as
        // a gap rather than a tspan.
        const lines: string[] = []
        for (const paragraph of a.text.split('\n')) {
          const words = paragraph.trim()
          if (words === '') {
            lines.push('')
          } else {
            let cur = ''
            for (const word of words.split(/\s+/)) {
              const test = cur ? `${cur} ${word}` : word
              if (cur && measure(test) > maxWidth) {
                lines.push(cur)
                cur = word
              } else {
                cur = test
              }
            }
            lines.push(cur)
          }
        }
        const lineHeight = fontSize * 1.25
        const text = svgEl('text', {
          x: cx,
          y: cy,
          fill: a.textColor ?? '#000',
          ...font,
          'text-anchor': a.textAlign === 'end' ? 'end' : 'start',
        })
        // An empty tspan gets no layout, so a blank line can't be drawn as
        // one: carry its half-line gap into the next real line's dy instead.
        let gap = 0
        let isFirst = true
        for (const ln of lines) {
          if (ln === '') {
            gap += lineHeight * 0.5
          } else {
            const tspan = svgEl('tspan', {
              x: cx,
              dy: isFirst ? 0 : lineHeight + gap,
            })
            tspan.textContent = ln
            text.append(tspan)
            gap = 0
            isFirst = false
          }
        }
        svg.append(text)
        const bbox = text.getBBox()
        const padX = 10
        const padY = 7
        const width = bbox.width + padX * 2
        const height = bbox.height + padY * 2
        let left = bbox.x - padX
        let top = bbox.y - padY
        // A leader pill is placed by its PILL rather than by its text baseline:
        // the facing edge lands on (cx, cy) and the other side of it follows from
        // whatever the label measured. That is what lets `dx` mean the same gap
        // for every callout in a figure, and it is the same measurement the arrow
        // below leaves from — so the two cannot part company.
        //
        // Moved by a transform rather than by rewriting every tspan's x: getBBox
        // reports the element's own user space, so the numbers above stay the ones
        // that were measured.
        if (a.leader && a.target) {
          const stacked = (a.dx ?? 0) === 0
          const wantLeft = stacked
            ? cx - width / 2
            : a.target.x > cx
              ? cx - width
              : cx
          const wantTop = !stacked
            ? cy - height / 2
            : a.target.y > cy
              ? cy - height
              : cy
          text.setAttribute(
            'transform',
            `translate(${wantLeft - left},${wantTop - top})`,
          )
          left = wantLeft
          top = wantTop
        }
        const rect = pillRect(
          { left, top, width, height },
          color,
          a.background ?? '#fff',
        )
        text.before(rect)
        drawnPills.push({ owner, rect: { left, top, width, height } })
        if (a.leader) {
          // Both failures are silent otherwise — the pill draws, the arrow does
          // not, and only a committed PNG says so.
          const leader = a.target
            ? leaderArrow(
                { left, top, width, height },
                a.target,
                color,
                a.strokeWidth ?? 4,
              )
            : undefined
          if (leader) {
            // under its own pill, so a label that ends up closer than planned
            // reads as a short arrow rather than as a line drawn over white
            rect.before(leader.line)
            drawnArrows.push({ owner, from: leader.from, to: leader.to })
          } else {
            misses.push(
              JSON.stringify({
                leader: a.target
                  ? `the label sits on or too near what it names for an arrow, which needs ${LEADER_TAIL_GAP + LEADER_MIN_HEAD_GAP + LEADER_MIN_SHAFT + ARROW_LEN * (a.strokeWidth ?? 4) * LEADER_MIN_HEAD_SCALE}px from the pill's edge to the point it names — raise dx or dy`
                  : 'a leader needs an anchor to point back at',
                text: a.text,
                anchor: a.anchor,
              }),
            )
          }
        }
      }
      reportIfOffFrame(a, drawnFrom)
    }
    reportCollisions()

    // Two callouts drawn over each other hide text, and nothing but a look at
    // the PNG caught it: a pill laid across another pill, or an arrow run
    // through a pill that is not its own. An arrow whose tail starts inside a
    // pill names that pill, so that pill is its own. A couple of pixels of
    // graze is left alone: a border touching a border hides nothing.
    function reportCollisions() {
      if (!canMeasure) {
        return
      }
      const GRAZE = 2
      const shrunk = (r: AnnotationRect) => ({
        left: r.left + GRAZE,
        top: r.top + GRAZE,
        right: r.left + r.width - GRAZE,
        bottom: r.top + r.height - GRAZE,
      })
      const contains = (r: AnnotationRect, p: Point) =>
        p.x >= r.left &&
        p.x <= r.left + r.width &&
        p.y >= r.top &&
        p.y <= r.top + r.height
      // Liang-Barsky: clip the segment's parameter range to each slab in turn
      function crosses(from: Point, to: Point, rect: AnnotationRect) {
        const r = shrunk(rect)
        const dx = to.x - from.x
        const dy = to.y - from.y
        let t0 = 0
        let t1 = 1
        for (const [p, q] of [
          [-dx, from.x - r.left],
          [dx, r.right - from.x],
          [-dy, from.y - r.top],
          [dy, r.bottom - from.y],
        ] as const) {
          if (p === 0) {
            if (q < 0) {
              return false
            }
          } else {
            const t = q / p
            if (p < 0) {
              t0 = Math.max(t0, t)
            } else {
              t1 = Math.min(t1, t)
            }
          }
        }
        return t0 <= t1
      }
      const name = (owner: number) => {
        const a = drawOrder[owner]!
        return a.text ?? a.entries?.map(e => e.label).join(' / ') ?? a.type
      }
      for (const [i, p] of drawnPills.entries()) {
        for (const q of drawnPills.slice(i + 1)) {
          const a = shrunk(p.rect)
          const b = shrunk(q.rect)
          if (
            a.left < b.right &&
            b.left < a.right &&
            a.top < b.bottom &&
            b.top < a.bottom
          ) {
            collisions.push(
              JSON.stringify({ pill: name(p.owner), overlaps: name(q.owner) }),
            )
          }
        }
      }
      for (const arrow of drawnArrows) {
        for (const p of drawnPills) {
          if (
            p.owner !== arrow.owner &&
            !contains(p.rect, arrow.from) &&
            crosses(arrow.from, arrow.to, p.rect)
          ) {
            collisions.push(
              JSON.stringify({
                arrow: name(arrow.owner),
                crosses: name(p.owner),
              }),
            )
          }
        }
      }
    }
  }
}
