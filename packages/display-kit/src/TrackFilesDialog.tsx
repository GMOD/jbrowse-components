import { useState } from 'react'

import { FileSelector } from '@jbrowse/core/ui'
import Dialog from '@jbrowse/core/ui/Dialog'
import { isFileLocation } from '@jbrowse/core/util'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { Button, DialogActions, DialogContent } from '@mui/material'
import { observer } from 'mobx-react'

import type { FileLocationSlot } from '@jbrowse/core/configuration'
import type { FileLocation } from '@jbrowse/core/util'

const useStyles = makeStyles()(theme => ({
  files: {
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(2),
  },
}))

/**
 * The error bar's file fix: each file location of a failing track's adapter,
 * written back on Save as the settings form writes it. "Track settings..."
 * opens that form for anything else.
 */
const TrackFilesDialog = observer(function TrackFilesDialog({
  trackName,
  slots,
  onSave,
  onTrackSettings,
  handleClose,
}: {
  trackName: string
  slots: FileLocationSlot[]
  onSave: () => void
  onTrackSettings: () => void
  handleClose: () => void
}) {
  const { classes } = useStyles()
  const [edits, setEdits] = useState<Record<string, FileLocation>>({})
  const changed = Object.keys(edits).length > 0
  return (
    <Dialog
      open
      maxWidth="md"
      fullWidth
      title={`Files of ${trackName}`}
      data-testid="track_files_dialog"
      onClose={handleClose}
    >
      <form
        onSubmit={event => {
          event.preventDefault()
          if (changed) {
            for (const { path, slot } of slots) {
              const edit = edits[path.join('.')]
              if (edit) {
                slot.set(edit)
              }
            }
            onSave()
            handleClose()
          }
        }}
      >
        <DialogContent>
          <div className={classes.files}>
            {slots.map(({ path, label, slot }) => {
              const key = path.join('.')
              const stored = isFileLocation(slot.value) ? slot.value : undefined
              return (
                <div key={key}>
                  <FileSelector
                    name={label}
                    location={edits[key] ?? stored}
                    setLocation={location => {
                      setEdits(prev => ({ ...prev, [key]: location }))
                    }}
                    rootModel={slot.pluginManager.rootModel}
                  />
                </div>
              )
            })}
          </div>
        </DialogContent>
        <DialogActions>
          <Button
            sx={{ mr: 'auto' }}
            onClick={() => {
              onTrackSettings()
              handleClose()
            }}
          >
            Track settings...
          </Button>
          <Button onClick={handleClose}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={!changed}>
            Save
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
})

export default TrackFilesDialog
