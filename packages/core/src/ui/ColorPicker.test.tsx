import { useState } from 'react'

import { cleanup, fireEvent, render } from '@testing-library/react'

import { colord } from '../util/colord.ts'
import ColorPicker from './ColorPicker.tsx'

afterEach(cleanup)

function renderPicker() {
  const onChange = jest.fn()
  const result = render(<ColorPicker color="red" onChange={onChange} />)
  const input = result.container.querySelector('input[type="text"]')
  if (!(input instanceof HTMLInputElement)) {
    throw new Error('no text input')
  }
  return { onChange, input }
}

test('typing an unparseable partial value does not commit black', () => {
  const { onChange, input } = renderPicker()
  fireEvent.change(input, { target: { value: '#f' } })
  expect(input.value).toBe('#f')
  expect(onChange).not.toHaveBeenCalled()
})

test('a palette swatch commits its color as the palette writes it', () => {
  const onChange = jest.fn()
  const { container } = render(<ColorPicker color="red" onChange={onChange} />)
  const swatch = container.querySelector('button')
  if (!swatch) {
    throw new Error('no swatch')
  }
  fireEvent.click(swatch)
  expect(onChange).toHaveBeenCalledWith(expect.stringMatching(/^#[0-9a-f]+$/))
})

function ResettableColor({
  onChange,
  stored = val => val,
}: {
  onChange: (val: string) => void
  stored?: (val: string) => string
}) {
  const [color, setColor] = useState('red')
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setColor('goldenrod')
        }}
      >
        Restore default
      </button>
      <ColorPicker
        color={color}
        onChange={val => {
          onChange(val)
          setColor(stored(val))
        }}
      />
    </>
  )
}

function renderResettable(stored?: (val: string) => string) {
  const onChange = jest.fn()
  const result = render(<ResettableColor onChange={onChange} stored={stored} />)
  const input = result.container.querySelector('input[type="text"]')
  if (!(input instanceof HTMLInputElement)) {
    throw new Error('no text input')
  }
  return { onChange, input, result }
}

test('the text follows a color reset from outside while the picker stays mounted', () => {
  const { input, result } = renderResettable()
  fireEvent.change(input, { target: { value: '#00f' } })
  fireEvent.click(result.getByText('Restore default'))
  expect(input.isConnected).toBe(true)
  expect(input.value).toBe('goldenrod')
})

test('an invalid partial value stays as typed until the color changes', () => {
  const { input } = renderResettable()
  fireEvent.change(input, { target: { value: '#00f' } })
  fireEvent.change(input, { target: { value: '#00' } })
  expect(input.value).toBe('#00')
})

test('a typed color commits as typed and stays in the box', () => {
  const { onChange, input } = renderResettable()
  fireEvent.change(input, { target: { value: 'blue' } })
  expect(onChange).toHaveBeenCalledWith('blue')
  expect(input.value).toBe('blue')
})

test('typing goes on uninterrupted where the owner stores the color in another form', () => {
  const { onChange, input } = renderResettable(val => colord(val).toRgbString())
  for (const typed of [
    '#',
    '#f',
    '#ff',
    '#ff0',
    '#ff00',
    '#ff000',
    '#ff0000',
  ]) {
    fireEvent.change(input, { target: { value: typed } })
    expect(input.value).toBe(typed)
  }
  expect(onChange).toHaveBeenLastCalledWith('#ff0000')
})

test('a typed BED triple commits as the rgb() a browser paints', () => {
  const { onChange, input } = renderResettable()
  fireEvent.change(input, { target: { value: '255,0,0' } })
  expect(onChange).toHaveBeenCalledWith('rgb(255,0,0)')
  expect(input.value).toBe('255,0,0')
})
