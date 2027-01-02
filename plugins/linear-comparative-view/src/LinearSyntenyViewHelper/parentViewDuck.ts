import type { CigarMode } from '../LinearSyntenyView/cigarModes.ts'
import type { FollowAnchorHost } from '../SyntenyFollow/followHost.ts'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'
import type {
  AttributeRange,
  ComparativeSurface,
  SyntenyColorPaint,
  LodMode,
  RibbonInterpolation,
  SyntenyOpacitySnapshot,
} from '@jbrowse/synteny-core'

// The containing LinearSyntenyView, as seen from a level and from the synteny
// displays inside it. Duck-typed rather than imported: the view model composes
// the level's own state model, so a real import would be circular. One
// declaration for every reader, so the next field lands in one place instead of
// drifting across partial copies.
//
// THIS IS THE NON-INFERRED LINK THAT KEEPS `levels[i]` TYPED, and it is the one
// place the whole cycle is cut. The loop is view -> `levels` -> level ->
// `linearSyntenyDisplays` -> display -> `view`, and the display's `view` getter
// is the last edge. Naming `LinearSyntenyViewModel` there closes it, which is
// what forced the view to declare `levels` an `IAnyModelType` and made every
// read off a level `any` out to the SVG export and to embedding hosts. Erased here instead, the erasure costs only what a display reads off
// its view -- this list -- rather than everything reachable through a level.
//
// ADR-055's interface form does NOT substitute for it on this cycle, which is
// the one place that ADR is amended: see its "Duck-type the view on the display
// side" entry. Measured -- with all four instance types written as
// `interface X extends Instance<…> {}` and the display naming the view, the
// interfaces resolve to nothing rather than to `any`, and typecheck reports 28
// TS2339s for members that plainly exist (`display.featureData`,
// `view.views`, `level.renderParams`). Two mutually referring models terminate,
// which is the case the ADR verified on dotplot; a four-node loop with no
// non-inferred link does not.
//
// So a member belongs HERE rather than in an import.
export interface ParentViewDuck extends FollowAnchorHost {
  width: number
  views: LinearGenomeViewModel[]
  bandGestureRows: LinearGenomeViewModel[]
  panStack: (dx: number) => void
  levels: readonly IStateTreeNode[]
  scrollZoom: boolean
  overdrawPx: number
  initPending: boolean
  pendingAutoDiagonalize: boolean
  // whether the container mounted this view's body, counting any view this one
  // is nested inside; a view below the fold has no canvas, so it will never
  // paint (see ComparativeSurface.hostMounted)
  effectiveBodyMounted: boolean
  offscreenDrawn: boolean
  // the alignments drawn; the color pass paints one the filter rejects at zero
  // alpha, and the off-screen marks drop it, so filtering a hairball down does
  // not leave a fringe of marks for what it hid
  predicates: FieldPredicate[]
  // whether a display also hides the alignments too short to see
  declutter: boolean
  // The view-wide ribbon settings a display renders and fetches by. View-wide
  // rather than per display on purpose: one opacity slider, one CIGAR mode and
  // one LOD tier govern every level, so a display reads them here rather than
  // carrying its own.
  opacityLevel: number
  opacityFade: SyntenyOpacitySnapshot | undefined
  opacityField: string | undefined
  fadeThinAlignments: boolean
  cigarMode: CigarMode
  interpolate: RibbonInterpolation
  axisGrid: boolean
  resolution: LodMode
  // The assembly the chromosome-painting modes key on, so a region keeps its
  // color as it is traced across levels. Undefined until a row knows its own.
  anchorAssemblyName: string | undefined
  // The view's accumulated domain per numeric attribute, which a column's
  // ramp scales to — widened by every fetch that lands, so a
  // pan does not re-scale the colors under the reader.
  attributeRanges: Record<string, AttributeRange>
  observeAttributeRanges: (ranges: Record<string, AttributeRange>) => void
  colorField: string | undefined
  colorValue: string | undefined
  colorPaint: SyntenyColorPaint
  // the chromosomes in color while the rest go grey and draw beneath
  pickedOut: readonly string[]
  // a track's slot in the view's palette, keyed by trackId
  trackColorFor: (trackId: string) => string
  clearClickedFeatures: () => void
}

// The two genome rows a level draws between. `v0` is the upper row, which is
// the alignments' query axis; `v1` the lower, their mate axis.
export interface RowPair {
  v0: LinearGenomeViewModel
  v1: LinearGenomeViewModel
}

// One level of the stack, as seen from a synteny display nested inside it. Same
// circular-import reason as ParentViewDuck.
export interface LevelDuck {
  height: number
  level: number
  rowPair: RowPair | undefined
  connectedRows: RowPair | undefined
  // the shared band, joined for the display: paint from the level, the two
  // not-the-answer-yet flags from the view above it
  surfaceReadiness: ComparativeSurface
}

// Identify a level while walking up from a display, so the display finds it by
// what it is rather than by counting hops (it sat 4 deep:
// display -> displays[] -> track -> tracks[] -> level). A hop count silently
// returns the wrong node if anything is ever inserted between the two, and the
// symptom is an undefined `height`/`level` projecting as NaN somewhere far away;
// findParentThatIs throws instead. Matched on the `type` literal, which is also
// what saved sessions persist — hence the stale 'ViewHelper' name for something
// that is not, and no longer pretends to be, a view.
export function isSyntenyLevel(thing: unknown): thing is LevelDuck {
  return (
    typeof thing === 'object' &&
    thing !== null &&
    'type' in thing &&
    thing.type === 'LinearSyntenyViewHelper'
  )
}
