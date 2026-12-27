import {
  getConf,
  mergeFormatCallbacks,
  partitionAdvanced,
  readConfObject,
} from '@jbrowse/core/configuration'

import type { TrackConfigModel } from '@jbrowse/core/pluggableElementTypes/models'
import type { AbstractSessionModel } from '@jbrowse/core/util'

/** About's two cards and `hideUris` (`formatAbout.uris.show` off), plus the raw `conf` Copy config copies. */
export function getAboutDialogConfig({
  config,
  session,
}: {
  config: TrackConfigModel
  session: AbstractSessionModel
}) {
  const conf: Record<string, unknown> = readConfObject(config)
  const edits = mergeFormatCallbacks(
    getConf(session, ['formatAbout', 'config'], { config: conf }),
    readConfObject(config, ['formatAbout', 'config'], { config: conf }),
  )
  const split = partitionAdvanced(config, conf)
  const shown: { metadata?: Record<string, unknown>; [key: string]: unknown } =
    { ...split.rest, ...edits }
  const advanced = Object.fromEntries(
    Object.entries(split.advanced).filter(([key]) => !(key in edits)),
  )
  return {
    conf,
    config: shown,
    advanced,
    hideUris: !(
      getConf(session, ['formatAbout', 'uris', 'show']) &&
      readConfObject(config, ['formatAbout', 'uris', 'show'])
    ),
  }
}
