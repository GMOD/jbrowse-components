import { getConf } from '@jbrowse/core/configuration'
import { getEnv, getSession } from '@jbrowse/core/util'
import { isAlive } from '@jbrowse/mobx-state-tree'

import { fetchJb1 } from './jb1ConfigLoad.ts'
import { convertTrackConfig } from './jb1ToJb2.ts'

import type { JBrowse1ConnectionConfigModel } from './configSchema.ts'
import type { ConnectionDoConnectArg } from '@jbrowse/core/pluggableElementTypes/models'

export async function doConnect(
  self: ConnectionDoConnectArg<JBrowse1ConnectionConfigModel>,
) {
  const { pluginManager } = getEnv(self)
  const assemblyName = getConf(self, 'assemblyNames')[0]
  if (!assemblyName) {
    throw new Error('assembly name required for JBrowse 1 connection')
  }
  const { dataDir, tracks, unreadIncludes } = await fetchJb1(
    getConf(self, 'dataDirLocation'),
    pluginManager,
  )
  if (isAlive(self)) {
    // a JBrowse 1 sequence store describes the assembly, which the connection
    // is given rather than supplying. Its ReferenceSequenceTrack schema
    // declares neither assemblyNames nor category, so passing one through would
    // stamp two slots JBrowse ignores onto a second copy of a sequence the
    // assembly already has
    self.addTrackConfs(
      tracks
        .map(track => convertTrackConfig(track, dataDir))
        .filter(conf => conf.type !== 'ReferenceSequenceTrack')
        .map(conf => ({ ...conf, assemblyNames: [assemblyName] })),
    )
    if (unreadIncludes.length) {
      for (const { error } of unreadIncludes) {
        console.error(error)
      }
      getSession(self).notify(
        `${getConf(self, 'name')}: could not read these included files: ${unreadIncludes.map(({ path }) => path).join(', ')}`,
        'warning',
      )
    }
  }
}
