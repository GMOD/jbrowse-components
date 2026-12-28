import { useState } from 'react'

import { fireEvent, render } from '@testing-library/react'

import DialogQueue from './DialogQueue.tsx'

function Form({ server }: { server: string }) {
  const [text, setText] = useState('')
  return (
    <input
      aria-label={server}
      value={text}
      onChange={event => {
        setText(event.target.value)
      }}
    />
  )
}

const session = (server: string) => ({
  DialogComponent: Form,
  DialogProps: { server },
  removeActiveDialog: () => {},
})

test('the next dialog of the same kind starts empty', () => {
  const { getByLabelText, rerender } = render(
    <DialogQueue session={session('first')} />,
  )
  fireEvent.change(getByLabelText('first'), { target: { value: 'typed' } })
  rerender(<DialogQueue session={session('second')} />)
  expect(getByLabelText('second')).toHaveProperty('value', '')
})
