import ClearIcon from '@mui/icons-material/Clear'
import SearchIcon from '@mui/icons-material/Search'
import {
  IconButton,
  InputAdornment,
  TextField,
  Typography,
} from '@mui/material'
import { observer } from 'mobx-react'

import type { TextFieldProps } from '@mui/material'
import type { Ref } from 'react'

interface SearchFieldProps {
  value: string
  onChange: (value: string) => void
  label: string
  className?: string
  fullWidth?: boolean
  variant?: TextFieldProps['variant']
  size?: TextFieldProps['size']
  /** a few words drawn before the clear button, such as a match count */
  status?: string
  inputRef?: Ref<HTMLInputElement>
  inputTestId?: string
  /**
   * no box, no floating label and no clear button until there is text to
   * clear, for a search that sits beside what it searches; `label` becomes
   * the placeholder
   */
  quiet?: boolean
}

/**
 * A search box that shows exactly `value`. Its clear button shows while there
 * is text to clear, and keeps its room while there is none so the box does not
 * change height
 */
export const SearchField = observer(function SearchField({
  value,
  onChange,
  label,
  className,
  fullWidth,
  variant,
  size,
  status,
  inputRef,
  inputTestId,
  quiet,
}: SearchFieldProps) {
  return (
    <TextField
      className={className}
      fullWidth={fullWidth}
      variant={quiet ? 'standard' : variant}
      size={size}
      inputRef={inputRef}
      label={quiet ? undefined : label}
      placeholder={quiet ? label : undefined}
      value={value}
      onChange={event => {
        onChange(event.target.value)
      }}
      slotProps={{
        htmlInput: {
          'data-testid': inputTestId,
          spellCheck: false,
          'aria-label': quiet ? label : undefined,
        },
        input: {
          ...(quiet
            ? {
                disableUnderline: true,
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" color="action" />
                  </InputAdornment>
                ),
              }
            : {}),
          endAdornment:
            quiet && !value ? undefined : (
              <InputAdornment position="end">
                {status ? (
                  <Typography
                    variant="caption"
                    color="textSecondary"
                    noWrap
                    role="status"
                  >
                    {status}
                  </Typography>
                ) : null}
                <IconButton
                  size={size}
                  style={{ visibility: value ? 'visible' : 'hidden' }}
                  aria-label={`Clear ${label.toLowerCase()}`}
                  onClick={() => {
                    onChange('')
                  }}
                >
                  <ClearIcon fontSize={size} />
                </IconButton>
              </InputAdornment>
            ),
        },
      }}
    />
  )
})
