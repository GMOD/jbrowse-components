import { useEffect, useRef, useState } from 'react'

import { Autocomplete, TextField } from '@mui/material'
import { observer } from 'mobx-react'

import { useDebounce } from '../../util/hooks.ts'
import { useFetch } from '../../util/useFetch.ts'
import SearchOption from './SearchOption.tsx'
import {
  cap,
  coerceToResult,
  getDeduplicatedResult,
  getInputWidth,
  getOptionLabel,
  getOptions,
} from './util.ts'

import type BaseResult from '../../TextSearch/BaseResults.ts'
import type { AbstractSessionModel } from '../../util/index.ts'
import type { CSSProperties, ReactNode } from 'react'

const RefNameAutocomplete = observer(function RefNameAutocomplete({
  session,
  assemblyName,
  value,
  fetchResults,
  onSelect,
  onChange,
  minWidth = 200,
  maxWidth = 550,
  adornmentWidth,
  style,
  endAdornment,
  helperText,
  inputStyle,
  valueIsLocation = false,
}: {
  session: AbstractSessionModel
  assemblyName?: string
  // Current display value (e.g. the view's visible locstring). If absent,
  // the input shows only what the user has typed.
  value?: string
  // the signal is aborted as soon as the next keystroke supersedes this
  // query, so a fetcher that forwards it drops the superseded work instead of
  // ranking and formatting an answer nobody will see
  fetchResults: (query: string, signal?: AbortSignal) => Promise<BaseResult[]>
  onSelect?: (region: BaseResult) => void
  onChange?: (val: string) => void
  minWidth?: number
  maxWidth?: number
  // px reserved for the endAdornment + input padding when sizing the box to the
  // value; defaults to room for the search + help icons
  adornmentWidth?: number
  style?: CSSProperties
  endAdornment?: ReactNode
  helperText?: string
  inputStyle?: CSSProperties
  // `value` is where a view is, not text to add to: it stays selected while the
  // box has focus, so the next thing typed replaces it
  valueIsLocation?: boolean
}) {
  const { assemblyManager } = session
  const externalValue = value ?? ''
  // what the user has typed, undefined while the box shows `value`
  const [typed, setTyped] = useState<string>()
  const searchQuery = typed?.trim() ?? ''
  const inputRef = useRef<HTMLInputElement>(null)
  // `:focus` rather than document.activeElement, which stops at a shadow root
  const isFocused = () => !!inputRef.current?.matches(':focus')
  useEffect(() => {
    if (valueIsLocation && typed === undefined && isFocused()) {
      inputRef.current?.select()
    }
  }, [valueIsLocation, typed, externalValue])
  const debouncedSearch = useDebounce(searchQuery, 50)
  const assembly = assemblyName ? assemblyManager.get(assemblyName) : undefined

  const shouldSearch = !!assemblyName && debouncedSearch !== ''
  const { data: searchOptions, isLoading } = useFetch(
    // `as const` so the key is a fixed-arity tuple: useFetch derives the
    // fetcher's parameter list from it, and a plain array widens to a variadic
    // the named parameters below cannot be destructured out of
    shouldSearch
      ? (['refNameSearch', assemblyName, debouncedSearch] as const)
      : null,
    async (_tag, _assembly, query, signal) =>
      getDeduplicatedResult(await fetchResults(query, signal)),
    {
      onError: e => {
        session.notifyError(`${e}`, e)
      },
    },
  )

  const width = getInputWidth(externalValue, minWidth, maxWidth, adornmentWidth)

  return (
    <Autocomplete
      data-testid="autocomplete"
      disableListWrap
      disableClearable
      disabled={!assemblyName}
      freeSolo
      includeInputInList
      selectOnFocus
      clearOnBlur
      style={{ ...style, width }}
      value={externalValue}
      loading={isLoading}
      inputValue={typed ?? externalValue}
      onInputChange={(_event, newInputValue, reason) => {
        if (reason === 'input') {
          setTyped(newInputValue)
          onChange?.(newInputValue)
        } else if (reason !== 'reset' || !isFocused()) {
          // a reset is `value` changing, which must not take text being typed
          setTyped(undefined)
        }
      }}
      loadingText="loading results"
      onChange={(_event, selectedOption) => {
        onSelect?.(coerceToResult(selectedOption))
        // MUI reports no input change when the pick is spelled as typed
        setTyped(undefined)
      }}
      options={getOptions(assembly, searchQuery, searchOptions)}
      getOptionDisabled={option => !!option.isLimit}
      // both sources arrive already matched against a query — searchOptions
      // server-side for `debouncedSearch`, refNames live for `searchQuery`
      // — so MUI must not re-filter them (its default filter would drop hits
      // matching on a description rather than the display string). Only cap.
      filterOptions={cap}
      renderInput={({ slotProps: paramSlotProps, ...restParams }) => (
        <TextField
          {...restParams}
          inputRef={inputRef}
          variant="outlined"
          size="small"
          // override global theme default (margin="dense") whose asymmetric
          // 8/4 top/bottom margins offset the input 2px downward
          margin="none"
          helperText={helperText}
          slotProps={{
            ...paramSlotProps,
            input: {
              ...paramSlotProps.input,
              style: inputStyle,
              endAdornment,
            },
          }}
          placeholder="Search for location"
        />
      )}
      getOptionLabel={getOptionLabel}
      slotProps={{
        popper: {
          placement: 'bottom-start',
          style: { width: 'max-content', minWidth: width, maxWidth: 480 },
        },
      }}
      renderOption={({ key, ...props }, option) => (
        <SearchOption
          key={key}
          props={props}
          option={option}
          session={session}
          assembly={assembly}
        />
      )}
    />
  )
})

export default RefNameAutocomplete
export { default as RefNameAutocompleteEndAdornment } from './EndAdornment.tsx'
export { adornmentReservePx, getInputWidth } from './util.ts'
