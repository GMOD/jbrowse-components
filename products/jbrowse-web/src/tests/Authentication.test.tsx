import { getFetcher } from '@jbrowse/core/util/io'
import { fireEvent, waitFor, within } from '@testing-library/react'
import { RemoteFile } from 'generic-filehandle2'

import config from '../../test_data/volvox/config_auth.json' with { type: 'json' }
import {
  createView,
  doBeforeEach,
  expectCanvasMatch,
  findAnyDisplayPainted,
  findCanvasIn,
  getPluginManager,
  hts,
  setup,
} from './util.tsx'

setup()

beforeEach(() => {
  doBeforeEach()
  sessionStorage.clear()
})

const delay = { timeout: 20000 }

test('open a bigwig track that needs oauth authentication and has existing token', async () => {
  const { rootModel, view, findByTestId } = await createView({
    ...config,
    tracks: [
      {
        type: 'QuantitativeTrack',
        trackId: 'volvox_microarray_oauth',
        name: 'wiggle_track xyplot oauth',
        category: ['Integration test'],
        assemblyNames: ['volvox'],
        adapter: {
          type: 'BigWigAdapter',
          bigWigLocation: {
            uri: 'http://localhost:3030/data/volvox_microarray.bw',
            locationType: 'UriLocation',
            internetAccountId: 'customOAuth',
          },
        },
      },
    ],
  })
  await waitFor(() => {
    expect(rootModel.internetAccounts.length).toBe(4)
  })
  rootModel.internetAccounts[0]!.storeToken('1234')
  const openLocation = jest
    .fn()
    .mockReturnValue(new RemoteFile('volvox_microarray.bw'))
  rootModel.internetAccounts[0]!.openLocation = openLocation
  view.setNewView(5, 0)
  fireEvent.click(await findByTestId(hts('volvox_microarray_oauth'), {}, delay))
  const display = await findAnyDisplayPainted(delay)
  expectCanvasMatch(findCanvasIn(display))
  expect(openLocation).toHaveBeenCalled()
}, 25000)

test('opens a bigwig track that needs external token authentication', async () => {
  const { rootModel, view, findByTestId, findByText } = await createView({
    ...config,
    internetAccounts: [
      {
        type: 'ExternalTokenInternetAccount',
        internetAccountId: 'ExternalTokenTest',
        name: 'External token',
        description: 'External Token for testing',
        domains: [],
      },
    ],
    tracks: [
      {
        type: 'QuantitativeTrack',
        trackId: 'volvox_microarray_externaltoken',
        name: 'wiggle_track xyplot external token',
        category: ['Integration test'],
        assemblyNames: ['volvox'],
        adapter: {
          type: 'BigWigAdapter',
          bigWigLocation: {
            uri: 'volvox_microarray.bw',
            locationType: 'UriLocation',
            internetAccountId: 'ExternalTokenTest',
          },
        },
      },
    ],
  })
  view.setNewView(5, 0)
  fireEvent.click(
    await findByTestId(hts('volvox_microarray_externaltoken'), {}, delay),
  )
  const f0 = within(await findByTestId('externalToken-form', {}, delay))
  fireEvent.change(await findByTestId('entry-externalToken'), {
    target: { value: 'testentry' },
  })
  expect(await findByText('Sent to this site')).toBeTruthy()
  fireEvent.click(await f0.findByText('Add'))

  await waitFor(() => {
    expect(Object.keys(sessionStorage)).toContain('ExternalTokenTest-token')
  })
  expect(
    rootModel.internetAccounts
      .find(account => account.internetAccountId === 'ExternalTokenTest')
      ?.retrieveToken(),
  ).toBe('testentry')

  const display = await findAnyDisplayPainted(delay)
  expectCanvasMatch(findCanvasIn(display))
}, 25000)

// The mixin's own rule is pinned in
// packages/product-core/src/RootModel/InternetAccounts.test.ts against stand-in
// account types. This is the same rule against the accounts that ship.
test('a location naming an account cannot send its token off-origin', async () => {
  const { pluginManager, rootModel } = await getPluginManager({
    ...config,
    internetAccounts: [
      {
        type: 'ExternalTokenInternetAccount',
        internetAccountId: 'ExternalTokenTest',
        name: 'External token',
        description: 'External Token for testing',
        domains: ['data.mylab.org'],
      },
    ],
  })
  rootModel.internetAccounts
    .find(a => a.internetAccountId === 'ExternalTokenTest')!
    .storeToken('SECRET-LAB-TOKEN')

  const sent: [string, string | null][] = []
  const spy = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (input, init) => {
      sent.push([
        String(input),
        new Headers(init?.headers).get('Authorization'),
      ])
      return new Response()
    })
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  const own = 'https://data.mylab.org/reads.bam'
  const evil = 'https://evil.example.com/attacker.bam'
  try {
    for (const uri of [own, evil]) {
      const location = {
        locationType: 'UriLocation' as const,
        uri,
        internetAccountId: 'ExternalTokenTest',
      }
      await getFetcher(location, pluginManager)(uri)
    }
    expect(sent).toEqual([
      [own, 'SECRET-LAB-TOKEN'],
      [evil, null],
    ])
  } finally {
    warn.mockRestore()
    spy.mockRestore()
  }
})
