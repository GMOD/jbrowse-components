import {
  addTracksFromWidget,
  getEnv,
  getSession,
  isSessionWithPublishTrackConf,
} from '@jbrowse/core/util'

import { checkPastedTracks } from './checkPastedTracks.ts'
import { parseTrackConfigs } from './parseTrackConfigs.ts'

import type { PastedTrackConf } from './parseTrackConfigs.ts'
import type { AddTrackWorkflowModel } from '@jbrowse/core/util'

// The check is advice, so one that cannot run adds the tracks: its chunk did not
// load, or the page's content security policy refuses the eval ajv compiles with
async function problemsIn(
  model: AddTrackWorkflowModel,
  confs: PastedTrackConf[],
) {
  try {
    return await checkPastedTracks({
      confs,
      session: getSession(model),
      pluginManager: getEnv(model).pluginManager,
    })
  } catch (e) {
    console.warn('Could not check the pasted config', e)
    return []
  }
}

/**
 * Adds the pasted tracks, or returns what is wrong with them and adds nothing.
 * `addAnyway` skips that check, and `signal` cancels the add during it.
 */
export async function doPasteConfigSubmit({
  model,
  jsonText,
  addAnyway = false,
  signal,
}: {
  model: AddTrackWorkflowModel
  jsonText: string
  addAnyway?: boolean
  signal?: AbortSignal
}) {
  const session = getSession(model)
  const confs = parseTrackConfigs(jsonText)
  if (!isSessionWithPublishTrackConf(session)) {
    throw new Error("Can't add tracks to this session")
  }
  // publishTrackConf silently returns the existing track on a trackId
  // collision, so a pasted config reusing an id would be a confusing no-op
  const existing = confs.find(conf => session.getTrackById(conf.trackId))
  if (existing) {
    throw new Error(
      `A track with trackId "${existing.trackId}" already exists; change the trackId or remove the existing track`,
    )
  }
  const problems = addAnyway ? [] : await problemsIn(model, confs)
  if (problems.length === 0 && !signal?.aborted) {
    await addTracksFromWidget({ model, session, confs }).shown
  }
  return problems
}
