import { useState } from 'react'

import { SubmitDialog } from '@jbrowse/core/ui'
import { TextField } from '@mui/material'
import { observer } from 'mobx-react'

import { CredentialDestination } from '../CredentialDestination.tsx'

export const ExternalTokenEntryForm = observer(function ExternalTokenEntryForm({
  accountName,
  domains,
  handleClose,
}: {
  accountName: string
  domains: string[]
  handleClose: (token?: string) => void
}) {
  const [token, setToken] = useState('')

  return (
    <SubmitDialog
      open
      maxWidth="xl"
      data-testid="externalToken-form"
      titleNode={`Enter token for ${accountName}`}
      submitText="Add"
      submitDisabled={!token}
      onCancel={() => {
        handleClose()
      }}
      onSubmit={() => {
        handleClose(token)
      }}
    >
      <CredentialDestination domains={domains} />
      <TextField
        required
        label="Enter Token"
        variant="outlined"
        onChange={event => {
          setToken(event.target.value)
        }}
        margin="dense"
        slotProps={{
          htmlInput: { 'data-testid': 'entry-externalToken' },
        }}
      />
    </SubmitDialog>
  )
})
