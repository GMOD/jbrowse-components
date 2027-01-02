import { computeSvgReady } from '@jbrowse/core/svg/svgReady'

import { composedDisplay } from './foundationDisplayPhase.ts'

/**
 * What a display foundation must expose for the export gate. Both foundations
 * use the same names, so one mapping serves them.
 */
export interface SvgReadyFoundation {
  error: unknown
  regionTooLarge: boolean
  /**
   * `RegionTooLargeMixin`'s: the banner describes the viewport on screen. Only
   * then is it a terminal. One standing over a view that has since moved is
   * about to be measured again, and may lift.
   */
  gateSkipsMeasuredViewport: boolean
  /** `FetchMixin`'s: this display will never fetch here, so nothing is coming */
  fetchInert: boolean
  /**
   * `FetchMixin`'s: a standing user cancel. Blocking for the fetch autoruns
   * until Retry or a viewport change, and an export causes neither, so it is a
   * terminal here — `awaitSvgReady` fails the export on it, matching the
   * "Loading canceled / Retry" the user sees on screen
   */
  fetchCanceled: boolean
  /** the foundation's: no content block is on screen — see `viewportEmpty` */
  viewportEmpty: boolean
  /** the family's own freshness answer */
  dataCurrent: boolean
  /** `FetchMixin`'s: a load the frame depends on beyond the primary fetch */
  awaitingDependentData: boolean
}

/**
 * `svgReady` for a display foundation: the shared policy (`computeSvgReady`)
 * with this codebase's foundation field names mapped onto it.
 *
 * `computeSvgReady` already single-sources the *policy* — the terminals that let
 * an export proceed with no data, and the laziness of the freshness read. What
 * it does not single-source is the **mapping**, and that mapping was the last
 * copy: `MultiRegionDisplayMixin` and `GlobalFetchMixin` each wrote the same
 * four fields into it, so a fifth terminal would have had to be remembered
 * twice. That is the failure mode `computeSvgReady`'s own header describes
 * (each hand-written copy it replaced was one place to forget a terminal and
 * hang the export), surviving one level down.
 *
 * `dataCurrent` is read through a thunk here, so it stays behind the terminal
 * short-circuit exactly as `computeSvgReady` documents — freshness reads the
 * containing view, and `awaitSvgReady`'s `when()` must not subscribe to that
 * churn while a banner is up.
 *
 * `viewportEmpty` rides in the thunk rather than as a fourth terminal for that
 * same reason — it is a view read, and the non-LGV `computeSvgReady` callers
 * have no view to answer it from — and it belongs to freshness anyway: a
 * viewport holding no content block has nothing it could be stale about, so it
 * is vacuously current. Without it a display parked off content never resolves,
 * and `awaitSvgReady` is an unbounded `when`.
 *
 * `dataCurrent` defaults to the foundation's own answer; a stand-in tier
 * (`CoarseTierMixin`) passes its read's, since the detail fetch it suspends is
 * not what the export waits for.
 */
export function foundationSvgReady(
  self: SvgReadyFoundation,
  dataCurrent = () => self.dataCurrent,
): boolean {
  return computeSvgReady(terminalsOf(self), () => {
    return (
      self.viewportEmpty ||
      (!self.regionTooLarge && dataCurrent() && !self.awaitingDependentData)
    )
  })
}

/**
 * `svgReady` without its wait on a dependent load of the display's own: the
 * same terminals and the same freshness, so a load reads one policy rather
 * than a hand-written copy of its four terminals.
 *
 * A load that `awaitingDependentData` names cannot read `svgReady` itself to
 * decide it has waited long enough — `svgReady` waits on *it*, and MobX
 * refuses the cycle outright ("Cycle detected in computation") rather than
 * answering wrong, so the display throws from every reader of either getter.
 * The declarative clustering run is exactly such a load
 * (`TreeSidebarMixin.awaitingDependentData`), and it is the one case where
 * what a gate waits for is the gate's own answer.
 */
export function foundationDataSettled(
  self: SvgReadyFoundation,
  dataCurrent = () => self.dataCurrent,
): boolean {
  return computeSvgReady(terminalsOf(self), () => {
    return self.viewportEmpty || (!self.regionTooLarge && dataCurrent())
  })
}

function terminalsOf(self: SvgReadyFoundation) {
  return {
    error: self.error,
    regionTooLarge: self.gateSkipsMeasuredViewport,
    extraTerminal: self.fetchInert,
    fetchCanceled: self.fetchCanceled,
  }
}

/**
 * The banner is up over a view it has not measured, and the fetch that measures
 * it is still to land. `displayPhase` stays `tooLarge`, so the banner does not
 * blink on a zoom; `AppReadyMarker` reads this beside it. False wherever no
 * fetch is coming. Not `RegionTooLargeMixin`'s: a chord display composes that
 * too, and its fetch does not follow the viewport.
 */
export function foundationRemeasurePending(
  self: Omit<SvgReadyFoundation, 'dataCurrent' | 'awaitingDependentData'>,
): boolean {
  return (
    self.regionTooLarge &&
    !self.gateSkipsMeasuredViewport &&
    !self.error &&
    !self.fetchCanceled &&
    !self.fetchInert &&
    !self.viewportEmpty &&
    !composedDisplay(self).isMinimized
  )
}
