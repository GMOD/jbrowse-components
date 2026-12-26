import {
  getEnv,
  getNotificationSink,
  getSession,
  resolveNamedRegions,
} from '@jbrowse/core/util'
import { boundBandHeight } from '@jbrowse/core/util/bandHeight'
import { installInitAutorun } from '@jbrowse/core/util/installInitAutorun'
import {
  allSessionTracks,
  getConfAssemblyNamesOrNone,
  normalizeTrackInit,
} from '@jbrowse/core/util/tracks'
import { whenViewsSettled } from '@jbrowse/core/util/whenViewSettled'
import {
  isTrackRecipe,
  snapshotSettings,
} from '@jbrowse/core/util/withLaunchInput'
import { isAlive } from '@jbrowse/mobx-state-tree'
import {
  applyInitHighlights,
  headerless,
  navToInitLoc,
  showInitTracks,
} from '@jbrowse/plugin-linear-genome-view'
import {
  getSyntenyTracks,
  inlineTrackConf,
  installAutoFadeLatch,
  launchTrackEntries,
  withDiagonalizeProgress,
} from '@jbrowse/synteny-core'

import { placeSyntenyTracks, tracklessBandMessage } from './util/initHelpers.ts'

import type { LinearSyntenyViewModel } from './model.ts'
import type { LinearSyntenyViewCommands } from './types.ts'
import type { InitApplyContext } from '@jbrowse/core/util/installInitAutorun'
import type { Region } from '@jbrowse/core/util/types'
import type { LaunchInput } from '@jbrowse/core/util/withLaunchInput'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

// The launch blob as the steps below work with it: `views` defaulted, since a
// spec naming only a setting partitions into a blob with no rows at all and
// that is the import form rather than a case to guard at each read.
type SyntenyLaunch = LaunchInput<LinearSyntenyViewCommands> & {
  views: NonNullable<LinearSyntenyViewCommands['views']>
}

// The regions one genome row opens on: its assembly's whole set, or the subset
// `regions` picks out. Resolved here rather than left to the row's
// own LGV init because the row is built from a snapshot — `displayedRegions` is
// a prop of that snapshot, and a second pass that rewrote it afterwards would
// be a visible reflow through the whole-genome state on every launch.
function rowRegions(
  asm: {
    regions?: Region[]
    wholeGenomeRegions: Region[]
    allRefNames?: string[]
    getCanonicalRefName2: (n: string) => string
  },
  assemblyName: string,
  names: string[] | undefined,
  notify: (message: string) => void,
) {
  const all = asm.wholeGenomeRegions
  if (!names?.length) {
    return all
  }
  // falling back to the whole assembly is the right shape — an empty LGV renders
  // as a broken panel — but doing it in silence is not, and this row used to.
  // The form's chromosome box makes a typo something a user does rather than
  // something a spec author does.
  return (
    resolveNamedRegions({
      regions: asm.regions ?? [],
      names,
      assemblyName,
      getCanonicalRefName: asm.getCanonicalRefName2,
      allRefNames: asm.allRefNames,
      genome: all,
      notify,
    }) ?? all
  )
}

// One genome row per init.views entry, each opened on its assembly's whole
// region set. Awaits every assembly first so a failure surfaces before any view
// is built — that ordering is what makes this the view's only fatal step, and
// what lets the catch below keep `init` for a retry.
async function buildViews(
  self: LinearSyntenyViewModel,
  init: SyntenyLaunch,
  superseded: () => boolean,
) {
  const session = getSession(self)
  const { assemblyManager } = session
  const { launchKeys: rowLaunchKeys } =
    getEnv(self).pluginManager.getViewType('LinearGenomeView')
  const assemblies = await Promise.all(
    init.views.map(v => assemblyManager.requireAssembly(v.assembly)),
  )
  // a launch withdrawn while the assemblies loaded (Return to import form)
  // builds no rows
  if (!superseded()) {
    self.setViews(
      assemblies.map((asm, idx) => {
        // `assemblies` IS init.views mapped, so the pairing is total and the
        // three optional chains this used to carry described a case that cannot
        // arise
        const v = init.views[idx]!
        return {
          type: 'LinearGenomeView' as const,
          // A row init gives no tracks opens collapsed to its ruler when asked
          // for (the launch dialog's checkbox), never by default: an authored
          // session means what it wrote. Only the row's own emptiness is decided
          // here — the policy is the caller's.
          scalebarOnly: !!init.collapseEmptyRows && !v.tracks?.length,
          // The row's own subset, or the whole genome. A name list that resolves
          // to nothing falls back rather than blanking the row: an empty LGV
          // renders as a broken panel, the same choice the circular view makes.
          displayedRegions: rowRegions(asm, v.assembly, v.regions, message => {
            session.notify(message, 'warning')
          }),
          // The row's LGV props (trackLabels, translation, …) go
          // onto its snapshot, minus the launch keys this file applies itself.
          // The LGV's own partition then takes every property it declares and
          // reports a typo, with no list here to keep in step.
          ...headerless(snapshotSettings(v, rowLaunchKeys)),
        }
      }),
    )
    // a row only initializes once it has been laid out, so this parks
    // indefinitely if the view is never given a width — which would hold the
    // drain open and strand the newer init that replaced this one. A row that
    // errors settles it for the same reason: `initialized` folds in the row's
    // assemblies and so never goes true on that path, and parking here is worse
    // than proceeding with the rows that did come up, which the per-row placement
    // below already reports one at a time.
    await whenViewsSettled(self.views, superseded)
  }
}

// Where one row opens: its `loc`, or a fit to the regions it displays, or the
// whole assembly. A bad `loc` is that row's problem (`navToInitLoc` reports
// rather than throws), so one typo'd locstring does not reject the whole
// Promise.all below and drop every row that loaded back to the import form. Fit rather than showAllRegionsInAssembly for a named subset:
// that re-reads the assembly's whole region list over the subset buildViews
// just installed, and `showAllRegions` targets maxBpPerPx, which drew a
// restricted row at 1/SHOW_ALL_REGIONS_FILL of its width beside a row that
// named a locus.
function placeRow(
  self: LinearSyntenyViewModel,
  view: LinearGenomeViewModel,
  viewInit: SyntenyLaunch['views'][number],
) {
  if (viewInit.loc) {
    return navToInitLoc(view, getNotificationSink(self), {
      ...viewInit,
      loc: viewInit.loc,
    })
  }
  if (viewInit.regions?.length) {
    view.fitAllRegions()
  } else {
    view.showAllRegionsInAssembly(viewInit.assembly)
  }
  return undefined
}

// Per-row location + track list. Rows are independent, so they navigate
// concurrently.
async function applyInitViewLocsAndTracks(
  self: LinearSyntenyViewModel,
  init: SyntenyLaunch,
  superseded: () => boolean,
) {
  await Promise.all(
    init.views.map(async (viewInit, idx) => {
      const view = self.views[idx]
      if (view) {
        await placeRow(self, view, viewInit)
        if (superseded()) {
          return
        }
        await showInitTracks(view, viewInit)
        if (superseded()) {
          return
        }
        // AFTER navigation, and applied here rather than by the row's own LGV
        // init: a row is built from a snapshot and navigated by this file, so
        // nothing on the row ever runs `applyInit` and every init key that is
        // not `loc`, `tracks` or `regions` had nowhere to land.
        // `highlight` is the one a spec actually reaches for -- marking the
        // same span on two rows is how a synteny figure says "this object,
        // seen twice" -- and it was being dropped in silence, which is the
        // failure mode the launch partition exists to end everywhere else.
        applyInitHighlights(
          getSession(self),
          {
            highlight: viewInit.highlight,
            assembly: viewInit.assembly,
          },
          getNotificationSink(self),
        )
      }
    }),
  )
}

// Silent where the session has no track for a band: rows opened first and a
// track added after are a normal way to build the view.
function reportTracklessBands(
  self: LinearSyntenyViewModel,
  init: SyntenyLaunch,
) {
  const session = getSession(self)
  const tracks = allSessionTracks(session)
  const rows = init.views.map(v => v.assembly)
  for (const [i, lower] of rows.slice(1).entries()) {
    const pair = [rows[i]!, lower]
    const joining = getSyntenyTracks(tracks, pair, session.assemblyManager)
    if (joining.length > 0) {
      getNotificationSink(self).notify(
        tracklessBandMessage(
          pair,
          joining.map(track => track.trackId),
        ),
        'warning',
      )
    }
  }
}

// A misplaced entry is reported, never thrown: a throw here would skip the
// level heights and the diagonalize, whose gate is already raised.
async function applyInitSyntenyTracks(
  self: LinearSyntenyViewModel,
  init: SyntenyLaunch,
  superseded: () => boolean,
) {
  if (!init.tracks) {
    reportTracklessBands(self, init)
    return
  }
  const session = getSession(self)
  const { levels, problems } = placeSyntenyTracks({
    tracks: init.tracks,
    rows: init.views.map(v => v.assembly),
    assemblyNamesOf: entry => {
      // placed on band 0, where the launch reports it
      if (!isTrackRecipe(entry)) {
        return undefined
      }
      const inlineConf = inlineTrackConf(entry)
      if (inlineConf) {
        return (inlineConf.assemblyNames as string[] | undefined) ?? []
      }
      const { trackId } = normalizeTrackInit(entry)
      const conf = session.getTrackById(trackId)
      return conf
        ? getConfAssemblyNamesOrNone(conf, session.assemblyManager)
        : undefined
    },
    assemblyManager: session.assemblyManager,
  })
  const sink = getNotificationSink(self)
  for (const { level, message } of problems) {
    if (level === 'error') {
      sink.notifyError(message)
    } else {
      sink.notify(message, 'warning')
    }
  }
  for (const [i, entries] of levels.entries()) {
    await launchTrackEntries(self, entries, superseded, (trackId, options) =>
      self.launchTrack(trackId, { ...options, level: i }),
    )
  }
}

// The views are initialized and their displayedRegions populated by the time
// this runs, and runDiagonalize fetches the whole-genome alignments it needs in
// its own RPC — so we diagonalize directly, no need to wait on the per-display
// render fetch first. withDiagonalizeProgress drives the reordering spinner +
// cancel and swallows the abort.
async function runAutoDiagonalize(self: LinearSyntenyViewModel) {
  await withDiagonalizeProgress(self, async opts => {
    const { runDiagonalize } = await import('./util/runDiagonalize.ts')
    await runDiagonalize(self, opts)
    // only now is the view truly diagonalized — release the `settled` gate. If
    // runDiagonalize threw, withDiagonalizeProgress catches it and this line is
    // skipped, so `settled` stays false and the capture times out loudly instead
    // of committing an undiagonalized view.
    if (isAlive(self)) {
      self.finishAutoDiagonalize()
    }
  })
}

// `levelHeights` lands after the auto-scale pass it is allowed to override,
// bound as every stated band height is.
function applyLevelHeights(self: LinearSyntenyViewModel, init: SyntenyLaunch) {
  const { levelHeights } = init
  if (typeof levelHeights === 'number') {
    for (const level of self.levels) {
      level.setHeight(boundBandHeight(levelHeights))
    }
  } else {
    for (const [i, h] of (levelHeights ?? []).entries()) {
      self.levels[i]?.setHeight(boundBandHeight(h))
    }
  }
}

function applyLaunchScale(self: LinearSyntenyViewModel, init: SyntenyLaunch) {
  const placed = self.views.filter(
    (v, i) => v.initialized && init.views[i]?.loc,
  )
  if (placed.length) {
    self.zoomEveryRowTo(Math.max(...placed.map(v => v.bpPerPx)))
  } else {
    self.applySharedScale()
  }
}

async function applyInit(
  self: LinearSyntenyViewModel,
  blob: LaunchInput<LinearSyntenyViewCommands>,
  { superseded }: InitApplyContext,
) {
  const init: SyntenyLaunch = { ...blob, views: blob.views ?? [] }
  // Naming no assembly means "open a synteny view and let me choose", which is
  // the only route to the import form from a session spec: a launch has to pass
  // two rows to clear launchSyntenyView's `< 2` guard, and two EMPTY rows used
  // to reach `waitForAssembly` with no name and throw across the form. Naming
  // some but not all is malformed spec data, so say so rather than half-launch.
  // Both consume the init: neither could succeed on a retry. DotplotView's
  // applyInit states the same rule.
  const named = init.views.filter(v => v.assembly)
  if (named.length === 0) {
    return
  }
  if (named.length < init.views.length) {
    getNotificationSink(self).notifyError(
      'LinearSyntenyView init needs an assembly on every one of its views',
    )
    return
  }
  // declare the reorder gate up front, before any track render can paint: it
  // outlives this pass (only the reorder itself lowers it) where the levels'
  // `initPending` term covers only the apply window below
  self.beginAutoDiagonalize(!!init.autoDiagonalize)
  await buildViews(self, init, superseded)
  if (superseded()) {
    return
  }
  await applyInitViewLocsAndTracks(self, init, superseded)
  if (superseded()) {
    return
  }
  await applyInitSyntenyTracks(self, init, superseded)
  if (superseded()) {
    return
  }
  // split the band budget across however many levels this view has, so a
  // multi-way stack doesn't spend the whole viewport on ribbons. A no-op at two
  // levels (a pairwise view keeps the 100px default), and applyLevelHeights
  // runs after, so an explicit `levelHeights` wins.
  self.autoScaleLevelHeights()
  applyLevelHeights(self, init)
  if (init.autoDiagonalize) {
    await runAutoDiagonalize(self)
  }
  // The replay step, last as it always was: after the diagonalize, which
  // rewrites a reordered row's displayedRegions and re-centers it. The PROPERTY
  // is what is read — `coord` already landed on it, however it was
  // spelled — and what a launch adds is the zoom the write alone does not do.
  // A plain session restore runs none of this, and its rows keep the scale they
  // were saved at.
  if (self.ratio === 1) {
    applyLaunchScale(self, init)
  }
}

export function doAfterAttach(self: LinearSyntenyViewModel) {
  // Serializing the firings is what makes this safe under a workspace tab being
  // shown + React Strict Mode double-invoke, which settle width in steps:
  // without it a second run's setViews() detaches the first run's view models,
  // and the first's `when(() => view.initialized)` then throws on the dead node
  // and gets reported as a view error.
  installInitAutorun(self, {
    name: 'LinearSyntenyViewInit',
    ready: () => !!self.width,
    // buildViews awaits every assembly before it calls setViews, so rows exist
    // only once the view is genuinely up. That makes it the fatal step: a
    // failure before it (assembly missing, network blip) leaves nothing on
    // screen and keeps `init` for a reload retry, while anything after is one
    // sub-step's problem and must not discard the rows that loaded fine.
    materialized: () => self.views.length > 0,
    apply: (init, ctx) => applyInit(self, init, ctx),
  })
  installAutoFadeLatch(self)
}
