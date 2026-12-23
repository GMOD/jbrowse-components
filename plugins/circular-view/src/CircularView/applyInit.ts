import { getSession, resolveNamedRegions } from '@jbrowse/core/util'
import {
  isSameAssemblyName,
  normalizeTrackInit,
} from '@jbrowse/core/util/tracks'
import { preloadTrackDisplay } from '@jbrowse/synteny-core'

import type { AssemblyRegions, CircularViewCommands } from './types.ts'
import type { InitApplyContext } from '@jbrowse/core/util/installInitAutorun'
import type { AssemblyNameResolver } from '@jbrowse/core/util/tracks'
import type { Region } from '@jbrowse/core/util/types'
import type { LaunchInput } from '@jbrowse/core/util/withLaunchInput'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

// duck-typed so `applyInit` can live outside the factory
export interface CircularViewInitSelf extends IStateTreeNode {
  type: string
  setDisplayedRegions: (regions: Region[]) => void
  launchTrack: (
    trackId: string,
    options?: {
      trackSnapshot?: Record<string, unknown>
      settings?: Record<string, unknown>
    },
  ) => Promise<unknown>
  beginAutoDiagonalize: (requested: boolean) => void
  finishAutoDiagonalize: () => void
  autoDiagonalize: () => Promise<void>
  canDiagonalize: boolean
}

/**
 * The assemblies a launch blob draws, in the order it names them, each once
 * however many times or by however many aliases it is named.
 */
export function launchAssemblyNames(
  init: LaunchInput<CircularViewCommands>,
  assemblyManager: AssemblyNameResolver,
) {
  const names = init.assembly === undefined ? [] : [init.assembly].flat()
  return names.filter(
    (name, i) =>
      names.findIndex(n => isSameAssemblyName(n, name, assemblyManager)) === i,
  )
}

function isRefNameList(names: string[] | AssemblyRegions[]): names is string[] {
  return names.every(name => typeof name === 'string')
}

function namesForAssembly(
  names: CircularViewCommands['regions'],
  assemblyName: string,
  assemblyManager: AssemblyNameResolver,
) {
  return names === undefined || isRefNameList(names)
    ? names
    : names.find(entry =>
        isSameAssemblyName(entry.assembly, assemblyName, assemblyManager),
      )?.refNames
}

/**
 * Apply one launch blob: the regions the circle is drawn from, each assembly's
 * slices in the order it was named, then the tracks, then the reorder. A blob
 * that draws nothing throws, which `installInitAutorun` lands on the import
 * form's error banner.
 */
export async function applyInit(
  self: CircularViewInitSelf,
  init: LaunchInput<CircularViewCommands>,
  { superseded }: InitApplyContext,
) {
  const session = getSession(self)
  const drawn: Region[] = []
  const { assemblyManager } = session
  const assemblyNames = launchAssemblyNames(init, assemblyManager)
  for (const assemblyName of assemblyNames) {
    const assembly = assemblyManager.get(assemblyName)
    const regions = assembly?.regions
    if (!assembly || !regions) {
      continue
    }
    const names = namesForAssembly(init.regions, assemblyName, assemblyManager)
    // a list matching nothing in this assembly draws it whole, and warns;
    // `?.length` because `[]` is truthy
    const whole = assembly.wholeGenomeRegions
    const named = names?.length
      ? resolveNamedRegions({
          regions,
          names,
          assemblyName,
          getCanonicalRefName: assembly.getCanonicalRefName2,
          allRefNames: assembly.allRefNames,
          genome: whole,
          notify: message => {
            session.notify(message, 'warning')
          },
        })
      : whole
    drawn.push(...(named ?? whole))
  }
  if (!drawn.length) {
    throw new Error(`${assemblyNames.join(' and ')} has no regions to display`)
  }
  const twoGenomes = new Set(drawn.map(r => r.assemblyName)).size === 2
  const reorder = init.autoDiagonalize ?? twoGenomes
  // raised before any ribbon can paint; only the reorder lowers it
  self.beginAutoDiagonalize(reorder)
  self.setDisplayedRegions(drawn)
  for (const t of init.tracks ?? []) {
    const { trackId, trackSnapshot, displaySnapshot, modifiers } =
      normalizeTrackInit(t)
    if (modifiers.length) {
      session.notify(
        `"${trackId}" ${modifiers.join(' ')}: track options apply in a linear genome view, not a circular one`,
        'warning',
      )
    }
    const requested = displaySnapshot.type
    await preloadTrackDisplay(
      self,
      trackId,
      typeof requested === 'string' ? requested : undefined,
    )
    if (superseded()) {
      return
    }
    await self.launchTrack(trackId, {
      trackSnapshot,
      settings: displaySnapshot,
    })
  }
  if (superseded()) {
    return
  }
  // a default reorder with no ribbons to order by lowers the gate instead
  if (reorder && (init.autoDiagonalize || self.canDiagonalize)) {
    await self.autoDiagonalize()
  } else if (reorder) {
    self.finishAutoDiagonalize()
  }
}
