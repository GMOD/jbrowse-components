import { Suspense } from 'react'

import { EmptySourceTypeProvider, LoadingEllipses } from '@jbrowse/core/ui'
import { ConfigurationEditor } from '@jbrowse/plugin-config'
import { observer } from 'mobx-react'

import type { AnyConfigurationModel } from '@jbrowse/core/configuration'
import type { ConnectionType } from '@jbrowse/core/pluggableElementTypes'

// a custom configEditorComponent can derive the session from its MST `model`
// via getSession, so no session prop is plumbed through here
const ConfigureConnection = observer(function ConfigureConnection({
  connectionType,
  model,
}: {
  connectionType: ConnectionType
  model: AnyConfigurationModel
}) {
  const ConfigEditorComponent =
    connectionType.configEditorComponent ?? ConfigurationEditor

  return (
    // a connection's location is almost always a url (a hub.txt, a data
    // directory), and the add widget starts it empty
    <EmptySourceTypeProvider value="url">
      <Suspense fallback={<LoadingEllipses />}>
        <ConfigEditorComponent model={{ target: model }} />
      </Suspense>
    </EmptySourceTypeProvider>
  )
})

export default ConfigureConnection
