import { useState } from 'react'

import {
  pluginDescriptionString,
  pluginUrl,
  resolvedPluginUrl,
} from '@jbrowse/core/pluginDefinitions'
import { ConfirmDialog, LabeledCheckbox } from '@jbrowse/core/ui'
import { Alert, Button } from '@mui/material'
import { observer } from 'mobx-react'

import type { PluginDefinition } from '@jbrowse/core/pluginDefinitions'

const text = {
  config: {
    intro:
      'This link contains a cross origin config that has the following unknown plugins:',
    trust: 'Please ensure you trust the source of this link.',
    details:
      'Config files can load arbitrary javascript files via plugins. For security purposes, we display this message when a cross-origin config is detected to be loading plugins that are not in our plugin store',
    cancelText: 'Open without this config',
  },
  reload: {
    intro: "The server's config asks to load these plugins:",
    trust: 'Load them only if you trust that server.',
    details:
      'Plugins run javascript in this page. JBrowse asks before loading one that is not from our plugin store',
    cancelText: 'Continue without them',
  },
  session: {
    intro:
      'This link contains a session that has the following unknown plugins:',
    trust: 'Please ensure you trust the source of this session.',
    details:
      'Sessions can load arbitrary javascript files via session plugins. For security purposes, we display this message when sessions contain plugins that are not from our plugin store',
    cancelText: 'Open the default session',
  },
  own: {
    intro: 'This session lists plugins that are not loaded yet:',
    trust: 'Load them only if you trust where this session came from.',
    details:
      'Session plugins run javascript in this page. JBrowse asks before loading one that is not from our plugin store',
    cancelText: 'Continue without them',
  },
}

const storeUnreachableNote =
  'The plugin store could not be reached, so JBrowse could not check whether these plugins are listed there.'

const PluginWarningDialog = observer(function PluginWarningDialog({
  kind,
  onConfirm,
  onCancel,
  reason,
  storeUnreachable,
}: {
  kind: keyof typeof text
  onConfirm: (remember: boolean) => void
  onCancel: () => void
  reason: PluginDefinition[]
  storeUnreachable: boolean
}) {
  const [show, setShow] = useState(false)
  const [remember, setRemember] = useState(true)
  const { intro, trust, details, cancelText } = text[kind]
  return (
    <ConfirmDialog
      open
      maxWidth="xl"
      title="Warning"
      submitText="Yes, I trust it"
      cancelText={cancelText}
      onCancel={() => {
        onCancel()
      }}
      onSubmit={() => {
        onConfirm(remember)
      }}
    >
      <Alert severity="warning" style={{ width: 800 }}>
        {intro}
        <ul>
          {reason.map((r, index) => {
            const url = resolvedPluginUrl(r) ?? pluginUrl(r)
            return (
              // eslint-disable-next-line @eslint-react/no-array-index-key -- a session can list one plugin twice, and the list never reorders
              <li key={`${index}-${url}`}>
                {url} ({pluginDescriptionString(r)})
              </li>
            )
          })}
        </ul>
        {storeUnreachable ? <div>{storeUnreachableNote}</div> : null}
        {trust}{' '}
        <Button
          variant="contained"
          type="button"
          size="small"
          onClick={() => {
            setShow(s => !s)
          }}
        >
          {show ? 'Hide details' : 'Why am I seeing this?'}
        </Button>
        {show ? <div>{details}</div> : null}
      </Alert>
      <LabeledCheckbox
        checked={remember}
        onChange={val => {
          setRemember(val)
        }}
        label="Remember on this site"
      />
    </ConfirmDialog>
  )
})

export default PluginWarningDialog
