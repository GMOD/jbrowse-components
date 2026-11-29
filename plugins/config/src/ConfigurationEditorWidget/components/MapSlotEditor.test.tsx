import { fireEvent, render, screen } from '@testing-library/react'

import NumberMapEditor from './NumberMapEditor.tsx'

function addKey(key: string) {
  fireEvent.change(screen.getByPlaceholderText('add new'), {
    target: { value: key },
  })
  fireEvent.keyDown(screen.getByPlaceholderText('add new'), { key: 'Enter' })
}

test('adding a new key writes it with the empty value', () => {
  const set = jest.fn()
  render(
    <NumberMapEditor
      slot={{
        name: 'weights',
        description: '',
        value: new Map([['a', 5]]),
        set,
      }}
    />,
  )
  addKey('b')
  expect(set).toHaveBeenCalledWith({ a: 5, b: 0 })
})

test('adding a key that exists keeps its value', () => {
  const set = jest.fn()
  render(
    <NumberMapEditor
      slot={{
        name: 'weights',
        description: '',
        value: new Map([['a', 5]]),
        set,
      }}
    />,
  )
  addKey('a')
  expect(set).not.toHaveBeenCalled()
})
