import { observer } from 'mobx-react'

import factoryReset from '../factoryReset.ts'
import { rememberPlugins } from '../trustedPlugins.ts'
import PluginWarningDialog from './PluginWarningDialog.tsx'

import type { SessionLoaderModel } from '../SessionLoader.ts'
import type { SessionTriagedInfo } from '../types.ts'

const SessionTriaged = observer(function SessionTriaged({
  sessionTriaged,
  loader,
}: {
  loader: SessionLoaderModel
  sessionTriaged: SessionTriagedInfo
}) {
  const { origin, reason } = sessionTriaged
  return (
    <PluginWarningDialog
      kind={origin}
      reason={reason}
      storeUnreachable={
        sessionTriaged.origin !== 'config' && sessionTriaged.storeUnreachable
      }
      onConfirm={async remember => {
        if (remember) {
          rememberPlugins(reason)
        }
        await (sessionTriaged.origin === 'config'
          ? loader.applyTriagedConfig(sessionTriaged.snap)
          : loader.acceptTriagedSession(sessionTriaged.snap))
      }}
      onCancel={async () => {
        if (sessionTriaged.origin === 'config') {
          // factoryReset() navigates the page away, so there's nothing to clear
          factoryReset()
        } else {
          await loader.declineTriagedSession(sessionTriaged.snap, reason)
        }
      }}
    />
  )
})

export default SessionTriaged
