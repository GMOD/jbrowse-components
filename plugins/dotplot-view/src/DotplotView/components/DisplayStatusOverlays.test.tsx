import { createJBrowseTheme } from '@jbrowse/core/ui'
import { createTestSession } from '@jbrowse/web/testUtils'
import { ThemeProvider } from '@mui/material'
import { fireEvent, render, screen } from '@testing-library/react'
import { when } from 'mobx'

import DisplayStatusOverlays from './DisplayStatusOverlays.tsx'

import type { DotplotViewModel } from '../model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

beforeEach(() => {
  fetchMock.mockResponse(async request =>
    request.url.includes('moved') ? { status: 404 } : '',
  )
})

async function setup(trackIds: string[]) {
  const session = createTestSession()
  session.addAssemblyConf({
    name: 'volvox',
    sequence: {
      trackId: 'volvox_refseq',
      type: 'ReferenceSequenceTrack',
      adapter: {
        type: 'FromConfigSequenceAdapter',
        features: [
          {
            refName: 'ctgA',
            uniqueId: 'ctgA',
            start: 0,
            end: 16000,
            seq: 'a'.repeat(16000),
          },
        ],
      },
    },
  })
  const view = (await session.launchView('DotplotView', {
    views: [{ assembly: 'volvox' }, { assembly: 'volvox' }],
  })) as DotplotViewModel
  view.setWidth(800)
  await when(() => view.initialized)
  for (const trackId of trackIds) {
    session.addSessionTrackConf({
      trackId,
      name: trackId,
      type: 'SyntenyTrack',
      assemblyNames: ['volvox', 'volvox'],
      adapter: {
        type: 'PAFAdapter',
        pafLocation: { uri: `${trackId}.paf`, locationType: 'UriLocation' },
        assemblyNames: ['volvox', 'volvox'],
      },
    })
    await view.launchTrack(trackId)
  }
  await when(() =>
    view.dotplotDisplays.every(d => d.fetchLanded || d.error !== undefined),
  )
  render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <DisplayStatusOverlays model={view} />
    </ThemeProvider>,
  )
  return { session, view }
}

test('a PAF that 404s offers the LGV error bar its file fix, which opens the track files dialog', async () => {
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
  const { session } = await setup(['moved', 'fine'])
  expect(`${consoleError.mock.calls[0]?.[0]}`).toMatch(
    'HTTP 404 fetching moved.paf',
  )
  consoleError.mockRestore()

  const button = await screen.findByTestId('file_fix_button')
  expect(button.textContent).toBe('Fix file location...')
  fireEvent.click(button)
  expect(session.DialogProps).toMatchObject({ trackName: 'moved' })
}, 20000)

test('two displays refetching over their plots share one chip', async () => {
  const { view } = await setup(['fine', 'fineToo'])

  const settle: (() => void)[] = []
  for (const display of view.dotplotDisplays) {
    void display.runFetch(
      () =>
        new Promise<void>(resolve => {
          settle.push(resolve)
        }),
    )
  }

  const chips = await screen.findAllByTestId('progress-chip')
  expect(chips.map(chip => chip.textContent)).toEqual([
    expect.stringContaining('Loading 2 tracks'),
  ])
  for (const resolve of settle) {
    resolve()
  }
}, 20000)
