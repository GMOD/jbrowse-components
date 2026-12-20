import { cleanup, fireEvent, render } from '@testing-library/react'

import FatalErrorDialog from './FatalErrorDialog.tsx'

afterEach(cleanup)

test('open fatal error dialog in web', async () => {
  const { findByTestId, getByText } = render(
    <FatalErrorDialog
      error="Hello"
      resetButtonText="Reset Session"
      onFactoryReset={() => (
        <div>Placeholder for actual factory reset func</div>
      )}
    />,
  )
  expect(getByText('Reset Session')).toBeTruthy()
  fireEvent.click(await findByTestId('fatal-error'))
  expect(
    getByText(
      'Are you sure you want to reset? This will restore the default configuration.',
    ),
  ).toBeTruthy()
})

test('open fatal error dialog in desktop', async () => {
  const { findByTestId, getByText } = render(
    <FatalErrorDialog
      error="Hello2"
      onFactoryReset={() => (
        <div>Placeholder for actual factory reset func</div>
      )}
    />,
  )
  expect(getByText('Factory Reset')).toBeTruthy()
  fireEvent.click(await findByTestId('fatal-error'))
  expect(
    getByText(
      'Are you sure you want to reset? This will restore the default configuration.',
    ),
  ).toBeTruthy()
})

test('reset confirm shows a caller-supplied description', async () => {
  const { findByTestId, getByText, queryByText } = render(
    <FatalErrorDialog
      error="Hello3"
      resetDescription={<p>This deletes your autosaved sessions</p>}
      onFactoryReset={() => {}}
    />,
  )
  fireEvent.click(await findByTestId('fatal-error'))
  expect(getByText('This deletes your autosaved sessions')).toBeTruthy()
  expect(queryByText(/restore the default configuration/)).toBeNull()
})
