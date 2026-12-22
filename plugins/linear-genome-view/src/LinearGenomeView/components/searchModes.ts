import { getSession, isSessionWithAddSessionTrack } from '@jbrowse/core/util'

export interface SequenceSearchModel {
  assemblyNames: string[]
  launchTrack: (trackId: string) => Promise<unknown>
}

export interface SequenceSearchModeProps {
  model: SequenceSearchModel
  handleClose: () => void
}

export function addReferenceScanTrack(
  model: SequenceSearchModel,
  args: { trackId: string; name: string; adapter: Record<string, unknown> },
) {
  const session = getSession(model)
  const assemblyName = model.assemblyNames[0]!
  if (isSessionWithAddSessionTrack(session)) {
    session.addSessionTrackConf({
      trackId: args.trackId,
      name: args.name,
      assemblyNames: [assemblyName],
      type: 'FeatureTrack',
      adapter: args.adapter,
    })
    void model.launchTrack(args.trackId)
  } else {
    session.notify('This session does not support adding tracks', 'warning')
  }
}
