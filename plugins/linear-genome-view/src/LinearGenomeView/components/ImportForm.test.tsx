import { createJBrowseTheme } from '@jbrowse/core/ui'
import { createTestSessionAsync } from '@jbrowse/web/testUtils'
import { ThemeProvider } from '@mui/material'
import { act, fireEvent, render, waitFor } from '@testing-library/react'

import LinearGenomeView from './LinearGenomeView.tsx'

import type { LinearGenomeViewModel } from '../model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

afterEach(() => {
  jest.restoreAllMocks()
})

// The view swaps to this form on the error, and the form reads the assembly's
// regions: while that read restarted the load, the load cleared the error, the
// form unmounted, and the two went round for as long as the server failed.
test('a restored view whose assembly fails to load says so once, and Retry opens it', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  let up = false
  const fetched = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async () =>
      up
        ? new Response('ctgA\t50001\n')
        : new Response('', { status: 404, statusText: 'Not Found' }),
    )
  const session = await createTestSessionAsync({
    jbrowseConfig: {
      assemblies: [
        { name: 'volvox', uri: 'https://data.example.com/volvox.chrom.sizes' },
      ],
    },
    sessionSnapshot: {
      views: [
        {
          id: 'lgv',
          type: 'LinearGenomeView',
          displayedRegions: [
            { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 50001 },
          ],
        },
      ],
    },
  })
  const model = session.views[0] as LinearGenomeViewModel
  const { findByTestId } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <LinearGenomeView model={model} />
    </ThemeProvider>,
  )

  await findByTestId('reload_button', {}, { timeout: 10000 })
  await act(() => new Promise(resolve => setTimeout(resolve, 300)))
  expect(fetched).toHaveBeenCalledTimes(1)
  expect(model.showImportForm).toBe(true)

  up = true
  fireEvent.click(await findByTestId('reload_button'))
  await waitFor(() => {
    expect(model.status.type).toBe('ready')
  })
}, 20000)
