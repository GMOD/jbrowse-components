import {
  getNotificationSink,
  getSession,
  isSessionModelWithWidgets,
  resolveNamedRegions,
  SearchResultsNotFoundError,
} from '@jbrowse/core/util'
import { installInitAutorun } from '@jbrowse/core/util/installInitAutorun'
import {
  normalizeTrackInit,
  warmOpenTracksGeneric,
  warmTrackDisplayGeneric,
} from '@jbrowse/core/util/tracks'
import { installCoarseBlocks } from '@jbrowse/display-kit/coarseBlocks'
import { requestedDisplayType } from '@jbrowse/launch-args/displayAlias'
import { isAlive } from '@jbrowse/mobx-state-tree'
import { namedAutorun } from '@jbrowse/render-core/namedReactions'
import { untracked, when } from 'mobx'

import { readHighlight } from './util.ts'

import type { LinearGenomeViewModel } from './model.ts'
import type { InitState } from './types.ts'
import type { AssemblyHost, NotificationSink } from '@jbrowse/core/util'
import type { InitApplyContext } from '@jbrowse/core/util/installInitAutorun'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

// hand-authored JSON writes a lone entry bare, and a string would be iterated per letter
function asArray<T>(arg: T[] | T | undefined) {
  return arg === undefined ? [] : Array.isArray(arg) ? arg : [arg]
}

// open the drawer before navigating, so the region is computed at the narrowed width
async function openTracklist(
  self: LinearGenomeViewModel,
  session: IStateTreeNode & NotificationSink,
  superseded: () => boolean,
) {
  // activateTrackSelector throws without widget support, which would abort init
  if (isSessionModelWithWidgets(session)) {
    const drawerVisible = () =>
      'drawerVisible' in session && session.drawerVisible === true
    const drawerWasVisible = drawerVisible()
    const widthBefore = self.volatileWidth
    self.activateTrackSelector()
    if (!drawerWasVisible && drawerVisible()) {
      // bounded: not every layout shrinks the view, and a re-launch must not wait on it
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

function showNamedRegions(
  self: LinearGenomeViewModel,
  session: AssemblyHost & NotificationSink,
  assemblyName: string,
  names: string[],
) {
  const assembly = session.assemblyManager.get(assemblyName)
  const all = assembly?.regions
  if (all) {
    // on no match, keep an existing navigation rather than showing the whole genome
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
      self.showRegions(regions)
    } else if (!self.hasDisplayedRegions) {
      self.showAllRegionsInAssembly(assemblyName)
    }
  }
}

function reportInitNavError(session: NotificationSink, e: unknown) {
  console.error(e)
  if (e instanceof SearchResultsNotFoundError) {
    session.notify(e.message, 'warning')
  } else {
    session.notifyError(`${e}`, e)
  }
}

export async function navToInitLoc(
  view: Pick<LinearGenomeViewModel, 'navToLocString' | 'searchPicker'>,
  session: NotificationSink,
  init: Pick<InitState, 'assembly' | 'grow' | 'showHitTrack' | 'tracks'> & {
    loc: string
  },
) {
  try {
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
    // `?.length`: an empty array is truthy
    showNamedRegions(self, session, init.assembly, init.regions)
  } else if (!self.hasDisplayedRegions) {
    self.showAllRegionsInAssembly(init.assembly)
  }
}

export async function showInitTracks(
  self: LinearGenomeViewModel,
  init: Pick<InitState, 'tracks'>,
  superseded: () => boolean,
) {
  const tracks = asArray(init.tracks)
  if (tracks.length) {
    // lazy, to keep the modifier and slot tables out of first load
    const { launchTrackInit } = await import('../TrackModifiers/index.ts')
    const { scalebarOnly } = self
    let expected = self.tracks.length
    for (const t of tracks) {
      if (superseded()) {
        break
      }
      expected++
      await launchTrackInit(self, t)
    }
    if (isAlive(self) && scalebarOnly && self.tracks.length <= expected) {
      self.setScalebarOnly(true)
    }
  }
}

export function applyInitHighlights(
  self: LinearGenomeViewModel,
  init: Pick<InitState, 'highlight' | 'assembly'>,
  sink: NotificationSink,
) {
  for (const h of asArray(init.highlight)) {
    // parseLocString throws; one bad entry must not take out the rest
    try {
      const highlight = readHighlight(self, h, init.assembly)
      if (highlight) {
        getSession(self).addHighlight(highlight)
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
  const init = pending.assembly
    ? pending
    : { ...pending, assembly: self.launchAssemblyName ?? pending.assembly }
  if (init.tracklist) {
    await openTracklist(self, session, superseded)
  }
  // `superseded` after each await, not isAlive: a newer launch also makes this one stale
  if (superseded()) {
    return
  }
  await navigateInit(self, session, init)
  if (superseded()) {
    return
  }
  await showInitTracks(self, init, superseded)
  if (superseded()) {
    return
  }
  if (init.nav !== undefined) {
    self.setShowHeader(!!init.nav)
  }
  applyInitHighlights(self, init, getNotificationSink(self))
}

function setupInitWarmup(self: LinearGenomeViewModel) {
  namedAutorun(
    self,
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
          const { trackId, displaySnapshot, modifiers } = normalizeTrackInit(t)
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
  )
}

export function setupInitAutorun(self: LinearGenomeViewModel) {
  installInitAutorun(self, {
    name: 'LGVInit',
    // clearing `init` before navigation would flash the import form
    ready: () => self.initialized,
    materialized: () => true,
    apply: (init, ctx) => applyInit(self, init, ctx),
  })
}

export function doAfterAttach(self: LinearGenomeViewModel) {
  // past the synchronous session load, which drops the tracks it cannot build;
  // a view measured by then is already fetching, which boots the workers
  queueMicrotask(() => {
    if (isAlive(self) && !self.minimized && self.volatileWidth === undefined) {
      warmOpenTracksGeneric(self)
    }
  })
  // a step undone to can predate the first measure
  namedAutorun(
    self,
    function adoptWindowAutorun() {
      if (self.volatileWidth !== undefined && self.windowWidthBp <= 0) {
        self.adoptWindow()
        self.settleCoarseBlocks()
      }
    },
    { name: 'LGVAdoptWindow' },
  )
  setupInitWarmup(self)
  setupInitAutorun(self)
  installCoarseBlocks(self, 'LGVCoarseDynamicBlocks')
}
