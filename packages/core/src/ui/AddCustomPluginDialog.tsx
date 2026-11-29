import { useState } from 'react'

import { DialogContentText, TextField } from '@mui/material'
import { observer } from 'mobx-react'

import { makeStyles } from '../util/tss-react/index.ts'
import MoreOptionsButton from './MoreOptionsButton.tsx'
import SubmitDialog from './SubmitDialog.tsx'

import type { PluginDefinition } from '../pluginDefinitions.ts'

const useStyles = makeStyles()({
  dialogContent: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
})

/**
 * The "add a plugin by url" form, shared by every place a plugin can be
 * installed from outside the store — the in-session plugin store widget and
 * Desktop's global plugins dialog — so both mint the same definition shapes
 * from the same fields.
 *
 * `onAdd` returns false to reject the definition and keep the dialog open (the
 * plugin store rejects a plugin already installed).
 */
const AddCustomPluginDialog = observer(function AddCustomPluginDialog({
  onClose,
  onAdd,
}: {
  onClose: () => void
  onAdd: (definition: PluginDefinition) => boolean
}) {
  const { classes } = useStyles()
  const [umdPluginName, setUMDPluginName] = useState('')
  const [umdPluginUrl, setUMDPluginUrl] = useState('')
  const [esmPluginUrl, setESMPluginUrl] = useState('')
  const [advancedOptionsOpen, setAdvancedOptionsOpen] = useState(false)
  const ready = Boolean((umdPluginName && umdPluginUrl) || esmPluginUrl)

  return (
    <SubmitDialog
      open
      maxWidth="sm"
      fullWidth
      title="Add custom plugin"
      submitDisabled={!ready}
      onCancel={onClose}
      onSubmit={() => {
        const definition =
          umdPluginName && umdPluginUrl
            ? { name: umdPluginName, umdUrl: umdPluginUrl }
            : { esmUrl: esmPluginUrl }
        if (onAdd(definition)) {
          onClose()
        }
      }}
    >
      <div className={classes.dialogContent}>
        <DialogContentText>
          Enter the name of the plugin and its URL. The name should match what
          is defined in the plugin&apos;s build.
        </DialogContentText>
        <TextField
          label="Plugin name"
          variant="outlined"
          fullWidth
          margin="dense"
          value={umdPluginName}
          onChange={event => {
            setUMDPluginName(event.target.value)
          }}
        />
        <TextField
          label="Plugin URL"
          data-testid="custom-plugin-url"
          variant="outlined"
          fullWidth
          margin="dense"
          value={umdPluginUrl}
          onChange={event => {
            setUMDPluginUrl(event.target.value)
          }}
        />
        <MoreOptionsButton
          open={advancedOptionsOpen}
          setOpen={setAdvancedOptionsOpen}
        />
        {advancedOptionsOpen ? (
          <>
            <DialogContentText>
              The above fields assume that the plugin is built in UMD format.
              For an ESM build, enter its URL here instead; it carries its own
              name, so the fields above stay empty.
            </DialogContentText>
            <TextField
              label="ESM build URL"
              data-testid="custom-plugin-esm-url"
              variant="outlined"
              fullWidth
              margin="dense"
              value={esmPluginUrl}
              onChange={event => {
                setESMPluginUrl(event.target.value)
              }}
            />
          </>
        ) : null}
      </div>
    </SubmitDialog>
  )
})

export default AddCustomPluginDialog
