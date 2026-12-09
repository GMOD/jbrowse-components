import { useState } from 'react'

import { cleanup, fireEvent, render } from '@testing-library/react'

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

function ResettableColor({ onChange }: { onChange: (val: string) => void }) {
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
          setColor(val)
        }}
      />
    </>
  )
}

function renderResettable() {
  const onChange = jest.fn()
  const result = render(<ResettableColor onChange={onChange} />)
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
