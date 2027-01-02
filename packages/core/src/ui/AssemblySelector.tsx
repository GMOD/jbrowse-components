import {
  Autocomplete,
  MenuItem,
  TextField,
  createFilterOptions,
} from '@mui/material'
import { observer } from 'mobx-react'

import { makeStyles } from '../util/tss-react/index.ts'
import { getInputWidth } from './RefNameAutocomplete/util.ts'

import type { AssemblyHost } from '../util/index.ts'

const useStyles = makeStyles()(theme => ({
  importFormEntry: {
    minWidth: 180,
  },
  list: {
    ...theme.typography.body2,
    maxHeight: '70vh',
  },
  heading: {
    lineHeight: 2,
  },
}))

// a longer list is searched by typing
const MAX_PLAIN_OPTIONS = 15

const AssemblySelector = observer(function AssemblySelector({
  session,
  onChange,
  label = 'Assembly',
  selected,
  fullWidth,
  helperText = 'Select assembly to view',
}: {
  session: AssemblyHost
  label?: string
  helperText?: string
  onChange: (arg: string) => void
  selected?: string
  fullWidth?: boolean
}) {
  const { classes } = useStyles()
  const { assemblyNames, assemblyManager } = session

  // A selection the host does not offer still shows when the manager resolves
  // it: an alias, or the assembly a comparative view synthesized for its own
  // panel, which is what the add-track form there submits to. A removed one is
  // dropped, so MUI doesn't warn about an out-of-range value.
  const canonical = selected
    ? (assemblyManager.getCanonicalAssemblyName(selected) ?? selected)
    : ''
  const options =
    !canonical ||
    assemblyNames.includes(canonical) ||
    !assemblyManager.get(canonical)
      ? assemblyNames
      : [...assemblyNames, canonical]
  const value = options.includes(canonical) ? canonical : ''
  const error = assemblyNames.length ? '' : 'No configured assemblies'
  const labelOf = (name: string) =>
    assemblyManager.get(name)?.displayName || name
  const headingOf = (name: string) =>
    assemblyManager.get(name)?.category.join(' > ') ?? ''
  const headings = [...new Set(['', ...options.map(headingOf)])]
  const grouped = headings.length > 1
  const search = createFilterOptions<string>({
    trim: true,
    stringify: name =>
      [
        labelOf(name),
        name,
        ...(assemblyManager.get(name)?.aliases ?? []),
        headingOf(name),
      ].join(' '),
  })
  return !error && (grouped || options.length > MAX_PLAIN_OPTIONS) ? (
    <Autocomplete
      // once one is picked it can be changed but not emptied
      disableClearable={!!value}
      autoHighlight
      // clicking Open or tabbing away takes the match Enter would
      autoSelect
      fullWidth={fullWidth}
      classes={{ listbox: classes.list, groupLabel: classes.heading }}
      style={
        fullWidth
          ? undefined
          : { width: getInputWidth(labelOf(value), 250, 550) }
      }
      options={headings.flatMap(h => options.filter(o => headingOf(o) === h))}
      value={value || null}
      groupBy={grouped ? headingOf : undefined}
      getOptionLabel={labelOf}
      getOptionKey={name => name}
      filterOptions={(names, state) => {
        const typed = state.inputValue.trim().toLowerCase()
        const matching = (namesOf: (name: string) => string[]) =>
          names.filter(n => namesOf(n).some(s => s.toLowerCase() === typed))
        const labeled = matching(n => [labelOf(n)])
        const named = matching(n => [
          n,
          ...(assemblyManager.get(n)?.aliases ?? []),
        ])
        return labeled.length
          ? labeled
          : named.length
            ? named
            : search(names, state)
      }}
      onChange={(_event, name) => {
        if (name) {
          onChange(name)
        }
      }}
      onKeyDown={event => {
        // text that is not the picked assembly must not submit the form for it
        if (
          event.key === 'Enter' &&
          (event.target as HTMLInputElement).value !== labelOf(value)
        ) {
          event.preventDefault()
        }
      }}
      slotProps={{
        popper: {
          placement: 'bottom-start',
          style: { width: 'max-content', minWidth: 250, maxWidth: 550 },
        },
      }}
      renderInput={params => (
        <TextField
          {...params}
          label={label}
          variant="outlined"
          helperText={helperText}
        />
      )}
    />
  ) : (
    <TextField
      select
      label={label}
      variant="outlined"
      helperText={error || helperText}
      value={value}
      fullWidth={fullWidth}
      onChange={event => {
        onChange(event.target.value)
      }}
      error={!!error}
      disabled={!!error}
      className={classes.importFormEntry}
    >
      {options.map(name => (
        <MenuItem key={name} value={name}>
          {labelOf(name)}
        </MenuItem>
      ))}
    </TextField>
  )
})

export default AssemblySelector
