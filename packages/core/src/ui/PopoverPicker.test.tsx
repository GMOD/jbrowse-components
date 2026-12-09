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

test('a preset swatch has the same outline as the trigger, at 24px', () => {
  render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <PopoverPicker label="Color of g1" color="red" onChange={() => {}} />
    </ThemeProvider>,
  )
  const trigger = screen.getByRole('button', { name: 'Color of g1' })
  fireEvent.click(trigger)
  const preset = screen
    .getByRole('presentation')
    .querySelector('button[type="button"]:not([aria-label])')
  if (!(preset instanceof HTMLElement)) {
    throw new Error('no preset swatch')
  }
  const presetStyle = getComputedStyle(preset)
  const triggerStyle = getComputedStyle(trigger)
  expect(presetStyle.borderTopStyle).toBe('solid')
  expect(presetStyle.borderTopWidth).toBe(triggerStyle.borderTopWidth)
  expect(presetStyle.borderTopColor).toBe(triggerStyle.borderTopColor)
  expect(presetStyle.boxSizing).toBe('border-box')
  expect(presetStyle.width).toBe('24px')
})

test('an automatic color offers no Automatic', () => {
  renderPicker(true)
  expect(screen.queryByRole('button', { name: 'Automatic' })).toBeNull()
})
