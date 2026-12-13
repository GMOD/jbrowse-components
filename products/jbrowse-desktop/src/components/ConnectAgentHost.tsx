import { Suspense, useEffect, useState } from 'react'

import { ConnectAgentDialog } from '@jbrowse/app-core'
import { observer } from 'mobx-react'

import { invokeIpc } from '../ipc.ts'
import { useIpc } from '../useIpc.ts'
import { desktopAgentRoutes } from './desktopAgentRoutes.ts'

import type { ConnectAgentSetup } from '../../electron/ipc/channelTypes.ts'

const ConnectAgentHost = observer(function ConnectAgentHost() {
  const [setup, setSetup] = useState<ConnectAgentSetup>()
  useIpc('connectAgentSetup', s => {
    setSetup(s)
  })
  useEffect(() => {
    invokeIpc('takeHeldConnectAgent')
      .then(held => {
        if (held) {
          setSetup(held)
        }
      })
      .catch(console.error)
  }, [])
  return setup ? (
    <Suspense fallback={null}>
      <ConnectAgentDialog
        routes={desktopAgentRoutes(setup)}
        onClose={() => {
          setSetup(undefined)
        }}
      />
    </Suspense>
  ) : null
})

export default ConnectAgentHost
