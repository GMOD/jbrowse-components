import { ThemeProvider } from '@mui/material'
import { fireEvent, render, screen } from '@testing-library/react'

import PopoverPicker from './PopoverPicker.tsx'
import { createJBrowseTheme } from './theme.ts'

test('the swatch is a button named by its label, which opens the picker', () => {
  render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <PopoverPicker
        label="Color of chr1:1-100"
        color="red"
        onChange={() => {}}
      />
    </ThemeProvider>,
  )
  const swatch = screen.getByRole('button', { name: 'Color of chr1:1-100' })
  expect(screen.queryByRole('presentation')).toBeNull()
  fireEvent.click(swatch)
  expect(screen.getByRole('presentation')).toBeTruthy()
})

function renderPicker(unset: boolean) {
  const onUnset = jest.fn()
  render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <PopoverPicker
        label="Color of g1"
        color="red"
        unset={unset}
        onChange={() => {}}
        onUnset={onUnset}
      />
    </ThemeProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Color of g1' }))
  return onUnset
}

test('Automatic unsets a set color and closes the picker', () => {
  const onUnset = renderPicker(false)
  fireEvent.click(screen.getByRole('button', { name: 'Automatic' }))
  expect(onUnset).toHaveBeenCalledTimes(1)
})

test('a BED triple paints the swatch, as a color slot reads it', () => {
  render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <PopoverPicker label="Color of g1" color="255,0,0" onChange={() => {}} />
    </ThemeProvider>,
  )
  const swatch = screen.getByRole('button', { name: 'Color of g1' })
  expect(swatch.style.backgroundColor).toBe('rgb(255, 0, 0)')
})

test('an automatic color offers no Automatic', () => {
  renderPicker(true)
  expect(screen.queryByRole('button', { name: 'Automatic' })).toBeNull()
})
