import {
  getSession,
  launchOrReplaceView,
  viewAssemblyNameFor,
} from '@jbrowse/core/util'
import { getIdentifier } from '@jbrowse/mobx-state-tree'

import { buildReadVsRefSpec } from './buildReadVsRefSpec.ts'

import type { ReadVsRefLaunchArgs } from '@jbrowse/plugin-alignments'

// The session/MST half of "Linear read vs ref": everything the pure spec
// builder can't do. Thrown errors propagate to the shared dialog, which shows
// them in place rather than closing.
export async function launchLinearReadVsRef({
  primaryFeature,
  windowSize,
  track,
  replacing,
}: ReadVsRefLaunchArgs) {
  const session = getSession(track)
  const assemblyName = viewAssemblyNameFor(track)
  if (!assemblyName) {
    throw new Error('the view shows no assembly')
  }
  const assembly = await session.assemblyManager.requireAssembly(assemblyName)
  const sequenceTrackId = getIdentifier(assembly.configuration.sequence)
  if (!sequenceTrackId) {
    throw new Error('assembly has no reference sequence track')
  }

  const { temporaryAssembly, viewSpec } = buildReadVsRefSpec({
    primaryFeature,
    windowSize,
    trackAssembly: assembly.name,
    getCanonicalRefName: assembly.getCanonicalRefName2,
    sequenceTrackConf: { trackId: sequenceTrackId },
    now: () => Date.now(),
    rand: () => Math.random(),
  })

  session.addTemporaryAssembly?.(temporaryAssembly)
  await launchOrReplaceView({
    session,
    typeName: 'LinearSyntenyView',
    initialState: viewSpec,
    replacing,
  })
}
