import { fireEvent, render } from '@testing-library/react'

import SnackbarContents from './SnackbarContents.tsx'
import SnackbarModel from './SnackbarModel.tsx'

import type { Instance } from '@jbrowse/mobx-state-tree'

function renderLatest(model: Instance<ReturnType<typeof SnackbarModel>>) {
  return render(
    <SnackbarContents
      onClose={() => {
        model.popSnackbarMessage()
      }}
      contents={model.snackbarMessages.at(-1)!}
    />,
  )
}

test('a progress toast draws its fraction and detail, and follows updates', async () => {
  const model = SnackbarModel().create()
  const entry = model.notifyProgress('Indexing genes')
  model.setSnackbarProgress(entry, {
    fraction: 0.25,
    detail: 'Indexing files: 5.0 kB / 20.0 kB',
  })
  const { findByRole, findByText } = renderLatest(model)

  const bar = await findByRole('progressbar', { name: 'Indexing genes' })
  expect(bar.getAttribute('aria-valuenow')).toBe('25')
  await findByText('Indexing files: 5.0 kB / 20.0 kB')

  model.setSnackbarProgress(entry, { detail: 'Sorting and writing index' })
  await findByText('Sorting and writing index')
  expect(bar.hasAttribute('aria-valuenow')).toBe(false)
})

test('a progress toast’s action runs and closes it', async () => {
  const model = SnackbarModel().create()
  const cancel = jest.fn()
  model.notifyProgress('Indexing genes', [{ name: 'Cancel', onClick: cancel }])
  const { findByText } = renderLatest(model)

  fireEvent.click(await findByText('Cancel'))
  expect(cancel).toHaveBeenCalledTimes(1)
  expect(model.snackbarMessages).toHaveLength(0)
})

test('a plain toast draws no progress bar', () => {
  const model = SnackbarModel().create()
  model.notify('Track added', 'warning')
  const { queryByRole } = renderLatest(model)
  expect(queryByRole('progressbar')).toBeNull()
})
