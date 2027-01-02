import { fireEvent, waitFor } from '@testing-library/react'

import config from '../../test_data/volvox/config_auth.json' with { type: 'json' }
import {
  createView,
  doBeforeEach,
  expectCanvasMatch,
  findAnyDisplayPainted,
  findCanvasIn,
  hts,
  setup,
} from './util.tsx'

setup()

beforeEach(() => {
  doBeforeEach()
  sessionStorage.clear()
})

const delay = { timeout: 20000 }

test('opens a bigwig track that needs httpbasic authentication', async () => {
  const { findByTestId, findByText, rootModel, view } = await createView({
    ...config,
    tracks: [
      {
        type: 'QuantitativeTrack',
        trackId: 'volvox_microarray_httpbasic',
        name: 'wiggle_track xyplot httpbasic',
        assemblyNames: ['volvox'],
        adapter: {
          type: 'BigWigAdapter',
          bigWigLocation: {
            uri: 'volvox_microarray.bw',
            locationType: 'UriLocation',
            internetAccountId: 'HTTPBasicInternetAccount-HTTPBasicTest',
          },
        },
      },
    ],
  })
  view.setNewView(5, 0)
  fireEvent.click(
    await findByTestId(hts('volvox_microarray_httpbasic'), {}, delay),
  )
  fireEvent.change(await findByTestId('login-httpbasic-username'), {
    target: { value: 'username' },
  })
  fireEvent.change(await findByTestId('login-httpbasic-password'), {
    target: { value: 'password' },
  })
  expect(await findByText(/^Your login is sent to/)).toBeTruthy()
  fireEvent.click(await findByText('Submit'))

  await waitFor(() => {
    expect(Object.keys(sessionStorage)).toContain(
      'HTTPBasicInternetAccount-HTTPBasicTest-token',
    )
  })
  expect(
    rootModel.internetAccounts
      .find(
        account =>
          account.internetAccountId ===
          'HTTPBasicInternetAccount-HTTPBasicTest',
      )
      ?.retrieveToken(),
  ).toBe(btoa('username:password'))

  const display = await findAnyDisplayPainted(delay)
  expectCanvasMatch(findCanvasIn(display))
}, 25000)
