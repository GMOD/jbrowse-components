import { createViewState } from './index.ts'

jest.mock('./makeWorkerInstance', () => () => {})

test('a view given a v4 Dropbox account opens without it', () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  const state = createViewState({
    assembly: {
      name: 'volvox',
      sequence: {
        type: 'ReferenceSequenceTrack',
        trackId: 'volvox_refseq',
        adapter: { type: 'FromConfigSequenceAdapter', features: [] },
      },
    },
    tracks: [],
    internetAccounts: [
      {
        type: 'DropboxOAuthInternetAccount',
        internetAccountId: 'dropboxOAuth',
        clientId: 'id',
      },
    ],
  })
  expect(state.config.internetAccounts).toHaveLength(0)
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('Dropbox'))
})
