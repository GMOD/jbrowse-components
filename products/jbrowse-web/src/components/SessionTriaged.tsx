import { observer } from 'mobx-react'

import factoryReset from '../factoryReset.ts'
import { rememberPlugins } from '../trustedPlugins.ts'
import PluginWarningDialog from './PluginWarningDialog.tsx'

import type { BootPrompt } from '../SessionLoader.ts'
import type { PluginsQuestion } from '../loadBoot.ts'

const SessionTriaged = observer(function SessionTriaged({
  prompt,
}: {
  prompt: BootPrompt<PluginsQuestion>
}) {
  const { origin, reason, storeUnreachable, answer } = prompt
  return (
    <PluginWarningDialog
      kind={origin}
      reason={reason}
      storeUnreachable={storeUnreachable}
      onConfirm={remember => {
        if (remember) {
          rememberPlugins(reason)
        }
        answer(true)
      }}
      onCancel={() => {
        if (origin === 'config') {
          // navigates the page away
          factoryReset()
        } else {
          answer(false)
        }
      }}
    />
  )
})

export default SessionTriaged
