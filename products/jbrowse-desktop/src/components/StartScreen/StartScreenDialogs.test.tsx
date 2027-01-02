import { fireEvent, render, screen, waitFor } from '@testing-library/react'

import { NotifyContext } from '../NotifyContext.ts'
import StartScreenDialogs from './StartScreenDialogs.tsx'
import { StartScreenLaunchContext } from './startScreenLaunch.ts'
import { launchSnapshot } from './util.tsx'

import type React from 'react'

jest.mock('./util.tsx', () => ({ launchSnapshot: jest.fn() }))
jest.mock('../../ipc.ts', () => ({ invokeIpc: jest.fn() }))

const mockGenbankLocation = {
  localPath: '/data/pUC19.gbk',
  locationType: 'LocalPathLocation',
}
jest.mock('../OpenSequenceDialog.tsx', () => ({
  __esModule: true,
  default: ({ onClose }: { onClose: (confs: unknown[]) => void }) =>
    jest.requireActual<typeof React>('react').createElement(
      'button',
      {
        onClick: () => {
          onClose([
            {
              name: 'pUC19',
              sequence: {
                type: 'ReferenceSequenceTrack',
                trackId: 'pUC19-1',
                adapter: {
                  type: 'GenbankSequenceAdapter',
                  genbankLocation: mockGenbankLocation,
                },
              },
            },
          ])
        },
      },
      'Open',
    ),
}))

test('a GenBank file opens as a genome with its feature track', async () => {
  render(
    <NotifyContext value={jest.fn()}>
      <StartScreenLaunchContext
        value={{
          launch: async load => {
            await load()
          },
          openDialog: jest.fn(),
        }}
      >
        <StartScreenDialogs
          dialog={{ type: 'openGenome' }}
          onClose={jest.fn()}
        />
      </StartScreenLaunchContext>
    </NotifyContext>,
  )
  fireEvent.click(await screen.findByText('Open'))

  await waitFor(() => {
    expect(launchSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({
        assemblies: [expect.objectContaining({ name: 'pUC19' })],
        tracks: [
          {
            type: 'FeatureTrack',
            trackId: 'pUC19-1-features',
            name: 'pUC19.gbk',
            assemblyNames: ['pUC19'],
            adapter: {
              type: 'GenbankAdapter',
              genbankLocation: mockGenbankLocation,
            },
          },
        ],
      }),
    )
  })
})
