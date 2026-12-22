import {
  getNotificationSink,
  getSession,
  isSessionModelWithWidgets,
  resolveNamedRegions,
  SearchResultsNotFoundError,
} from '@jbrowse/core/util'
import { coerceHighlight } from '@jbrowse/core/util/highlights'
import { installInitAutorun } from '@jbrowse/core/util/installInitAutorun'
import {
  normalizeTrackInit,
  warmTrackDisplayGeneric,
} from '@jbrowse/core/util/tracks'
import { installCoarseBlocks } from '@jbrowse/display-kit/coarseBlocks'
import { requestedDisplayType } from '@jbrowse/launch-args/displayAlias'
import { addDisposer } from '@jbrowse/mobx-state-tree'
import { autorun, untracked, when } from 'mobx'

import type { LinearGenomeViewModel } from './model.ts'
import type { InitState } from './types.ts'
import type {
  AbstractSessionModel,
  AssemblyHost,
  NotificationSink,
} from '@jbrowse/core/util'
import type { InitApplyContext } from '@jbrowse/core/util/installInitAutorun'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

// `init` is a frozen blob that often comes from hand-authored JSON, where a
// lone entry gets written bare (`tracks: 'genes'`). A string is iterable, so
// looping over it directly walked its characters — one track opened per letter.
function asArray<T>(arg: T[] | T | undefined) {
  return arg === undefined ? [] : Array.isArray(arg) ? arg : [arg]
}

// Activate tracklist first so the drawer opens before we navigate, so
// volatileWidth accounts for the drawer; otherwise navigation computes the
// region at full width and the drawer then obscures part of it. Opening the
// drawer shrinks the view, which the ResizeObserver reports as a volatileWidth
// change — but only if the drawer wasn't already taking that width. So wait for
// the change only when activating it actually opens the column.
async function openTracklist(
  self: LinearGenomeViewModel,
  session: IStateTreeNode & NotificationSink,
  superseded: () => boolean,
) {
  // activateTrackSelector throws without widget support, which would abort the
  // rest of init (navigation included) over an optional extra
  if (isSessionModelWithWidgets(session)) {
    // `drawerVisible` is the line App.tsx draws to render the drawer column at
    // all: a minimized, popped-out or modal-only widget takes no width. It
    // lives on SessionWithDrawerWidgets, whose type guard is product-core's, so
    // it is duck-typed rather than taken as an upward dependency; a session
    // without it has no drawer column.
    const drawerVisible = () =>
      'drawerVisible' in session && session.drawerVisible === true
    const drawerWasVisible = drawerVisible()
    const widthBefore = self.volatileWidth
    self.activateTrackSelector()
    // a width change is only coming if the drawer just started taking space
    if (!drawerWasVisible && drawerVisible()) {
      // Bounded so init can't wedge here if the drawer doesn't shrink the view
      // (e.g. embedded or modal-drawer layouts, where no width change is
      // coming), and superseded so a re-launch landing mid-wait isn't held
      // behind an init that no longer matters
      await when(() => self.volatileWidth !== widthBefore || superseded(), {
        timeout: 1000,
      }).catch(() => {})
    }
  } else {
    session.notify(
      'init.tracklist was ignored: this application has no track selector drawer',
      'warning',
    )
  }
}

// Restrict a whole-genome view to a named subset of the assembly's regions, in
// the requested order. Entries may be globs (`*_hap1`) — see selectNamedRegions,
// shared with the dotplot's per-axis `regions` so both views read
// the same name list the same way.
function showNamedRegions(
  self: LinearGenomeViewModel,
  session: AssemblyHost & NotificationSink,
  assemblyName: string,
  names: string[],
) {
  const assembly = session.assemblyManager.get(assemblyName)
  const all = assembly?.regions
  if (all) {
    // resolveNamedRegions is what reports a list that matched nothing —
    // otherwise a typo'd refName silently shows the whole genome and reads as
    // `regions` being ignored. The FALLBACK stays here because it is
    // this view's alone: nothing shown yet means show the whole genome rather
    // than an empty view, but already navigated (URL params layered onto a
    // defaultSession) means keep what's there, since a typo shouldn't discard
    // the session's own navigation.
    const regions = resolveNamedRegions({
      regions: all,
      names,
      assemblyName,
      getCanonicalRefName: assembly.getCanonicalRefName2,
      allRefNames: assembly.allRefNames,
      genome: assembly.wholeGenomeRegions,
      notify: message => {
        session.notify(message, 'warning')
      },
    })
    if (regions) {
      // showRegions, not showAllRegionsInAssembly: `regions` is
      // the spec naming what it wants shown, so it gets the width
      self.showRegions(regions)
    } else if (!self.hasDisplayedRegions) {
      // The fallback IS "show me everything", so it keeps the margin.
      self.showAllRegionsInAssembly(assemblyName)
    }
  }
}

function reportInitNavError(session: NotificationSink, e: unknown) {
  console.error(e)
  if (e instanceof SearchResultsNotFoundError) {
    // a gene name that matched nothing is a soft miss, not an app error
    session.notify(e.message, 'warning')
  } else {
    session.notifyError(`${e}`, e)
  }
}

/**
 * Navigate a view to an init blob's `loc`, reporting a bad one as a warning
 * (a gene that matched nothing) or an error rather than throwing. Exported
 * because a LinearSyntenyView row is a LinearGenomeView that does not go
 * through this file's init autorun, so it navigates each row itself.
 */
export async function navToInitLoc(
  view: Pick<LinearGenomeViewModel, 'navToLocString' | 'searchPicker'>,
  session: NotificationSink,
  init: Pick<InitState, 'assembly' | 'grow' | 'showHitTrack' | 'tracks'> & {
    loc: string
  },
) {
  try {
    // navToLocString waits for the assembly itself. A spec that listed its
    // tracks gets those tracks; one that only named a gene gets the track the
    // gene was found in, as the search box would
    const moved = await view.navToLocString(
      init.loc,
      init.assembly,
      init.grow,
      { showHitTrack: init.showHitTrack ?? asArray(init.tracks).length === 0 },
    )
    const picker = view.searchPicker
    if (!moved && picker) {
      session.notify(
        `"${picker.query}" names ${picker.rows.length} places in ${picker.assemblyName} (${picker.rows.map(r => r.location).join(', ')}), so the view stays put until one is picked; a loc naming one goes straight there`,
        'warning',
      )
    }
  } catch (e) {
    reportInitNavError(session, e)
  }
}

async function navigateInit(
  self: LinearGenomeViewModel,
  session: AssemblyHost & NotificationSink,
  init: InitState,
) {
  if (init.loc) {
    await navToInitLoc(self, getNotificationSink(self), {
      ...init,
      loc: init.loc,
    })
  } else {
    try {
      navigateWithoutLoc(self, session, init)
    } catch (e) {
      reportInitNavError(getNotificationSink(self), e)
    }
  }
}

function navigateWithoutLoc(
  self: LinearGenomeViewModel,
  session: AssemblyHost & NotificationSink,
  init: InitState,
) {
  if (init.regions?.length) {
    // an explicit region list is a navigation request just like `loc`, so it
    // applies even when regions already exist (URL params layered onto a
    // defaultSession that already navigated)
    //
    // `?.length`, not the bare key: an empty array is truthy, so a spec
    // writing `regions: []` took this path with nothing to name
    // and got told its list of no names had matched no regions. That is why
    // LinearSyntenyView's doSubmit omits the key rather than passing [].
    showNamedRegions(self, session, init.assembly, init.regions)
  } else if (!self.hasDisplayedRegions) {
    // a highlight-only init (nothing to navigate to) must not clobber a
    // defaultSession's existing navigation, so only auto-navigate when
    // nothing is shown yet
    self.showAllRegionsInAssembly(init.assembly)
  }
}

/**
 * Open an init blob's `tracks`, one at a time, a bare string taken as a list
 * of one. launchTrack funnels through showTrackGeneric, which surfaces any
 * failure (unresolved id, bad config) as its own snackbar, and loads the
 * picked display's state model first when it is registered lazily. Exported
 * for the LinearSyntenyView rows, as `navToInitLoc` is.
 */
export async function showInitTracks(
  self: LinearGenomeViewModel,
  init: Pick<InitState, 'tracks'>,
) {
  const tracks = asArray(init.tracks)
  if (tracks.length) {
    // lazy, so the modifier and slot tables stay out of every page's first load
    const { launchTrackInit } = await import('../TrackModifiers/index.ts')
    // showing a track opens a ruler-only view, but a launch leaves one ruler
    // only, unless the reader showed a track of their own while these loaded
    const { scalebarOnly } = self
    const expected = self.tracks.length + tracks.length
    for (const t of tracks) {
      await launchTrackInit(self, t)
    }
    if (scalebarOnly && self.tracks.length <= expected) {
      self.setScalebarOnly(true)
    }
  }
}

/**
 * Add an init blob's `highlight` entries to the session, coercing each
 * locstring or wire-format object and reporting a bad one without taking out
 * its siblings. An entry without an assembly takes the launch's.
 *
 * Exported because a LinearSyntenyView row is a LinearGenomeView that does NOT
 * go through this file's init autorun — the synteny view builds each row's
 * snapshot and navigates it itself — so the row's own `highlight` had nowhere
 * to be applied and was dropped in silence.
 */
export function applyInitHighlights(
  session: AssemblyHost &
    NotificationSink &
    Pick<AbstractSessionModel, 'addHighlight'>,
  init: Pick<InitState, 'highlight' | 'assembly'>,
  sink: NotificationSink = session,
) {
  for (const h of asArray(init.highlight)) {
    // parseLocString throws on an unknown refName or a malformed locstring, and
    // one bad entry must take out neither its siblings nor the rest of init
    try {
      const highlight = coerceHighlight(h, init.assembly, (refName, asm) =>
        session.assemblyManager.isValidRefName(refName, asm ?? init.assembly),
      )
      if (highlight) {
        session.addHighlight(highlight)
      }
    } catch (e) {
      console.error(e)
      sink.notifyError(`Invalid init highlight ${JSON.stringify(h)}: ${e}`, e)
    }
  }
}

async function applyInit(
  self: LinearGenomeViewModel,
  pending: InitState,
  { superseded }: InitApplyContext,
) {
  const session = getSession(self)
  // A re-launch of a view already showing an assembly need not restate it:
  // an applied snapshot can write `loc` and track entries beside the built
  // state, and the readiness gate resolved the same default before letting
  // this run.
  const init = pending.assembly
    ? pending
    : { ...pending, assembly: self.launchAssemblyName ?? pending.assembly }
  if (init.tracklist) {
    await openTracklist(self, session, superseded)
  }
  // `superseded`, not a bare isAlive: it subsumes the liveness check (the view
  // may have been removed while the drawer or the navigation resolved, and
  // reading or mutating a detached node throws) and also covers the case
  // isAlive misses — a newer setLaunch landed mid-apply, so the rest of *this*
  // blob is stale. Finishing it anyway appends its tracks and highlights under
  // the one that replaced it. The drain loop applies the newer init next either
  // way.
  //
  // Checked after each await rather than once at the top, and as early returns
  // rather than nesting, so a step added later takes a guard beside it instead
  // of another level of indent.
  if (superseded()) {
    return
  }
  await navigateInit(self, session, init)
  if (superseded()) {
    return
  }
  await showInitTracks(self, init)
  if (superseded()) {
    return
  }
  if (init.nav !== undefined) {
    self.setHideHeader(!init.nav)
  }
  applyInitHighlights(session, init, getNotificationSink(self))
}

/**
 * The init autorun below waits for the view's width, which exists only once its
 * component has rendered, and then loads the assembly and launches the tracks
 * one at a time. The assembly and the display code each pending track needs can
 * start loading now, all at once.
 */
function setupInitWarmup(self: LinearGenomeViewModel) {
  addDisposer(
    self,
    autorun(
      function initWarmupAutorun() {
        const pending = self.pendingLaunch
        const tracks = asArray(pending?.tracks)
        // eslint-disable-next-line no-restricted-syntax -- EFFECT INPUT: the assembly and track configs only feed the loads started here; the pending launch is the key
        untracked(() => {
          const assembly = pending?.assembly ?? self.launchAssemblyName
          if (pending && assembly) {
            try {
              getSession(self)
                .assemblyManager.waitForAssembly(assembly)
                .catch(() => {})
            } catch {
              // navigation reports an assembly that cannot load
            }
          }
          for (const t of tracks) {
            const { trackId, displaySnapshot, modifiers } =
              normalizeTrackInit(t)
            const type = requestedDisplayType(modifiers)
            warmTrackDisplayGeneric(
              self,
              trackId,
              type ? { ...displaySnapshot, type } : displaySnapshot,
              assembly,
            )
          }
        })
      },
      { name: 'LGVInitWarmup' },
    ),
  )
}

/**
 * Autorun that handles the init state - navigating to initial location,
 * showing tracks, etc.
 */
export function setupInitAutorun(self: LinearGenomeViewModel) {
  installInitAutorun(self, {
    name: 'LGVInit',
    // `init` is what makes hasSomethingToShow / awaitingInitNavigation report
    // "loading"
    // until navigation populates displayedRegions, so clearing `init` up front
    // would flash the import form mid-load.
    ready: () => self.initialized,
    // No pre-materialization phase to protect: the view is its own single row,
    // and `error` already derives a failed init assembly declaratively (via
    // initAssembly), so anything thrown out of applyInit is a failure of a
    // step, not of the view coming up.
    materialized: () => true,
    apply: (init, ctx) => applyInit(self, init, ctx),
  })
}

/**
 * Sets up all afterAttach autoruns for the LinearGenomeView
 */
export function doAfterAttach(self: LinearGenomeViewModel) {
  setupInitWarmup(self)
  setupInitAutorun(self)
  installCoarseBlocks(self, 'LGVCoarseDynamicBlocks')
}
