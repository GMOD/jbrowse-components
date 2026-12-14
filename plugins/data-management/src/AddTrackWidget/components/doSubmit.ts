import {
  addTrackFromWidget,
  getSession,
  isElectron,
  isSupportedIndexingAdapter,
  namesTemporaryAssembly,
} from '@jbrowse/core/util'
import { getRoot } from '@jbrowse/mobx-state-tree'

import { defaultIndexingConf } from './util.ts'

import type { AddTrackModel, IndexingAttr } from '../model.ts'

// structural, because the desktop root model this reaches is in a product the
// plugin can't import. Spelled out rather than `unknown`: it typed the
// assemblies array as `(string | undefined)[]`, which the indexer would have
// written into a textSearch.adapter conf no search could ever match
interface RootWithJobsManager {
  jobsManager: {
    queueJob: (
      job: IndexingAttr & {
        trackId: string
        label: string
        assemblies: string[]
      },
    ) => void
  }
}

function doTextIndexTrack({
  trackId,
  name,
  model,
  assembly,
  attr,
}: {
  trackId: string
  name: string
  model: AddTrackModel
  assembly: string
  attr: IndexingAttr
}) {
  getRoot<RootWithJobsManager>(model).jobsManager.queueJob({
    ...attr,
    trackId,
    label: name,
    assemblies: [assembly],
  })
}

export function doSubmit({ model }: { model: AddTrackModel }) {
  const { textIndexTrack, trackAdapter } = model
  const session = getSession(model)
  const timestamp = Date.now()
  const trackConfig = model.getTrackConfig(timestamp)

  if (!trackConfig || !trackAdapter) {
    throw new Error(
      'Failed to add track.\nThe configuration of this file is not currently supported.',
    )
  }

  // read before the add, which clears the form on success
  const assembly = model.assembly
  const attr = model.textIndexingConf ?? defaultIndexingConf
  // Never for a track on an assembly the view synthesized: `addTrackFromWidget`
  // opens that one inline on the track rather than adding it to any list, so an
  // indexing job would name a trackId the config does not hold, and the index
  // would outlive the track it was built for by the width of the session.
  // `assembly !== undefined` is already implied by trackConfig existing —
  // getTrackConfig returns undefined without a resolvable assembly — but stated
  // here it is what narrows `assembly` for doTextIndexTrack
  const wantsIndex =
    isElectron &&
    textIndexTrack &&
    assembly !== undefined &&
    isSupportedIndexingAdapter(trackAdapter.type) &&
    !namesTemporaryAssembly(session, trackConfig)

  if (addTrackFromWidget({ model, session, conf: trackConfig }) && wantsIndex) {
    doTextIndexTrack({
      model,
      trackId: trackConfig.trackId,
      name: trackConfig.name,
      assembly,
      attr,
    })
  }
}
