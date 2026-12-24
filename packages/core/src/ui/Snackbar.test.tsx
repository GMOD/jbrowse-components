import { fireEvent, render } from '@testing-library/react'

import Snackbar from './Snackbar.tsx'
import SnackbarModel from './SnackbarModel.tsx'

import type { AbstractSessionModel } from '../util/index.ts'
import type { Instance } from '@jbrowse/mobx-state-tree'

test('an action takes down its own toast, not one it raised', async () => {
  const session = SnackbarModel().create() as unknown as AbstractSessionModel &
    Instance<ReturnType<typeof SnackbarModel>>
  session.notify('Track deleted', 'info', {
    name: 'Undo',
    onClick: () => {
      session.notify('Could not undo', 'warning')
    },
  })
  const { findByText } = render(<Snackbar session={session} />)
  fireEvent.click(await findByText('Undo'))
  expect(session.snackbarMessages.map(m => m.message)).toEqual([
    'Could not undo',
  ])
})
