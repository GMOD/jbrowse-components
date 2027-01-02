import { useRef, useState } from 'react'

import { ErrorMessage } from '@jbrowse/core/ui'
import ConfirmDialog from '@jbrowse/core/ui/ConfirmDialog'
import { DialogContentText, TextField } from '@mui/material'
import { observer } from 'mobx-react'

import { useIpcAction } from './StartScreen/dialogs/useIpcAction.ts'

// Opens a JBrowse Web link as a Desktop session: a figure link carrying a
// `&session=spec-…`, the `&assembly=`/`&loc=` URL shorthand, or a link that
// hands over a whole session (`share-`/`encoded-`/`json-`). Each names a config
// and describes a session, which is everything Desktop needs to load it itself.
// Anything else — an unreachable config, a `local-` session only the browser
// that made it holds — surfaces as the dialog's own error rather than a
// half-built session. Cancel while the link loads stops it from opening.
const OpenLinkDialog = observer(function OpenLinkDialog({
  onSubmit,
  onClose,
}: {
  onSubmit: (link: string, signal: AbortSignal) => Promise<void>
  onClose: () => void
}) {
  const [link, setLink] = useState('')
  const canceled = useRef<AbortController>(undefined)
  const {
    error,
    pending,
    onSubmit: submit,
  } = useIpcAction(async () => {
    canceled.current = new AbortController()
    await onSubmit(link, canceled.current.signal)
  }, onClose)
  return (
    <ConfirmDialog
      open
      maxWidth="sm"
      fullWidth
      title="Open JBrowse Web link"
      submitText={pending ? 'Opening...' : 'OK'}
      submitDisabled={pending || !link.trim()}
      onSubmit={submit}
      onCancel={() => {
        canceled.current?.abort()
        onClose()
      }}
    >
      <DialogContentText>
        Paste a JBrowse Web link — for example the "Open in JBrowse Web" link in
        a documentation figure's "Open or rebuild this view" dialog, or any
        jbrowse.org URL with an "&assembly=" in it. Its genome, tracks, and
        location open here as a new session.
      </DialogContentText>
      <TextField
        autoFocus
        fullWidth
        multiline
        maxRows={4}
        variant="outlined"
        margin="dense"
        placeholder="https://jbrowse.org/code/jb2/latest/?config=…&session=spec-…"
        value={link}
        onChange={event => {
          setLink(event.target.value)
        }}
      />
      {error ? <ErrorMessage error={error} /> : null}
    </ConfirmDialog>
  )
})

export default OpenLinkDialog
