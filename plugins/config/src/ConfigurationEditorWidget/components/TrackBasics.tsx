import { useState } from 'react'

import {
  isConfigurationSlot,
  makeSlotFacade,
} from '@jbrowse/core/configuration'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { getIdentifier } from '@jbrowse/mobx-state-tree'
import { Autocomplete, TextField } from '@mui/material'
import { observer } from 'mobx-react'

import ResetButton from './ResetButton.tsx'

import type {
  AnyConfigurationModel,
  SlotFacade,
} from '@jbrowse/core/configuration'

const useStyles = makeStyles()({
  row: {
    display: 'flex',
    alignItems: 'flex-start',
  },
  field: {
    flex: 1,
    minWidth: 0,
  },
})

/** The track's own slots `TrackBasics` draws, which the full form leaves out. */
export const BASIC_SLOTS = ['name', 'description', 'category']

// a category path as one line: `Alignments > RNA-seq`
function categoryLabel(path: unknown) {
  return Array.isArray(path) ? path.map(String).join(' > ') : ''
}

function categoryPath(label: string) {
  return label
    .split('>')
    .map(part => part.trim())
    .filter(Boolean)
}

// Each category in use by its label, holding the path as stored: a level may
// have a leading space or a `>` of its own, which the label cannot give back.
function categoriesInUse(slot: SlotFacade) {
  const tracks: readonly object[] =
    slot.pluginManager.rootModel?.session?.tracks ?? []
  return new Map(
    tracks.flatMap(track => {
      const path: unknown = 'category' in track ? track.category : undefined
      return Array.isArray(path) && path.length
        ? [[categoryLabel(path), path.map(String)] as const]
        : []
    }),
  )
}

// Typing is a draft until Enter, a pick or leaving the field, so the track
// list does not grow a category per keystroke. Escape drops it.
const CategoryField = observer(function CategoryField({
  slot,
}: {
  slot: SlotFacade
}) {
  const [draft, setDraft] = useState<string>()
  const stored = categoryLabel(slot.value)
  const inUse = categoriesInUse(slot)
  const commit = (label: string) => {
    if (label !== stored) {
      slot.set(inUse.get(label) ?? categoryPath(label))
    }
    setDraft(undefined)
  }
  return (
    <Autocomplete
      freeSolo
      options={[...inUse.keys()].toSorted((a, b) => a.localeCompare(b))}
      value={stored}
      inputValue={draft ?? stored}
      onInputChange={(_event, value, reason) => {
        // picking the stored category fires this and no `onChange`
        setDraft(reason === 'input' ? value : undefined)
      }}
      onChange={(_event, value) => {
        // null as soon as the text is empty, which may be on the way to a
        // new category
        if (value === null) {
          setDraft('')
        } else {
          commit(value)
        }
      }}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          setDraft(undefined)
        }
      }}
      onBlur={() => {
        if (draft !== undefined) {
          commit(draft)
        }
      }}
      renderInput={params => (
        <TextField
          {...params}
          label="Category"
          helperText="Use > for a category inside another"
        />
      )}
    />
  )
})

const TextSlotField = observer(function TextSlotField({
  slot,
  label,
  placeholder,
  multiline,
}: {
  slot: SlotFacade
  label: string
  placeholder?: string
  multiline?: boolean
}) {
  return (
    <TextField
      fullWidth
      label={label}
      placeholder={placeholder}
      multiline={multiline}
      value={slot.value ?? ''}
      slotProps={placeholder ? { inputLabel: { shrink: true } } : undefined}
      onChange={event => {
        slot.set(event.target.value)
      }}
    />
  )
})

/** A track's name, description and category, each written as it is edited. */
const TrackBasics = observer(function TrackBasics({
  target,
  base,
}: {
  target: AnyConfigurationModel
  base?: AnyConfigurationModel
}) {
  const { classes } = useStyles()
  return BASIC_SLOTS.filter(name => isConfigurationSlot(target, name)).map(
    name => {
      const slot = makeSlotFacade(target, name, base)
      return (
        <div key={name} className={classes.row}>
          <div className={classes.field}>
            {name === 'category' ? (
              <CategoryField slot={slot} />
            ) : name === 'description' ? (
              <TextSlotField slot={slot} label="Description" multiline />
            ) : (
              <TextSlotField
                slot={slot}
                label="Name"
                placeholder={getIdentifier(target) ?? undefined}
              />
            )}
          </div>
          <ResetButton slot={slot} />
        </div>
      )
    },
  )
})

export default TrackBasics
