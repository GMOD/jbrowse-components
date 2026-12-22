import { SubmitForm } from '@jbrowse/core/ui'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { observer } from 'mobx-react'

import type { ReactNode } from 'react'

const useStyles = makeStyles()({
  dialogContent: {
    width: '34em',
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
  },
})

const SearchPanelForm = observer(function SearchPanelForm({
  onSubmit,
  handleClose,
  submitDisabled,
  submitText,
  actions,
  children,
}: {
  onSubmit: () => void
  handleClose: () => void
  submitDisabled: boolean
  submitText?: string
  actions?: ReactNode
  children: ReactNode
}) {
  const { classes } = useStyles()
  return (
    <SubmitForm
      contentClassName={classes.dialogContent}
      onSubmit={onSubmit}
      onCancel={handleClose}
      submitDisabled={submitDisabled}
      submitText={submitText}
      actions={actions}
    >
      {children}
    </SubmitForm>
  )
})

export default SearchPanelForm
