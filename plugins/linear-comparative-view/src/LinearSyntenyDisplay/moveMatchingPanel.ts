import {
  adapterRefNameText,
  assembleLocString,
  assembleLocStringRaw,
  getSession,
} from '@jbrowse/core/util'
import { adapterSpelling, getRpcSessionId } from '@jbrowse/core/util/tracks'
import { isAlive } from '@jbrowse/mobx-state-tree'
import { getCanonicalRefNameFn } from '@jbrowse/synteny-core'

import { alignmentSeed } from '../LinearSyntenyRPC/findAlignmentById.ts'
import { beginStackMove, notifyStackMove } from '../SyntenyFollow/stackMove.ts'

import type { AlignmentLookupArgs } from '../LinearSyntenyRPC/findAlignmentById.ts'
import type {
  ResolvedSpan,
  SpanOfInterest,
} from '../LinearSyntenyRPC/resolveAlignmentSpan.ts'
import type { StackMoveHost } from '../SyntenyFollow/stackMove.ts'
import type { FeatPos, LinearSyntenyDisplayModel } from './model.ts'
import type { RpcHandles } from '@jbrowse/core/rpc/RpcRegistry'
import type { NotificationSink } from '@jbrowse/core/util'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

/**
 * How a `navToResolvedSpan` ended. The callers have to tell the three apart:
 * only `replaced` discarded a region list, which is the one thing here worth an
 * Undo, and only `unmoved` means a follow anchor taken for this navigation was
 * never earned.
 */
export type SpanNavOutcome = 'inPlace' | 'replaced' | 'unmoved'

/**
 * A span with the one-base clamp applied, which is silent when left out: a
 * zero-width span assembles into an inverted locstring.
 *
 * Shared so a navigation and the snackbar reporting it cannot name two
 * different places.
 */
function clampedSpan(span: ResolvedSpan) {
  return {
    refName: span.refName,
    start: span.start,
    end: Math.max(span.start + 1, span.end),
  }
}

/**
 * Send `view` to a resolved span, the way every one-shot path does.
 *
 * A navigation rather than a pan: this changes what the row displays if the
 * span is on another contig, which the per-frame pass must not do — it uses
 * `positionViewOnSpan` instead.
 *
 * `navTo` FIRST, and `navToLocString` only as the fallback. Both send the row
 * to the right place; only `navTo` leaves it able to be sent anywhere else.
 * `navToLocString` resolving to a single location replaces `displayedRegions`
 * with the one contig it landed on, and the synteny fetch keeps a block only
 * when both ends are in view — so a whole-genome row is narrowed to one contig
 * by its own first successful move, and is never again offered an alignment
 * pointing off it. Under the follow that is permanent and self-inflicted: pan
 * the anchor to a locus matching another contig and every row holds while the
 * header reports "nothing aligns here", which is true only of the region set
 * the follow itself threw away.
 *
 * Falling back rather than pre-checking: "is this span inside the displayed
 * regions" is `navTo`'s own containment rule, and restating it here is how the
 * two come to disagree. It resolves both endpoints before it moves anything, so
 * a throw leaves the view untouched. A row genuinely not displaying the contig
 * — one the user navigated to a single region — still gets the replacement,
 * which is the only way to reach the span at all.
 *
 * Shared for the one-base clamp `clampedSpan` applies.
 *
 * IT REPORTS WHICH BRANCH IT TOOK, because they are not equally free. The
 * fallback discards a region list the reader may have built over several
 * navigations, so a caller that offers an Undo has to know it happened. And
 * `navToLocString` resolves WITHOUT navigating when the contig is not a refName
 * here and the text search raises a picker over the hits instead — ordinary for
 * a PAF naming contigs `1`,`2` against an assembly spelling them `chr1`,`chr2`.
 * Reported as a move, that left a follow anchor taken for a navigation that
 * never happened, which pulls every other row to a correspondence nothing
 * established.
 */
export async function navToResolvedSpan(
  view: LinearGenomeViewModel,
  span: ResolvedSpan,
): Promise<SpanNavOutcome> {
  const clamped = clampedSpan(span)
  try {
    view.navTo(clamped)
    return 'inPlace'
  } catch {
    // the span is not inside this row's displayed regions
  }
  const landed = await view.navToLocString(assembleLocStringRaw(clamped))
  return landed ? 'replaced' : 'unmoved'
}

/**
 * Move every panel in `panels` to `span`, taking the follow anchor for the one
 * that stays, and SETTLE UP for it.
 *
 * The two move items each got the rules below wrong on their own, so they
 * share this function.
 *
 * AN EMPTY SPAN IS NOT A PLACE. The staying panel shows only a gap in the
 * alignment, or none of it, and the walk collapses to a point; the follow holds
 * its rows there too. Said before the take, so the anchor stays where it was.
 *
 * NOTHING MOVED, NOTHING KEPT. The anchor is taken before the navigation,
 * because the follow propagates away from the anchor and a panel moved while
 * some other one holds it is a panel the next pass pulls straight back. That
 * makes the take a state change the navigation has not earned yet: a contig the
 * moving panel's assembly does not have — ordinary, since mate names come out
 * of the alignment file — fails both branches, and without the release the item
 * reported an error and re-pointed the follow at a different panel anyway.
 *
 * `allSettled`, so one panel's failure does not decide for the other. A
 * self-alignment moves BOTH neighbours, and the anchor is earned if either of
 * them landed.
 *
 * AN UNDO ONLY WHEN THERE IS SOMETHING TO PUT BACK, so a move shows no snackbar
 * unless it discarded something. `navToResolvedSpan` stays inside a
 * panel's own regions wherever it can, and that leaves nothing discarded — but
 * its fallback replaces `displayedRegions` with the one contig it landed on,
 * a permanent narrowing that the navTo-first order avoids where it can. A taken anchor counts too: the follow
 * re-places every other panel, so the click moved rows it never named.
 */
export async function movePanelsToSpan({
  stack,
  stayingIndex,
  panels,
  span,
  session,
  followNote,
}: {
  stack: StackMoveHost
  // where the panel that stays sits in the stack, which the anchor goes to
  stayingIndex: number
  panels: LinearGenomeViewModel[]
  span: ResolvedSpan
  session: NotificationSink
  // how the snackbar names the panel the anchor went to, which differs by item:
  // the clicked panel for the LGV display, the one that stayed for a band
  followNote: string
}) {
  if (span.end <= span.start) {
    session.notify(
      'Nothing in view aligns, so there is no matching region to show',
      'info',
    )
    return
  }
  const { restore, anchor } = beginStackMove(stack, stayingIndex)
  const settled = await Promise.allSettled(
    panels.map(panel => navToResolvedSpan(panel, span)),
  )
  const outcomes: SpanNavOutcome[] = []
  for (const result of settled) {
    if (result.status === 'fulfilled') {
      outcomes.push(result.value)
    } else {
      session.notifyError(`${result.reason}`, result.reason)
    }
  }
  if (outcomes.some(outcome => outcome !== 'unmoved')) {
    if (anchor.taken || outcomes.includes('replaced')) {
      notifyStackMove({
        session,
        loc: assembleLocString(clampedSpan(span)),
        anchor,
        restore,
        followNote,
      })
    }
  } else {
    anchor.release()
  }
}

/** What finds `feat` again in the worker, on the pair its band was fetched for */
export function alignmentLookupArgs(
  model: LinearSyntenyDisplayModel,
  feat: FeatPos,
): AlignmentLookupArgs {
  const { adapterConfig, connectedViews } = model
  const { refName, start, end, assemblyName, lodTier } = feat
  const lowerName = connectedViews?.v1.assemblyNames[0]
  const lower = lowerName
    ? getSession(model).assemblyManager.get(lowerName)
    : undefined
  return {
    adapterConfig,
    regions: [{ refName, start, end, assemblyName }],
    seed: alignmentSeed(feat),
    targetAssemblyName: lower && adapterSpelling(lower, adapterConfig),
    lodTier,
  }
}

/**
 * The slice of the other axis that one loaded alignment puts opposite `window`,
 * resolved in the worker.
 *
 * THE WALK HAPPENS IN THE WORKER. The main thread holds no CIGARs for a band --
 * the bulk path is typed arrays, deliberately, because a whole-genome PAF is
 * millions of blocks and a chromosome-scale CIGAR runs to tens of megabytes --
 * so this asks the worker to resolve the one alignment and hands back three
 * numbers. `undefined` means the block carried no CIGAR after all.
 *
 * Shared by the click-driven move below and by the synteny follow, which differ
 * in what they do with a `undefined`: the move has none of the answer and hides
 * its menu item, the follow falls back to interpolating across the block (see
 * interpolateFollowSpan for why the two answer that differently).
 */
export async function resolveMatchingSpan({
  model,
  feat,
  window,
  toMate,
  handles,
}: {
  model: LinearSyntenyDisplayModel
  feat: FeatPos
  window: SpanOfInterest
  toMate: boolean
  // a click's; the follow passes none
  handles?: RpcHandles
}) {
  const { assemblyManager, rpcManager } = getSession(model)
  const sessionId = getRpcSessionId(model)
  // Read BEFORE the call, and as a string: the span comes back canonicalized
  // against whichever panel it landed on -- `toMate` moves the mate axis (v1),
  // otherwise the feature axis (v0) -- and by the time it does, that panel may
  // be gone, where touching its MST regions throws.
  //
  // The AXIS's assembly rather than the feature's, because the operand this has
  // to agree with is view state: `alreadyShowing` compares against where the
  // moving row is and `positionViewOnSpan` against its `displayedRegions`. An
  // all-vs-all file can name a mate assembly the session does not have at all,
  // and resolving in that one would be resolving in the wrong namespace even
  // where it succeeds.
  const axis = toMate ? model.connectedViews?.v1 : model.connectedViews?.v0
  const axisAssemblyName = axis?.assemblyNames[0]
  const span = await rpcManager.call(
    sessionId,
    'SyntenyResolveMatchingRegion',
    // `SyntenyFollow` fires this every settle and its latest-wins is `seq`, not
    // a signal — an answer it discards is one it deliberately let finish,
    // because the per-level promise is shared by key and three re-entrant passes
    // ride one call, which its integration suite asserts.
    {
      ...handles,
      // The one refName on this path that goes back OUT: the method extends
      // `RpcMethodTypeWithRenameRegions`, so the outbound pass maps it into the
      // adapter's namespace. Do not rename it here as well.
      ...alignmentLookupArgs(model, feat),
      window,
      toMate,
    },
  )
  if (!span) {
    return undefined
  }
  // The second of the two adapter->canonical channels, and the reason this one
  // is not optional: `alreadyShowing` compares this refName against where the
  // moving row actually is, which is canonical, so canonicalizing only the
  // fetch would leave it never matching and renavigating on every wake.
  const canonical = await getCanonicalRefNameFn({
    assemblyManager,
    assemblyName: axisAssemblyName,
  })
  return { ...span, refName: canonical(adapterRefNameText(span.refName)) }
}

/**
 * Send one panel of a synteny view to the region the clicked band matches,
 * leaving its neighbour where it is.
 *
 * THE WINDOW, NOT THE WHOLE FEATURE, which is the whole difference from
 * "Center view on this feature": a published liftOver-style chain is one
 * feature tens of Mb long, so framing it is nowhere near what either panel is
 * showing. And a
 * span rather than a point, so the moved panel matches the staying panel's
 * SCALE too and the band between them comes back near-vertical.
 *
 * The staying panel's window is passed IN, read once by `bandMoveTargets` when
 * the menu was built — the same reading that decided the item was offerable at
 * all, so the item and the action cannot disagree about whether there is a
 * window here.
 *
 * NO CIGAR, NO MOVE, and it SAYS SO. The menu gates on `hasCigar`, but that
 * flag is per-FETCH — true when any block in the response carried one — so a
 * file that mixes them (a chain set with a few CIGAR-less rows, a PAF
 * concatenated from two runs) puts the item on a block that has none and the
 * walk comes back empty. Navigating on an interpolated guess is what this
 * deliberately does not do; going quiet is not the alternative, since a menu
 * item that does nothing reads as a broken one.
 *
 * The message can name the CIGAR because that is the only way the resolve
 * answers `undefined` from a menu this session opened: the other way is an
 * alignment the worker cannot find, and `setRpcData` closes the menu on every
 * refetch precisely so a click cannot outlive the fetch its feature came from.
 *
 * IT TAKES THE FOLLOW ANCHOR, onto the panel that STAYS. A panel the follow
 * moves is re-asserted onto the anchor's mapping the moment it settles, and this
 * navigation is what wakes that pass — so with the follow on, "move the top
 * panel" ran and the follow put it back, while "move the bottom panel" moved the
 * anchor and dragged the top one along with it. Either way the item did
 * something other than what it says. Anchoring the staying panel is what the
 * item MEANS, and it makes the follow keep the correspondence the move just
 * established rather than overwrite it. `takeFollowAnchor` is the same take
 * `showOffscreenMateContig` makes; `movePanelsToSpan` gives it back when the
 * navigation does not land, and offers the Undo when it lands by replacing the
 * panel's regions.
 *
 * NOTHING IS TOUCHED ACROSS THE RESOLVE WITHOUT ASKING FIRST. The menu closes
 * on a refetch, not on the view being closed under it, so the stack and the
 * moved panel can both be gone by the time an RPC answers. A later click on
 * the display, or its closing, rejects this one as aborted. The two reads that
 * WALK the tree are hoisted above the await for the reason `resolveMatchingSpan`
 * hoists its assembly name — `getContainingView` and `getSession` throw on a
 * node that has left it — and the writes below are gated on liveness, since the
 * viewport capture reads MST regions off every panel in the stack.
 */
export async function moveMatchingPanel({
  model,
  feat,
  window,
  movingView,
  stayingIndex,
  toMate,
}: {
  model: LinearSyntenyDisplayModel
  feat: FeatPos
  // the staying panel's visible span on this alignment's axis
  window: SpanOfInterest
  movingView: LinearGenomeViewModel
  // where the staying panel sits in the stack, which is where the follow's
  // anchor goes
  stayingIndex: number
  toMate: boolean
}) {
  const stack = model.view
  const session = getSession(model)
  const span = await model.clickRotation.run(handles =>
    resolveMatchingSpan({ model, feat, window, toMate, handles }),
  )
  if (isAlive(stack) && isAlive(movingView)) {
    if (span) {
      // after the resolve, so an alignment that turns out to have no answer
      // leaves the anchor where the user had it
      await movePanelsToSpan({
        stack,
        stayingIndex,
        panels: [movingView],
        span,
        session,
        followNote: 'and following the panel that stayed',
      })
    } else {
      session.notify(
        'This alignment carries no CIGAR, so there is no matching region to resolve',
        'info',
      )
    }
  }
}
