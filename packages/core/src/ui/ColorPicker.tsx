import { useState } from 'react'

import { Button, MenuItem, Popover, Select, TextField } from '@mui/material'
import { observer } from 'mobx-react'

import { colord } from '../util/colord.ts'
import { bedTriple, isCssColor } from '../util/cssColorParse.ts'
import { useDebounce, useLocalStorage } from '../util/hooks.ts'
import { makeStyles } from '../util/tss-react/index.ts'
import { swatchStyle } from './colorSwatchStyle.ts'
import { paletteColors } from './colors.ts'
import { RgbaStringColorPicker } from './react-colorful.ts'

function spellsColor(text: string, color: string) {
  return (
    isCssColor(text) &&
    colord(text).toRgbString() === colord(color).toRgbString()
  )
}

const useStyles = makeStyles()(theme => ({
  root: {
    display: 'flex',
    padding: 10,
  },
  column: {
    width: 200,
    margin: 5,
  },
  swatches: {
    display: 'flex',
    padding: 12,
    flexWrap: 'wrap',
  },
  swatch: swatchStyle(theme.palette.tableBorder),
  unset: {
    padding: '0 10px 10px',
  },
}))

const palettes = Object.keys(paletteColors)

type PaletteType = keyof typeof paletteColors

function isPaletteType(s: string): s is PaletteType {
  return Object.hasOwn(paletteColors, s)
}

export const ColorPopover = observer(function ColorPopover({
  anchorEl,
  onChange,
  onClose,
  onUnset,
  color,
  presetAlpha,
}: {
  color: string
  anchorEl: HTMLElement | null
  onChange: (val: string) => void
  onClose: () => void
  /** Offers "Automatic", which gives the color back to whatever sets it unset */
  onUnset?: () => void
  presetAlpha?: number
}) {
  const { classes } = useStyles()
  return (
    <Popover open={!!anchorEl} anchorEl={anchorEl} onClose={onClose}>
      <ColorPicker
        color={color}
        onChange={onChange}
        presetAlpha={presetAlpha}
      />
      {onUnset ? (
        <div className={classes.unset}>
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            onClick={() => {
              onUnset()
              onClose()
            }}
          >
            Automatic
          </Button>
        </div>
      ) : null}
    </Popover>
  )
})

const ColorPicker = observer(function ColorPicker({
  onChange,
  color,
  presetAlpha,
}: {
  color: string
  onChange: (val: string) => void
  // when set, clicking a preset swatch applies this alpha (e.g. 0.2 so
  // highlights default to translucent); the alpha slider can still override it
  presetAlpha?: number
}) {
  const { classes } = useStyles()
  const [storedPalette, setStoredPalette] = useLocalStorage(
    'colorPickerPalette',
    'set1',
  )
  // a stale localStorage value (e.g. a palette since renamed/removed) would
  // index to undefined and crash the swatch map below
  const palette = isPaletteType(storedPalette) ? storedPalette : 'set1'
  const presetColors = paletteColors[palette]
  const [text, setText] = useState(color)
  const [shownColor, setShownColor] = useState(color)
  if (shownColor !== color) {
    setShownColor(color)
    if (!spellsColor(text, color)) {
      setText(color)
    }
  }
  const rgb = colord(color).toRgbString()
  const rgbDebounced = useDebounce(rgb, 1000)

  const handleChange = (val: string) => {
    setText(val)
    if (isCssColor(val)) {
      const triple = bedTriple(val)
      onChange(triple ? `rgb(${triple})` : val)
    }
  }
  return (
    <div className={classes.root}>
      <div className={classes.column}>
        <RgbaStringColorPicker color={rgbDebounced} onChange={handleChange} />
      </div>
      <div className={classes.column}>
        <Select
          value={palette}
          onChange={event => {
            setStoredPalette(event.target.value)
          }}
        >
          {palettes.map(p => (
            <MenuItem value={p} key={p}>
              {p}
            </MenuItem>
          ))}
        </Select>

        <div className={classes.swatches}>
          {presetColors.map((presetColor, idx) => (
            <button
              type="button"
              /* biome-ignore lint/suspicious/noArrayIndexKey: */
              // eslint-disable-next-line @eslint-react/no-array-index-key -- static color-legend swatches from a palette array
              key={`${presetColor}-${idx}`}
              className={classes.swatch}
              style={{ background: presetColor }}
              onClick={() => {
                const picked =
                  presetAlpha === undefined
                    ? presetColor
                    : colord(presetColor).alpha(presetAlpha).toRgbString()
                setText(picked)
                onChange(picked)
              }}
            />
          ))}
        </div>
        <TextField
          helperText={'Manually set color (hex, rgb, or css color name)'}
          value={text}
          onChange={event => {
            handleChange(event.target.value)
          }}
        />
      </div>
    </div>
  )
})

export default ColorPicker
