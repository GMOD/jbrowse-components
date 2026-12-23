import { useState } from 'react'

import { configReferenceUrl } from '@jbrowse/core/configuration'
import { ExternalLink, FileSelector } from '@jbrowse/core/ui'
import { isFileLocation } from '@jbrowse/core/util'
import { deepEqual } from '@jbrowse/core/util/deepEqual'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import AddIcon from '@mui/icons-material/Add'
import { Button } from '@mui/material'
import { runInAction } from 'mobx'
import { observer } from 'mobx-react'

import ResetButton from './ResetButton.tsx'

import type {
  AnyConfigurationModel,
  FileLocationSlot,
} from '@jbrowse/core/configuration'
import type { FileLocation } from '@jbrowse/core/util'

const useStyles = makeStyles()(theme => ({
  files: {
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(2),
  },
  row: {
    display: 'flex',
    alignItems: 'flex-end',
  },
  field: {
    flex: 1,
    minWidth: 0,
  },
  buttons: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: theme.spacing(1),
  },
}))

function focusField(row: HTMLElement | null) {
  row?.querySelector('input')?.focus()
}

/**
 * A track's files. An edit waits for Apply, so a URL is not fetched as it is
 * typed and a data file and its index change together. An optional file the
 * track does not have is a button.
 */
const TrackFiles = observer(function TrackFiles({
  adapter,
  files,
}: {
  adapter: AnyConfigurationModel
  files: FileLocationSlot[]
}) {
  const { classes } = useStyles()
  const [drafts, setDrafts] = useState<
    Record<string, FileLocation | undefined>
  >({})
  const [added, setAdded] = useState<string[]>([])
  const rows = files.map(({ path, slot, ...rest }) => {
    const key = path.join('.')
    const stored = isFileLocation(slot.value) ? slot.value : undefined
    const location = key in drafts ? drafts[key] : stored
    const optional = slot.type === 'maybeFileLocation'
    return {
      ...rest,
      key,
      slot,
      location,
      // only an adapter's own slot has an anchor on its reference page
      helpHref:
        optional && path.length === 1
          ? `${configReferenceUrl(adapter)}#slot-${key.toLowerCase()}`
          : undefined,
      changed: !deepEqual(location, stored),
      hidden: optional && stored === undefined && !added.includes(key),
    }
  })
  const unset = rows.filter(row => row.hidden)
  const changed = rows.filter(row => row.changed)
  const clear = () => {
    setDrafts({})
    setAdded([])
  }

  return (
    <form
      className={classes.files}
      onSubmit={event => {
        event.preventDefault()
        // one step, so nothing sees a new data file with the old index
        runInAction(() => {
          for (const { location, slot } of changed) {
            slot.set(location)
          }
        })
        clear()
      }}
    >
      {rows
        .filter(row => !row.hidden)
        .map(({ key, label, slot, location, helpHref }) => (
          <div key={key} ref={added.includes(key) ? focusField : undefined}>
            <div className={classes.row}>
              <div className={classes.field}>
                <FileSelector
                  inline
                  name={label}
                  location={location}
                  setLocation={value => {
                    setDrafts(prev => ({ ...prev, [key]: value }))
                  }}
                  rootModel={slot.pluginManager.rootModel}
                />
              </div>
              <ResetButton
                slot={slot}
                onReset={value => {
                  slot.set(value)
                  setDrafts(({ [key]: _dropped, ...rest }) => rest)
                }}
              />
            </div>
            {helpHref ? (
              <ExternalLink href={helpHref} variant="body2">
                What goes in this file
              </ExternalLink>
            ) : null}
          </div>
        ))}
      {changed.length ? (
        <div className={classes.buttons}>
          <Button type="submit" variant="contained">
            Apply
          </Button>
          <Button onClick={clear}>Cancel</Button>
        </div>
      ) : null}
      {unset.length ? (
        <div className={classes.buttons}>
          {unset.map(({ key, label }) => (
            <Button
              key={key}
              size="small"
              startIcon={<AddIcon />}
              onClick={() => {
                setAdded(prev => [...prev, key])
              }}
            >
              {label}
            </Button>
          ))}
        </div>
      ) : null}
    </form>
  )
})

export default TrackFiles
